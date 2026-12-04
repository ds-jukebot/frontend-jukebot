import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import ffmpeg from "fluent-ffmpeg";
import { AudioFxPreset } from "@jukebot/types";
import { DATA_PATH } from "@/config/constants";
import Logger from "./logger";

const AUDIO_FX_FILTER_MAP: Record<AudioFxPreset, string | null> = {
  none: null,
  nightcore: "asetrate=48000*1.25,aresample=48000",
  slowed_reverb: "asetrate=48000*0.85,aresample=48000,aecho=0.8:0.88:60:0.4",
  bassboost: "bass=g=12:f=110:w=0.6",
  "8d": "apulsator=hz=0.125",
  christmas:
    "chorus=0.55:0.9:45|60:0.4|0.32:0.25|0.4:1.8|2.2,aecho=0.8:0.88:85|170:0.35|0.2,treble=g=5:f=5500,bass=g=2.5:f=100",
};

export interface ProbeAudioResult {
  duration: number;
  title?: string;
  artist?: string;
}

export interface PcmStreamHandle {
  stream: Readable;
  kill: () => void;
}

export default class AudioUtils {
  /**
   * Generate a deterministic CSS gradient string from a SHA-256 hash.
   */
  static coverGradientFromHash(hash: string): string {
    const byte0 = Number.parseInt(hash.slice(0, 2) || "58", 16);
    const byte1 = Number.parseInt(hash.slice(2, 4) || "a6", 16);
    const byte2 = Number.parseInt(hash.slice(4, 6) || "ff", 16);
    const hue1 = Math.round((byte0 / 255) * 360);
    const hue2 = (hue1 + 42 + (byte1 % 90)) % 360;
    const angle = 115 + (byte2 % 90);
    return `linear-gradient(${angle}deg, hsl(${hue1} 72% 48%), hsl(${hue2} 78% 36%))`;
  }

  /**
   * Probe audio file duration and optional ID3 tags via ffprobe.
   */
  static async probeAudio(filePath: string): Promise<ProbeAudioResult> {
    return new Promise((resolve) => {
      ffmpeg.ffprobe(filePath, (err, metadata) => {
        if (err || !metadata) {
          resolve({ duration: 0 });
          return;
        }

        const rawDuration = metadata.format?.duration;
        const duration =
          typeof rawDuration === "number" && Number.isFinite(rawDuration)
            ? Math.max(0, Math.round(rawDuration * 10) / 10)
            : 0;

        const tags = (metadata.format?.tags ?? {}) as Record<string, unknown>;
        const title =
          typeof tags.title === "string" && tags.title.trim()
            ? tags.title.trim()
            : typeof tags.TITLE === "string" && tags.TITLE.trim()
              ? tags.TITLE.trim()
              : undefined;
        const artist =
          typeof tags.artist === "string" && tags.artist.trim()
            ? tags.artist.trim()
            : typeof tags.ARTIST === "string" && tags.ARTIST.trim()
              ? tags.ARTIST.trim()
              : undefined;

        resolve({ duration, title, artist });
      });
    });
  }

  /**
   * Transcode temporary uploaded audio into a normalized `.opus` file and remove `.tmp`.
   */
  static async compressAndConvertToOpus(musicHash: string): Promise<void> {
    const audioPath = path.join(DATA_PATH, `${musicHash}.tmp`);
    const outputPath = path.join(DATA_PATH, `${musicHash}.opus`);

    return new Promise<void>((resolve, reject) => {
      ffmpeg(audioPath)
        .audioCodec("libopus")
        .audioBitrate("96k")
        .audioFrequency(48000)
        .audioChannels(2)
        .on("end", () => resolve())
        .on("error", reject)
        .save(outputPath);
    }).finally(async () => {
      try {
        await fs.promises.rm(audioPath, { force: true });
      } catch {
        Logger.warn(`Can't delete ${audioPath}.`);
      }
    });
  }

  /**
   * Spawn a raw 48kHz stereo signed 16-bit PCM stream via ffmpeg with seek & FX support.
   */
  static spawnPcmStream(
    audioPath: string,
    seekSeconds: number,
    fx: AudioFxPreset,
  ): PcmStreamHandle {
    const af = AUDIO_FX_FILTER_MAP[fx] ?? null;
    const args: string[] = [
      "-hide_banner",
      "-loglevel",
      "error",
      ...(seekSeconds > 0 ? ["-ss", seekSeconds.toFixed(3)] : []),
      "-i",
      audioPath,
      ...(af ? ["-af", af] : []),
      "-f",
      "s16le",
      "-ar",
      "48000",
      "-ac",
      "2",
      "pipe:1",
    ];

    const proc = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    proc.stderr.on("data", (chunk: Buffer) => {
      const msg = chunk.toString().trim();
      if (msg) Logger.warn(`ffmpeg: ${msg}`);
    });
    proc.on("error", (err) => {
      Logger.error(`ffmpeg spawn failed: ${err.message}`);
    });

    const kill = () => {
      if (!proc.killed) {
        proc.kill("SIGKILL");
      }
    };

    return {
      stream: proc.stdout,
      kill,
    };
  }

  /**
   * Return playback speed multiplier for presets that alter playback tempo.
   */
  static getFxRateMultiplier(fx: AudioFxPreset): number {
    if (fx === "nightcore") return 1.25;
    if (fx === "slowed_reverb") return 0.85;
    return 1.0;
  }
}
