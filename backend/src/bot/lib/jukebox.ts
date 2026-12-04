import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
  StreamType,
  VoiceConnection,
  VoiceConnectionStatus,
} from "@discordjs/voice";
import { Guild } from "discord.js";
import { eq } from "drizzle-orm";
import { DATA_PATH } from "@/config/constants";
import { db } from "@/db";
import { guildSettings } from "@/db/schema";
import LibraryService from "@/services/library.service";
import AudioUtils from "@/utils/audio";
import WS from "@/utils/ws";
import BlindTestManager from "./blindtest";
import {
  AudioFxPreset,
  BlindTestState,
  DiscordUser,
  Music,
  PlaybackState,
  QueueItem,
  RepeatMode,
} from "@jukebot/types";

interface StashedPlayback {
  item: QueueItem;
  positionMs: number;
  wasPaused: boolean;
}

const MAX_HISTORY = 30;

export default class Jukebox {
  private static readonly voiceReadyTimeoutMs = 30_000;

  public pauseState = true;
  public guild: Guild;
  public currentItem: QueueItem | null = null;
  public queue: QueueItem[] = [];
  public history: QueueItem[] = [];
  public voiceChannelId: string | undefined;

  public volume = 100;
  public repeatMode: RepeatMode = "off";
  public mysteryMode = false;
  public activeFx: AudioFxPreset = "none";
  public skipVoterIds = new Set<string>();
  public requiredSkipVotes = 1;

  private seekOffsetMs = 0;
  private startedAtMs: number | null = null;
  private pausedPositionMs = 0;

  private isReplacingStream = false;
  private isPlayingSfx = false;
  private activeFfmpegKill?: () => void;
  private currentAudioResource?: ReturnType<typeof createAudioResource>;

  private stashedBeforeSfx: StashedPlayback | null = null;
  private stashedBeforeBlindTest: StashedPlayback | null = null;

  private blindTest: BlindTestManager;

  private voiceConnection: VoiceConnection | undefined;
  private voiceConnectionPromise: Promise<VoiceConnection> | undefined;
  private pendingVoiceChannelId: string | undefined;
  private connectedVoiceChannelId: string | undefined;
  private observedVoiceConnection: VoiceConnection | undefined;
  private audioPlayer = createAudioPlayer();

  constructor(guild: Guild) {
    this.guild = guild;

    const settingsRow = db
      .select()
      .from(guildSettings)
      .where(eq(guildSettings.guildId, guild.id))
      .limit(1)
      .all()[0];
    if (settingsRow && Number.isFinite(settingsRow.volume)) {
      this.volume = Math.min(200, Math.max(0, settingsRow.volume));
    }

    this.blindTest = new BlindTestManager({
      onStateChange: (state) => {
        WS.broadcastBlindTest(this.guild.id, state);
      },
      onPlaySnippet: async (music, offsetSeconds) => {
        await this.playRawTrackStream(music, offsetSeconds, "none");
      },
      onGameEnd: async () => {
        await this.restoreAfterBlindTest();
      },
    });

    this.audioPlayer.on("stateChange", (_, newState) => {
      if (!this.voiceConnection) return;

      if (newState.status === AudioPlayerStatus.Idle) {
        if (this.isReplacingStream) {
          return;
        }

        if (this.blindTest.isActive()) {
          return;
        }

        if (this.isPlayingSfx) {
          this.isPlayingSfx = false;
          void this.restoreAfterSfx();
          return;
        }

        this.pauseState = true;
        this.pausedPositionMs = 0;
        this.startedAtMs = null;

        if (this.currentItem) {
          void this.handleTrackFinished();
        } else {
          this.broadcastPlayback();
        }
      } else if (newState.status === AudioPlayerStatus.Paused) {
        this.pauseState = true;
        this.broadcastPlayback();
        WS.updatePauseState(this.guild.id, true);
      } else if (newState.status === AudioPlayerStatus.Playing) {
        this.isReplacingStream = false;
        if (!this.isPlayingSfx && !this.blindTest.isActive()) {
          this.pauseState = false;
          this.startedAtMs = Date.now();
          this.broadcastPlayback();
          WS.updatePauseState(this.guild.id, false);
        }
      }
    });

    this.audioPlayer.on("error", (err) => {
      console.error(
        `audioPlayer: Playback failed for guild ${this.guild.id}:`,
        err,
      );
      this.isReplacingStream = false;
      WS.error(
        this.guild.id,
        "INTERNAL",
        "Audio playback failed. Check the backend logs for details.",
        err,
      );
      if (this.isPlayingSfx) {
        this.isPlayingSfx = false;
        void this.restoreAfterSfx();
      } else if (!this.blindTest.isActive()) {
        void this.playNextAudio();
      }
    });
  }

