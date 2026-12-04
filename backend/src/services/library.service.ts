import crypto from "crypto";
import fs from "fs";
import path from "path";
import { and, desc, eq, sql } from "drizzle-orm";
import { DATA_PATH } from "@/config/constants";
import { db, sqlite } from "@/db";
import {
  audioBlobs,
  guildTracks,
  playHistory,
  playlists,
  trackFlames,
} from "@/db/schema";
import AudioUtils from "@/utils/audio";
import {
  DiscordUser,
  GuildStats,
  Music,
  MusicUpdateInput,
  PlayHistoryEntry,
  Playlist,
  PlaylistCreateInput,
  PlaylistUpdateInput,
  TopDjStat,
  TopTrackStat,
} from "@jukebot/types";

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToMusic(row: typeof guildTracks.$inferSelect): Music {
  return {
    hash: row.hash,
    name: row.name,
    author: row.author,
    duration: row.duration,
    uploadedBy: parseJson<DiscordUser | null>(row.uploadedByJson, null),
    createdAt: row.createdAt,
    tags: parseJson<string[]>(row.tagsJson, []),
    isSfx: row.isSfx === 1,
    playCount: row.playCount,
    flamesCount: row.flamesCount,
    coverGradient: row.coverGradient ?? AudioUtils.coverGradientFromHash(row.hash),
  };
}

function rowToPlaylist(row: typeof playlists.$inferSelect): Playlist {
  return {
    id: row.id,
    guildId: row.guildId,
    name: row.name,
    description: row.description,
    trackHashes: parseJson<string[]>(row.trackHashesJson, []),
    createdBy: parseJson<DiscordUser | null>(row.createdByJson, null),
    createdAt: row.createdAt,
  };
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower.endsWith(".local")
  ) {
    return true;
  }
  const parts = lower.split(".");
  if (parts.length === 4 && parts.every((p) => /^\d+$/.test(p))) {
    const [a, b] = parts.map(Number);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80")) {
    return true;
  }
  return false;
}

export default class LibraryService {
  static async exists(
    guildId: string,
    dataOrHash: Buffer | string,
    hashData: boolean,
  ): Promise<boolean> {
    const hash = hashData
      ? crypto.createHash("sha256").update(dataOrHash).digest("hex")
      : String(dataOrHash);

    const rows = await db
      .select({ hash: guildTracks.hash })
      .from(guildTracks)
      .where(and(eq(guildTracks.guildId, guildId), eq(guildTracks.hash, hash)))
      .limit(1);

    return rows.length > 0;
  }

  static async getMusics(guildId: string): Promise<Music[]> {
    const rows = await db
      .select()
      .from(guildTracks)
      .where(eq(guildTracks.guildId, guildId))
      .orderBy(desc(guildTracks.createdAt));

    return rows.map(rowToMusic);
  }

  static async getMusic(
    guildId: string,
    hash: string,
  ): Promise<Music | undefined> {
    const rows = await db
      .select()
      .from(guildTracks)
      .where(and(eq(guildTracks.guildId, guildId), eq(guildTracks.hash, hash)))
      .limit(1);

    return rows[0] ? rowToMusic(rows[0]) : undefined;
  }

