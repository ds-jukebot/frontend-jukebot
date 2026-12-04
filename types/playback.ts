import type { DiscordUser } from "./auth";
import type { Music } from "./library";

/**
 * Real-time FFmpeg audio filter preset applied to the Discord voice stream.
 */
export type AudioFxPreset =
  | "none"
  | "nightcore"
  | "slowed_reverb"
  | "bassboost"
  | "8d"
  | "christmas";

/**
 * All available real-time FFmpeg audio FX presets.
 */
export const AUDIO_FX_PRESETS: readonly AudioFxPreset[] = [
  "none",
  "nightcore",
  "slowed_reverb",
  "bassboost",
  "8d",
  "christmas",
] as const;

/**
 * Jam playback repeat behavior.
 */
export type RepeatMode = "off" | "queue" | "track";

/**
 * All supported repeat modes.
 */
export const REPEAT_MODES: readonly RepeatMode[] = [
  "off",
  "queue",
  "track",
] as const;

/**
 * Individual entry in the collaborative Jam queue or recent playback history.
 */
export interface QueueItem {
  /** Unique queue entry UUID (allows duplicate tracks in queue and @dnd-kit sorting) */
  id: string;
  music: Music;
  addedBy: DiscordUser | null;
  /** ISO-8601 timestamp when added to queue */
  addedAt: string;
  /** When true (e.g. Mystery Queue mode), track identity should be masked until revealed/played */
  masked?: boolean;
}

/**
 * Synchronized real-time playback state for a guild's active Jam session.
 */
export interface PlaybackState {
  currentItem: QueueItem | null;
  pause: boolean;
  /** Playback cursor in milliseconds at `updatedAt` */
  positionMs: number;
  /** Total duration of `currentItem` in milliseconds */
  durationMs: number;
  /** Server epoch timestamp (ms) when `positionMs` was sampled */
  updatedAt: number;
  /** Playback volume percentage (0 - 200, default 100) */
  volume: number;
  repeatMode: RepeatMode;
  /** When enabled, newly queued tracks hide their title/author until played */
  mysteryMode: boolean;
  activeFx: AudioFxPreset;
  voiceChannelId: string | null;
  /** User IDs who have voted to skip the current track */
  skipVoterIds: string[];
  /** Threshold of votes needed to trigger a democratic skip */
  requiredSkipVotes: number;
}

/**
 * Active participant in the guild's Jam session (in Discord VC and/or web app).
 */
export interface JamListener {
  user: DiscordUser;
  inVoiceChannel: boolean;
  connectedOnWeb: boolean;
}