  public get currentMusic(): Music | undefined {
    return this.currentItem?.music;
  }

  public getBlindTestState(): BlindTestState {
    return this.blindTest.getState();
  }

  public getPublicQueue(): QueueItem[] {
    if (!this.mysteryMode) {
      return this.queue.map((item) => ({ ...item, masked: false }));
    }
    return this.queue.map((item) => ({
      ...item,
      masked: true,
      addedBy: null,
      music: {
        ...item.music,
        name: "Piste Mystère ???",
        author: "DJ Mystère",
        tags: [],
      },
    }));
  }

  public getCurrentPositionMs(): number {
    const durationMs = Math.round((this.currentItem?.music.duration ?? 0) * 1000);
    let rawMs: number;
    if (this.pauseState || this.startedAtMs === null) {
      rawMs = this.pausedPositionMs;
    } else {
      const rate = AudioUtils.getFxRateMultiplier(this.activeFx);
      rawMs = this.seekOffsetMs + (Date.now() - this.startedAtMs) * rate;
    }
    if (durationMs > 0) {
      return Math.min(durationMs, Math.max(0, Math.round(rawMs)));
    }
    return Math.max(0, Math.round(rawMs));
  }

  public getPlaybackState(): PlaybackState {
    return {
      currentItem: this.currentItem,
      pause: this.pauseState,
      positionMs: this.getCurrentPositionMs(),
      durationMs: Math.round((this.currentItem?.music.duration ?? 0) * 1000),
      updatedAt: Date.now(),
      volume: this.volume,
      repeatMode: this.repeatMode,
      mysteryMode: this.mysteryMode,
      activeFx: this.activeFx,
      voiceChannelId: this.voiceChannelId ?? null,
      skipVoterIds: Array.from(this.skipVoterIds),
      requiredSkipVotes: this.requiredSkipVotes,
    };
  }

  private broadcastPlayback(): void {
    WS.updatePlayback(this.guild.id, this.getPlaybackState());
  }

  private broadcastQueue(): void {
    WS.updateQueue(
      this.guild.id,
      this.currentItem,
      this.getPublicQueue(),
      this.history,
    );
  }

  public recalculateSkipVotes(voiceUserCount?: number): void {
    let count = voiceUserCount;
    if (count === undefined && this.voiceChannelId) {
      const channel = this.guild.channels.cache.get(this.voiceChannelId);
      if (channel?.isVoiceBased()) {
        count = channel.members.filter((m) => !m.user.bot).size;
      }
    }
    const listeners = Math.max(1, count ?? 1);
    this.requiredSkipVotes = Math.max(1, Math.ceil(listeners / 2));
    this.broadcastPlayback();
  }

  private killActiveStream(): void {
    if (this.activeFfmpegKill) {
      try {
        this.activeFfmpegKill();
      } catch {
        // Ignore kill failures
      }
      this.activeFfmpegKill = undefined;
    }
    this.currentAudioResource = undefined;
  }

  private stopPlayerSilently(): void {
    this.isReplacingStream = true;
    this.killActiveStream();
    if (this.audioPlayer.state.status !== AudioPlayerStatus.Idle) {
      this.audioPlayer.stop(true);
    }
    this.isReplacingStream = false;
  }

