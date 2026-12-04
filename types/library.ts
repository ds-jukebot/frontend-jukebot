import type { DiscordUser } from "./auth";

/**
 * Audio track or short soundpad effect stored in a guild's library.
 */
export interface Music {
  /** SHA-256 content hash identifying the underlying `.opus` audio file */
  hash: string;
  /** Display title of the track */
  name: string;
  /** Artist / author name */
  author: string;
  /** Duration in seconds (0 if unknown) */
  duration: number;
  /** User who uploaded the track to this guild */
  uploadedBy?: DiscordUser | null;
  /** ISO-8601 creation timestamp */
  createdAt: string;
  /** User-defined genre/mood tags */
  tags: string[];
  /** True when categorized as a short Soundpad SFX rather than a full track */
  isSfx: boolean;
  /** Total times played in this guild */
  playCount: number;
  /** Total "flames" (likes/hype) accumulated in this guild */
  flamesCount: number;
  /** Optional CSS gradient or color seed for generated album art */
  coverGradient?: string;
}

/**
 * Editable metadata fields for updating an existing library track.
 */
export interface MusicUpdateInput {
  name?: string;
  author?: string;
  tags?: string[];
  isSfx?: boolean;
  coverGradient?: string;
}

/**
 * Saved guild playlist referencing library tracks by hash.
 */
export interface Playlist {
  id: string;
  guildId: string;
  name: string;
  description: string;
  trackHashes: string[];
  createdBy: DiscordUser | null;
  /** ISO-8601 creation timestamp */
  createdAt: string;
}

/**
 * Payload for creating a new guild playlist.
 */
export interface PlaylistCreateInput {
  name: string;
  description?: string;
  trackHashes?: string[];
}

/**
 * Payload for updating an existing guild playlist.
 */
export interface PlaylistUpdateInput {
  name?: string;
  description?: string;
  trackHashes?: string[];
}