  static async uploadFile(
    rawData: Buffer,
    guildId: string,
    fileName: string,
    authorInput: string,
    uploadedBy: DiscordUser | null,
    options?: {
      tags?: string[];
      isSfx?: boolean;
    },
  ): Promise<Music> {
    await fs.promises.mkdir(DATA_PATH, { recursive: true });
    const hash = crypto.createHash("sha256").update(rawData).digest("hex");
    const tmpPath = path.join(DATA_PATH, `${hash}.tmp`);
    const opusPath = path.join(DATA_PATH, `${hash}.opus`);

    let duration = 0;
    let probedTitle: string | undefined;
    let probedArtist: string | undefined;

    const existingBlob = await db
      .select()
      .from(audioBlobs)
      .where(eq(audioBlobs.hash, hash))
      .limit(1);

    if (existingBlob.length === 0 || !fs.existsSync(opusPath)) {
      await fs.promises.writeFile(tmpPath, rawData);
      const probe = await AudioUtils.probeAudio(tmpPath);
      duration = probe.duration;
      probedTitle = probe.title;
      probedArtist = probe.artist;

      await AudioUtils.compressAndConvertToOpus(hash);
      if (duration === 0 && fs.existsSync(opusPath)) {
        const opusProbe = await AudioUtils.probeAudio(opusPath);
        duration = opusProbe.duration;
      }
    } else {
      duration = existingBlob[0].duration;
      if (duration === 0 && fs.existsSync(opusPath)) {
        const opusProbe = await AudioUtils.probeAudio(opusPath);
        duration = opusProbe.duration;
      }
    }

    const cleanFileName = decodeURIComponent(fileName || "Sans titre")
      .replace(/\.[^/.]+$/, "")
      .trim();
    const finalName =
      cleanFileName || probedTitle || "Sans titre";
    const finalAuthor =
      authorInput && authorInput !== "Inconnu"
        ? authorInput
        : probedArtist || "Inconnu";

    const isSfx =
      typeof options?.isSfx === "boolean"
        ? options.isSfx
        : duration > 0 && duration <= 10;

    const tags = Array.isArray(options?.tags)
      ? options.tags.map((t) => t.trim()).filter(Boolean).slice(0, 8)
      : [];

    const now = new Date().toISOString();
    const coverGradient = AudioUtils.coverGradientFromHash(hash);

    const tx = sqlite.transaction(() => {
      sqlite
        .prepare(
          `INSERT INTO audio_blobs (hash, duration, ref_count, created_at)
           VALUES (?, ?, 1, ?)
           ON CONFLICT(hash) DO UPDATE SET
             ref_count = ref_count + 1,
             duration = CASE WHEN duration = 0 THEN excluded.duration ELSE duration END`,
        )
        .run(hash, duration, now);

      sqlite
        .prepare(
          `INSERT INTO guild_tracks (
             guild_id, hash, name, author, duration, uploaded_by_json,
             tags_json, is_sfx, play_count, flames_count, cover_gradient, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
        )
        .run(
          guildId,
          hash,
          finalName,
          finalAuthor,
          duration,
          uploadedBy ? JSON.stringify(uploadedBy) : null,
          JSON.stringify(tags),
          isSfx ? 1 : 0,
          coverGradient,
          now,
        );
    });

    tx();

    const created = await this.getMusic(guildId, hash);
    if (!created) {
      throw new Error("Track insertion failed unexpectedly.");
    }
    return created;
  }

  static async uploadFromUrl(
    urlString: string,
    guildId: string,
    uploadedBy: DiscordUser | null,
    options?: {
      name?: string;
      author?: string;
      tags?: string[];
      isSfx?: boolean;
    },
  ): Promise<Music> {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(urlString);
    } catch {
      throw new Error("URL invalide.");
    }

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new Error("Seuls les protocoles HTTP et HTTPS sont autorisés.");
    }
    if (isPrivateOrLoopbackHost(parsedUrl.hostname)) {
      throw new Error("Adresse réseau non autorisée.");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    let buffer: Buffer;

    try {
      const response = await fetch(parsedUrl.toString(), {
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Téléchargement impossible (HTTP ${response.status}).`);
      }

      const contentType = (response.headers.get("content-type") || "").toLowerCase();
      const hasAudioExt = /\.(mp3|wav|ogg|opus|flac|m4a|aac|webm)$/i.test(
        parsedUrl.pathname,
      );
      if (
        !contentType.startsWith("audio/") &&
        !contentType.includes("ogg") &&
        !contentType.includes("octet-stream") &&
        !hasAudioExt
      ) {
        throw new Error("Le lien ne pointe pas vers un fichier audio valide.");
      }

      const maxBytes = 50 * 1024 * 1024;
      const contentLength = Number(response.headers.get("content-length") || "0");
      if (contentLength > maxBytes) {
        throw new Error("Le fichier distant dépasse la limite de 50 Mo.");
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("Flux audio distant vide.");
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            throw new Error("Le fichier distant dépasse la limite de 50 Mo.");
          }
          chunks.push(value);
        }
      }