  private async playRawTrackStream(
    music: Music,
    seekSeconds: number,
    fx: AudioFxPreset,
  ): Promise<void> {
    if (!this.voiceChannelId) {
      throw new Error("Aucun salon vocal sélectionné.");
    }

    const audioPath = path.join(DATA_PATH, `${music.hash}.opus`);
    if (!fs.existsSync(audioPath)) {
      throw new Error(`Fichier audio introuvable : ${audioPath}`);
    }

    await this.ensureVoiceConnectionReady();

    this.isReplacingStream = true;
    this.killActiveStream();
    if (this.audioPlayer.state.status !== AudioPlayerStatus.Idle) {
      this.audioPlayer.stop(true);
    }

    const pcm = AudioUtils.spawnPcmStream(audioPath, seekSeconds, fx);
    this.activeFfmpegKill = pcm.kill;

    const resource = createAudioResource(pcm.stream, {
      inputType: StreamType.Raw,
      inlineVolume: true,
    });
    resource.volume?.setVolume(this.volume / 100);
    this.currentAudioResource = resource;

    this.audioPlayer.play(resource);
  }

  public async play(music: Music, seekMs = 0): Promise<boolean> {
    const seekSec = Math.max(0, seekMs / 1000);
    this.seekOffsetMs = Math.max(0, seekMs);
    this.pausedPositionMs = this.seekOffsetMs;
    this.startedAtMs = Date.now();
    this.pauseState = false;

    try {
      await this.playRawTrackStream(music, seekSec, this.activeFx);
    } catch (err) {
      this.isReplacingStream = false;
      throw err;
    }
    return true;
  }

  private pushHistory(item: QueueItem | null): void {
    if (!item) return;
    this.history.unshift(item);
    if (this.history.length > MAX_HISTORY) {
      this.history = this.history.slice(0, MAX_HISTORY);
    }
  }

  private async handleTrackFinished(): Promise<void> {
    const finished = this.currentItem;
    if (finished) {
      if (this.repeatMode === "track") {
        await this.startItem(finished, false);
        return;
      }
      if (this.repeatMode === "queue") {
        this.queue.push({ ...finished, id: crypto.randomUUID() });
      }
      this.pushHistory(finished);
    }
    await this.playNextAudio(false);
  }

  private async startItem(item: QueueItem, recordHistory = true): Promise<void> {
    this.currentItem = { ...item, masked: false };
    this.skipVoterIds.clear();
    this.recalculateSkipVotes();
    this.pauseState = false;
    this.seekOffsetMs = 0;
    this.pausedPositionMs = 0;
    this.broadcastQueue();
    this.broadcastPlayback();

    try {
      await this.play(this.currentItem.music, 0);
      if (recordHistory) {
        void LibraryService.incrementPlayCount(
          this.guild.id,
          this.currentItem.music,
          this.currentItem.addedBy,
        ).catch(() => undefined);
      }
      this.broadcastQueue();
      this.broadcastPlayback();
    } catch (err) {
      this.isReplacingStream = false;
      this.currentItem = null;
      this.pauseState = true;
      this.startedAtMs = null;
      this.broadcastQueue();
      this.broadcastPlayback();
      throw err;
    }
  }

  public async enqueue(
    music: Music,
    addedBy: DiscordUser | null,
    playNext = false,
  ): Promise<QueueItem> {
    const item: QueueItem = {
      id: crypto.randomUUID(),
      music,
      addedBy,
      addedAt: new Date().toISOString(),
    };

    if (playNext) {
      this.queue.unshift(item);
    } else {
      this.queue.push(item);
    }

    this.broadcastQueue();

    if (!this.currentItem && this.voiceChannelId && !this.blindTest.isActive()) {
      await this.playNextAudio(false);
    }

    return item;
  }

  public async playImmediately(
    music: Music,
    addedBy: DiscordUser | null,
  ): Promise<void> {
    if (this.blindTest.isActive()) {
      await this.blindTest.stop();
    }
    if (this.currentItem) {
      this.pushHistory(this.currentItem);
    }
    const item: QueueItem = {
      id: crypto.randomUUID(),
      music,
      addedBy,
      addedAt: new Date().toISOString(),
    };
    await this.startItem(item, true);
  }

  public async playNextAudio(pushCurrentToHistory = true): Promise<void> {
    if (pushCurrentToHistory && this.currentItem) {
      this.pushHistory(this.currentItem);
    }

    const nextItem = this.queue.shift();
    if (!nextItem) {
      this.currentItem = null;
      this.skipVoterIds.clear();
      this.seekOffsetMs = 0;
      this.pausedPositionMs = 0;
      this.startedAtMs = null;
      this.pauseState = true;
      this.stopPlayerSilently();
      this.broadcastQueue();
      this.broadcastPlayback();
      WS.updatePauseState(this.guild.id, true);
      return;
    }

    try {
      await this.startItem(nextItem, true);
    } catch (err) {
      this.queue.unshift(nextItem);
      console.error(`playNextAudio: Failed for guild ${this.guild.id}:`, err);
      WS.error(
        this.guild.id,
        "INTERNAL",
        "Impossible de lire la piste sélectionnée.",
        err,
      );
      this.broadcastQueue();
      this.broadcastPlayback();
    }
  }

  public async playPreviousAudio(): Promise<void> {
    const pos = this.getCurrentPositionMs();
    if (this.currentItem && pos > 4000) {
      await this.seek(0);
      return;
    }

    const prev = this.history.shift();
    if (!prev) {
      if (this.currentItem) {
        await this.seek(0);
      }
      return;
    }

    if (this.currentItem) {
      this.queue.unshift(this.currentItem);
    }
    await this.startItem(prev, false);
  }

  public resetQueue(): void {
    this.queue = [];
    this.currentItem = null;
    this.skipVoterIds.clear();
    this.seekOffsetMs = 0;
    this.pausedPositionMs = 0;
    this.startedAtMs = null;
    this.pauseState = true;
    this.stopPlayerSilently();
    this.broadcastQueue();
    this.broadcastPlayback();
    WS.updatePauseState(this.guild.id, true);
  }

  public shuffleQueue(): void {
    for (let i = this.queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
    }
    this.broadcastQueue();
  }

  public reorderQueue(itemIds: string[]): void {
    const map = new Map(this.queue.map((item) => [item.id, item]));
    const reordered: QueueItem[] = [];
    for (const id of itemIds) {
      const found = map.get(id);
      if (found) {
        reordered.push(found);
        map.delete(id);
      }
    }
    for (const leftover of map.values()) {
      reordered.push(leftover);
    }
    this.queue = reordered;
    this.broadcastQueue();
  }

  public removeFromQueue(itemId: string): void {
    this.queue = this.queue.filter((item) => item.id !== itemId);
    this.broadcastQueue();
  }

  public updateTrackMetadata(updated: Music): void {
    let changed = false;
    if (this.currentItem?.music.hash === updated.hash) {
      this.currentItem = { ...this.currentItem, music: updated };
      changed = true;
    }
    this.queue = this.queue.map((item) => {
      if (item.music.hash === updated.hash) {
        changed = true;
        return { ...item, music: updated };
      }
      return item;
    });
    if (changed) {
      this.broadcastQueue();
      this.broadcastPlayback();
    }
  }

  public async seek(positionMs: number): Promise<void> {
    if (!this.currentItem) return;
    const durationMs = Math.round((this.currentItem.music.duration ?? 0) * 1000);
    const clamped =
      durationMs > 0
        ? Math.min(Math.max(0, positionMs), Math.max(0, durationMs - 250))
        : Math.max(0, positionMs);

    const wasPaused = this.pauseState;
    await this.play(this.currentItem.music, clamped);
    if (wasPaused) {
      this.pause();
    }
    this.broadcastPlayback();
  }