      buffer = Buffer.concat(chunks);
    } finally {
      clearTimeout(timeout);
    }

    if (await this.exists(guildId, buffer, true)) {
      throw new Error("Ce fichier audio existe déjà pour ce serveur.");
    }

    const fallbackName =
      options?.name?.trim() ||
      path.basename(parsedUrl.pathname) ||
      "Audio importé";

    return await this.uploadFile(
      buffer,
      guildId,
      fallbackName,
      options?.author?.trim() || "Inconnu",
      uploadedBy,
      {
        tags: options?.tags,
        isSfx: options?.isSfx,
      },
    );
  }

  static async updateMusic(
    guildId: string,
    hash: string,
    input: MusicUpdateInput,
  ): Promise<Music | undefined> {
    const existing = await this.getMusic(guildId, hash);
    if (!existing) return undefined;

    const nextName = input.name?.trim() || existing.name;
    const nextAuthor = input.author?.trim() || existing.author;
    const nextTags = Array.isArray(input.tags)
      ? input.tags.map((t) => t.trim()).filter(Boolean).slice(0, 8)
      : existing.tags;
    const nextIsSfx =
      typeof input.isSfx === "boolean" ? input.isSfx : existing.isSfx;
    const nextCover = input.coverGradient ?? existing.coverGradient;

    await db
      .update(guildTracks)
      .set({
        name: nextName,
        author: nextAuthor,
        tagsJson: JSON.stringify(nextTags),
        isSfx: nextIsSfx ? 1 : 0,
        coverGradient: nextCover,
      })
      .where(and(eq(guildTracks.guildId, guildId), eq(guildTracks.hash, hash)));

    return await this.getMusic(guildId, hash);
  }

  static async toggleFlame(
    guildId: string,
    hash: string,
    userId: string,
  ): Promise<{ flamesCount: number; liked: boolean } | null> {
    const track = await this.getMusic(guildId, hash);
    if (!track) return null;

    const result = sqlite.transaction(() => {
      const existing = sqlite
        .prepare(
          "SELECT 1 FROM track_flames WHERE guild_id = ? AND hash = ? AND user_id = ?",
        )
        .get(guildId, hash, userId);

      let liked: boolean;
      if (existing) {
        sqlite
          .prepare(
            "DELETE FROM track_flames WHERE guild_id = ? AND hash = ? AND user_id = ?",
          )
          .run(guildId, hash, userId);
        liked = false;
      } else {
        sqlite
          .prepare(
            "INSERT INTO track_flames (guild_id, hash, user_id) VALUES (?, ?, ?)",
          )
          .run(guildId, hash, userId);
        liked = true;
      }

      const countRow = sqlite
        .prepare(
          "SELECT COUNT(*) as cnt FROM track_flames WHERE guild_id = ? AND hash = ?",
        )
        .get(guildId, hash) as { cnt: number };

      sqlite
        .prepare(
          "UPDATE guild_tracks SET flames_count = ? WHERE guild_id = ? AND hash = ?",
        )
        .run(countRow.cnt, guildId, hash);

      return { flamesCount: countRow.cnt, liked };
    })();

    return result;
  }

  static async deleteMusic(guildId: string, hash: string): Promise<Music | null> {
    const existing = await this.getMusic(guildId, hash);
    if (!existing) return null;

    const shouldRemoveFile = sqlite.transaction(() => {
      sqlite
        .prepare("DELETE FROM guild_tracks WHERE guild_id = ? AND hash = ?")
        .run(guildId, hash);
      sqlite
        .prepare("DELETE FROM track_flames WHERE guild_id = ? AND hash = ?")
        .run(guildId, hash);

      const blob = sqlite
        .prepare("SELECT ref_count FROM audio_blobs WHERE hash = ?")
        .get(hash) as { ref_count: number } | undefined;

      if (!blob) return false;
      const nextCount = blob.ref_count - 1;
      if (nextCount <= 0) {
        sqlite.prepare("DELETE FROM audio_blobs WHERE hash = ?").run(hash);
        return true;
      }
      sqlite
        .prepare("UPDATE audio_blobs SET ref_count = ? WHERE hash = ?")
        .run(nextCount, hash);
      return false;
    })();

    if (shouldRemoveFile) {
      const opusPath = path.join(DATA_PATH, `${hash}.opus`);
      await fs.promises.rm(opusPath, { force: true }).catch(() => undefined);
    }

    return existing;
  }

  static async incrementPlayCount(
    guildId: string,
    music: Music,
    playedBy: DiscordUser | null,
  ): Promise<void> {
    await db
      .update(guildTracks)
      .set({ playCount: sql`${guildTracks.playCount} + 1` })
      .where(
        and(eq(guildTracks.guildId, guildId), eq(guildTracks.hash, music.hash)),
      );

    await db.insert(playHistory).values({
      id: crypto.randomUUID(),
      guildId,
      hash: music.hash,
      musicSnapshotJson: JSON.stringify(music),
      playedByJson: playedBy ? JSON.stringify(playedBy) : null,
      listenSeconds: Math.round(music.duration || 0),
      playedAt: new Date().toISOString(),
    });
  }

  // Playlists

  static async getPlaylists(guildId: string): Promise<Playlist[]> {
    const rows = await db
      .select()
      .from(playlists)
      .where(eq(playlists.guildId, guildId))
      .orderBy(desc(playlists.createdAt));

    return rows.map(rowToPlaylist);
  }

  static async getPlaylist(
    guildId: string,
    playlistId: string,
  ): Promise<Playlist | undefined> {
    const rows = await db
      .select()
      .from(playlists)
      .where(and(eq(playlists.guildId, guildId), eq(playlists.id, playlistId)))
      .limit(1);

    return rows[0] ? rowToPlaylist(rows[0]) : undefined;
  }

  static async createPlaylist(
    guildId: string,
    input: PlaylistCreateInput,
    createdBy: DiscordUser | null,
  ): Promise<Playlist> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const name = input.name.trim() || "Nouvelle playlist";
    const description = input.description?.trim() || "";
    const trackHashes = Array.isArray(input.trackHashes)
      ? input.trackHashes
      : [];

    await db.insert(playlists).values({
      id,
      guildId,
      name,
      description,
      trackHashesJson: JSON.stringify(trackHashes),
      createdByJson: createdBy ? JSON.stringify(createdBy) : null,
      createdAt: now,
    });

    return (await this.getPlaylist(guildId, id))!;
  }

  static async updatePlaylist(
    guildId: string,
    playlistId: string,
    input: PlaylistUpdateInput,
  ): Promise<Playlist | undefined> {
    const existing = await this.getPlaylist(guildId, playlistId);
    if (!existing) return undefined;

    await db
      .update(playlists)
      .set({
        name: input.name !== undefined ? input.name.trim() || existing.name : existing.name,
        description:
          input.description !== undefined
            ? input.description.trim()
            : existing.description,
        trackHashesJson: JSON.stringify(
          Array.isArray(input.trackHashes)
            ? input.trackHashes
            : existing.trackHashes,
        ),
      })
      .where(and(eq(playlists.guildId, guildId), eq(playlists.id, playlistId)));

    return await this.getPlaylist(guildId, playlistId);
  }

  static async deletePlaylist(
    guildId: string,
    playlistId: string,
  ): Promise<boolean> {
    const existing = await this.getPlaylist(guildId, playlistId);
    if (!existing) return false;
    await db
      .delete(playlists)
      .where(and(eq(playlists.guildId, guildId), eq(playlists.id, playlistId)));
    return true;
  }

  // Stats / DJ Wrapped

  static async getGuildStats(guildId: string): Promise<GuildStats> {
    const tracks = await this.getMusics(guildId);
    const trackByHash = new Map(tracks.map((t) => [t.hash, t]));

    const historyRows = await db
      .select()
      .from(playHistory)
      .where(eq(playHistory.guildId, guildId))
      .orderBy(desc(playHistory.playedAt))
      .limit(200);

    let totalListenSeconds = 0;
    const djMap = new Map<string, TopDjStat>();

    for (const track of tracks) {
      if (track.uploadedBy) {
        const current = djMap.get(track.uploadedBy.id) ?? {
          user: track.uploadedBy,
          tracksAdded: 0,
          flamesReceived: 0,
          listenSecondsTriggered: 0,
        };
        current.flamesReceived += track.flamesCount;
        djMap.set(track.uploadedBy.id, current);
      }
    }

    const recentHistory: PlayHistoryEntry[] = [];
    for (const row of historyRows) {
      totalListenSeconds += row.listenSeconds;
      const playedBy = parseJson<DiscordUser | null>(row.playedByJson, null);
      const snapshot = parseJson<Music>(row.musicSnapshotJson, {
        hash: row.hash,
        name: "Piste supprimée",
        author: "Inconnu",
        duration: row.listenSeconds,
        createdAt: row.playedAt,
        tags: [],
        isSfx: false,
        playCount: 1,
        flamesCount: 0,
      });
      const currentMusic = trackByHash.get(row.hash) ?? snapshot;

      if (playedBy) {
        const entry = djMap.get(playedBy.id) ?? {
          user: playedBy,
          tracksAdded: 0,
          flamesReceived: 0,
          listenSecondsTriggered: 0,
        };
        entry.tracksAdded += 1;
        entry.listenSecondsTriggered =
          (entry.listenSecondsTriggered ?? 0) + row.listenSeconds;
        djMap.set(playedBy.id, entry);
      }

      if (recentHistory.length < 20) {
        recentHistory.push({
          id: row.id,
          music: currentMusic,
          playedBy,
          playedAt: row.playedAt,
        });
      }
    }

    const totalPlaysRow = sqlite
      .prepare("SELECT COUNT(*) as cnt FROM play_history WHERE guild_id = ?")
      .get(guildId) as { cnt: number };

    const topTracks: TopTrackStat[] = [...tracks]
      .sort((a, b) => {
        if (b.playCount !== a.playCount) return b.playCount - a.playCount;
        return b.flamesCount - a.flamesCount;
      })
      .slice(0, 10)
      .map((music) => ({
        music,
        playCount: music.playCount,
        flamesCount: music.flamesCount,
      }));

    const topDjs: TopDjStat[] = Array.from(djMap.values())
      .sort((a, b) => {
        const scoreA = a.flamesReceived * 3 + a.tracksAdded;
        const scoreB = b.flamesReceived * 3 + b.tracksAdded;
        return scoreB - scoreA;
      })
      .slice(0, 10);

    return {
      totalPlays: totalPlaysRow.cnt,
      totalListenSeconds,
      topTracks,
      topDjs,
      recentHistory,
    };
  }
}