  public setVolume(volumeInput: number): void {
    const clamped = Math.min(200, Math.max(0, Math.round(volumeInput)));
    this.volume = clamped;
    this.currentAudioResource?.volume?.setVolume(clamped / 100);

    db.insert(guildSettings)
      .values({ guildId: this.guild.id, volume: clamped })
      .onConflictDoUpdate({
        target: guildSettings.guildId,
        set: { volume: clamped },
      })
      .run();

    this.broadcastPlayback();
  }

  public setRepeatMode(mode: RepeatMode): void {
    this.repeatMode = mode;
    this.broadcastPlayback();
  }

  public setMysteryMode(enabled: boolean): void {
    this.mysteryMode = enabled;
    this.broadcastQueue();
    this.broadcastPlayback();
  }

  public async setAudioFx(preset: AudioFxPreset): Promise<void> {
    const pos = this.getCurrentPositionMs();
    this.activeFx = preset;
    if (this.currentItem) {
      const wasPaused = this.pauseState;
      await this.play(this.currentItem.music, pos);
      if (wasPaused) {
        this.pause();
      }
    }
    this.broadcastPlayback();
  }

  public async voteSkip(
    user: DiscordUser,
  ): Promise<{ skipped: boolean; votes: number; required: number }> {
    if (!this.currentItem) {
      return { skipped: false, votes: 0, required: this.requiredSkipVotes };
    }

    this.recalculateSkipVotes();
    this.skipVoterIds.add(user.id);
    const votes = this.skipVoterIds.size;
    const required = this.requiredSkipVotes;

    if (votes >= required) {
      this.skipVoterIds.clear();
      await this.playNextAudio();
      return { skipped: true, votes, required };
    }

    this.broadcastPlayback();
    return { skipped: false, votes, required };
  }

  public async triggerChaos(
    count: number,
    actor: DiscordUser | null,
  ): Promise<number> {
    const tracks = (await LibraryService.getMusics(this.guild.id)).filter(
      (m) => !m.isSfx,
    );
    if (tracks.length === 0) return 0;

    const targetCount = Math.min(Math.max(1, count), 10);
    const picked: Music[] = [];
    const pool = [...tracks].sort((a, b) => a.playCount - b.playCount);
    const topSlice = pool.slice(0, Math.max(targetCount * 2, pool.length));
    topSlice.sort(() => Math.random() - 0.5);

    for (let i = 0; i < targetCount; i++) {
      picked.push(topSlice[i % topSlice.length]);
    }

    for (const track of picked) {
      this.queue.push({
        id: crypto.randomUUID(),
        music: track,
        addedBy: actor,
        addedAt: new Date().toISOString(),
      });
    }

    this.broadcastQueue();
    if (!this.currentItem && this.voiceChannelId && !this.blindTest.isActive()) {
      await this.playNextAudio(false);
    }
    return picked.length;
  }

  public async playSfx(sfxMusic: Music, _actor: DiscordUser | null): Promise<void> {
    if (this.blindTest.isActive()) {
      throw new Error("Impossible de jouer un jingle pendant un Blind Test.");
    }
    if (!this.voiceChannelId) {
      throw new Error("Aucun salon vocal sélectionné.");
    }

    if (!this.isPlayingSfx && this.currentItem) {
      this.stashedBeforeSfx = {
        item: this.currentItem,
        positionMs: this.getCurrentPositionMs(),
        wasPaused: this.pauseState,
      };
    }

    this.isPlayingSfx = true;
    await this.playRawTrackStream(sfxMusic, 0, "none");
  }

  private async restoreAfterSfx(): Promise<void> {
    const stashed = this.stashedBeforeSfx;
    this.stashedBeforeSfx = null;
    if (!stashed) {
      this.broadcastPlayback();
      return;
    }

    this.currentItem = stashed.item;
    try {
      await this.play(stashed.item.music, stashed.positionMs);
      if (stashed.wasPaused) {
        this.pause();
      }
    } catch {
      this.isReplacingStream = false;
    }
    this.broadcastQueue();
    this.broadcastPlayback();
  }

  public async startBlindTest(
    totalRounds?: number,
    snippetDurationSec?: number,
  ): Promise<void> {
    if (!this.voiceChannelId) {
      throw new Error(
        "Sélectionnez d'abord un salon vocal avant de lancer un Blind Test.",
      );
    }

    if (this.currentItem && !this.stashedBeforeBlindTest) {
      this.stashedBeforeBlindTest = {
        item: this.currentItem,
        positionMs: this.getCurrentPositionMs(),
        wasPaused: this.pauseState,
      };
      this.currentItem = null;
      this.stopPlayerSilently();
      this.broadcastQueue();
      this.broadcastPlayback();
    }

    const library = await LibraryService.getMusics(this.guild.id);
    await this.blindTest.start(library, totalRounds, snippetDurationSec);
  }

  public submitBlindTestGuess(user: DiscordUser, guess: string) {
    return this.blindTest.submitGuess(user, guess);
  }

  public async stopBlindTest(): Promise<void> {
    await this.blindTest.stop();
  }

  private async restoreAfterBlindTest(): Promise<void> {
    this.stopPlayerSilently();
    const stashed = this.stashedBeforeBlindTest;
    this.stashedBeforeBlindTest = null;

    if (stashed) {
      this.currentItem = stashed.item;
      try {
        await this.play(stashed.item.music, stashed.positionMs);
        if (stashed.wasPaused) {
          this.pause();
        }
      } catch {
        this.isReplacingStream = false;
      }
    } else {
      this.pauseState = true;
      this.startedAtMs = null;
    }

    this.broadcastQueue();
    this.broadcastPlayback();
  }

  private pause(): void {
    this.pausedPositionMs = this.getCurrentPositionMs();
    this.startedAtMs = null;
    this.pauseState = true;
    this.audioPlayer.pause();
    this.broadcastPlayback();
  }

  private async unpause(): Promise<void> {
    if (!this.currentItem) {
      await this.playNextAudio(false);
      return;
    }
    this.seekOffsetMs = this.pausedPositionMs;
    this.startedAtMs = Date.now();
    this.pauseState = false;
    this.audioPlayer.unpause();
    this.broadcastPlayback();
  }

  public async updatePauseState(pauseState: boolean): Promise<void> {
    if (pauseState) this.pause();
    else await this.unpause();
  }

  public async joinVoiceChannel(): Promise<boolean> {
    if (!this.voiceChannelId) {
      this.disconnectVoiceConnection();
      return true;
    }
    const connection = await this.createVoiceConnection();
    this.attachAudioPlayer(connection);
    this.recalculateSkipVotes();
    this.broadcastPlayback();
    return this.connectedVoiceChannelId === this.voiceChannelId;
  }

  public async moveVoiceConnection(channelId: string): Promise<void> {
    this.voiceChannelId = channelId;
    this.connectedVoiceChannelId = channelId;

    if (
      this.voiceConnection &&
      this.voiceConnection.state.status !== VoiceConnectionStatus.Destroyed
    ) {
      const moved = this.voiceConnection.rejoin({
        channelId,
        selfDeaf: false,
        selfMute: false,
      });
      if (!moved) throw new Error("Could not update Discord voice channel.");

      this.attachAudioPlayer(await this.ensureVoiceConnectionReady());
    }
    this.recalculateSkipVotes();
    this.broadcastPlayback();
  }

  public disconnectVoiceConnection(): void {
    this.voiceChannelId = undefined;
    this.destroyVoiceConnection();
    this.broadcastPlayback();
  }

  private async createVoiceConnection(): Promise<VoiceConnection> {
    const targetChannelId = this.voiceChannelId;
    if (!targetChannelId) {
      throw new Error("No voice channel selected.");
    }

    if (this.voiceConnectionPromise) {
      if (this.pendingVoiceChannelId === targetChannelId) {
        return await this.voiceConnectionPromise;
      }

      await this.voiceConnectionPromise.catch(() => undefined);
      if (this.voiceChannelId !== targetChannelId) {
        return await this.createVoiceConnection();
      }
    }

    if (
      this.voiceConnection &&
      this.voiceConnection.state.status !== VoiceConnectionStatus.Destroyed &&
      this.connectedVoiceChannelId === targetChannelId
    ) {
      return await this.ensureVoiceConnectionReady();
    }

    let connection = this.voiceConnection;
    if (
      connection &&
      connection.state.status !== VoiceConnectionStatus.Destroyed
    ) {
      const moved = connection.rejoin({
        channelId: targetChannelId,
        selfDeaf: false,
        selfMute: false,
      });
      if (!moved) throw new Error("Could not update Discord voice channel.");
    } else {
      connection = joinVoiceChannel({
        adapterCreator: this.guild.voiceAdapterCreator,
        channelId: targetChannelId,
        guildId: this.guild.id,
        selfDeaf: false,
      });
    }

    this.voiceConnection = connection;
    this.connectedVoiceChannelId = targetChannelId;

    this.observeVoiceConnection(connection);

    this.pendingVoiceChannelId = targetChannelId;
    this.voiceConnectionPromise = this.ensureVoiceConnectionReady().finally(
      () => {
        this.voiceConnectionPromise = undefined;
        this.pendingVoiceChannelId = undefined;
      },
    );

    return await this.voiceConnectionPromise;
  }

  private async ensureVoiceConnectionReady(): Promise<VoiceConnection> {
    if (!this.voiceConnection) {
      return await this.createVoiceConnection();
    }

    const connection = this.voiceConnection;

    if (connection.state.status === VoiceConnectionStatus.Ready) {
      this.attachAudioPlayer(connection);
      return connection;
    }

    try {
      await entersState(
        connection,
        VoiceConnectionStatus.Ready,
        Jukebox.voiceReadyTimeoutMs,
      );
      this.attachAudioPlayer(connection);
      return connection;
    } catch {
      if (this.voiceConnection === connection) {
        this.destroyVoiceConnection();
      } else {
        this.destroyConnection(connection);
      }

      throw new Error("Discord voice connection is not ready.");
    }
  }

  private attachAudioPlayer(connection: VoiceConnection): void {
    const subscription = connection.subscribe(this.audioPlayer);
    if (!subscription) {
      throw new Error(
        "Could not subscribe the audio player to the voice connection.",
      );
    }
  }

  private observeVoiceConnection(connection: VoiceConnection): void {
    if (this.observedVoiceConnection === connection) return;

    this.observedVoiceConnection = connection;
    connection.on("error", (err) => {
      console.error(`voiceConnection: Error for guild ${this.guild.id}:`, err);
      WS.error(
        this.guild.id,
        "INTERNAL",
        "Discord voice connection failed.",
        err,
      );
    });
  }

  private destroyVoiceConnection(): void {
    const connection = this.voiceConnection;
    this.voiceConnectionPromise = undefined;
    this.pendingVoiceChannelId = undefined;
    if (!connection) return;

    this.destroyConnection(connection);
    this.voiceConnection = undefined;
    this.connectedVoiceChannelId = undefined;
    this.observedVoiceConnection = undefined;
  }

  private destroyConnection(connection: VoiceConnection): void {
    connection.removeAllListeners();
    if (connection.state.status !== VoiceConnectionStatus.Destroyed) {
      try {
        connection.destroy();
      } catch (err) {
        console.warn(
          `voiceConnection: ${this.guild.id} destroy ignored:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  public destroy(): void {
    try {
      this.blindTest.clearTimers();
      this.queue = [];
      this.currentItem = null;
      this.pauseState = true;
      this.stopPlayerSilently();
      this.destroyVoiceConnection();
      this.broadcastQueue();
      this.broadcastPlayback();
      WS.updatePauseState(this.guild.id, true);
    } catch {
      console.error(
        `destroy: Destroy jukebox audio components failed: ${this.guild.id}`,
      );
    }
  }
}
