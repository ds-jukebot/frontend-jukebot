import type { DiscordUser } from "./auth";
import type { Music } from "./library";

/**
 * Supported live floating reactions in a Jam session.
 */
export type ReactionEmoji = "🔥" | "🕺" | "💀" | "❤️" | "🍅" | "❄️" | "🎄";

/**
 * All supported live reaction emojis.
 */
export const REACTION_EMOJIS: readonly ReactionEmoji[] = [
  "🔥",
  "🕺",
  "💀",
  "❤️",
  "🍅",
  "❄️",
  "🎄",
] as const;

/**
 * Broadcast payload when a listener triggers a floating reaction.
 */
export interface ReactionEventPayload {
  id: string;
  emoji: ReactionEmoji;
  user: DiscordUser;
  musicHash?: string | null;
  /** ISO-8601 timestamp */
  createdAt: string;
}

/**
 * Lifecycle state of the server-library Blind Test quiz game.
 */
export type BlindTestStatus =
  | "idle"
  | "playing_round"
  | "round_reveal"
  | "finished";

/**
 * Player leaderboard entry in an active or finished Blind Test session.
 */
export interface BlindTestScoreEntry {
  user: DiscordUser;
  points: number;
  correctGuesses: number;
}

/**
 * Round winner details revealed at the end of a Blind Test round.
 */
export interface BlindTestRoundWinner {
  user: DiscordUser;
  guessedTitle: boolean;
  guessedAuthor: boolean;
  pointsAwarded: number;
  /** Milliseconds elapsed from round start to guess */
  timeMs?: number;
}

/**
 * Synchronized state of a guild's Blind Test mini-game.
 */
export interface BlindTestState {
  status: BlindTestStatus;
  round: number;
  totalRounds: number;
  snippetDurationSec: number;
  /** Epoch timestamp (ms) when the current round ends, or null when not in `playing_round` */
  roundEndsAt: number | null;
  /** Progressive hint (e.g. masked title pattern), or null */
  hint: string | null;
  /** Track revealed during `round_reveal` / `finished`, or null while hidden */
  revealedMusic: Music | null;
  roundWinners: BlindTestRoundWinner[];
  scores: BlindTestScoreEntry[];
}

/**
 * Ranked track entry in DJ Wrapped / Guild Stats.
 */
export interface TopTrackStat {
  music: Music;
  playCount: number;
  flamesCount: number;
}

/**
 * Ranked DJ / contributor entry in DJ Wrapped / Guild Stats.
 */
export interface TopDjStat {
  user: DiscordUser;
  tracksAdded: number;
  flamesReceived: number;
  listenSecondsTriggered?: number;
}

/**
 * Historical playback log entry for a guild.
 */
export interface PlayHistoryEntry {
  id: string;
  music: Music;
  playedBy: DiscordUser | null;
  /** ISO-8601 timestamp */
  playedAt: string;
}

/**
 * Aggregated "DJ Wrapped" & historical analytics for a Discord guild.
 */
export interface GuildStats {
  totalPlays: number;
  totalListenSeconds: number;
  topTracks: TopTrackStat[];
  topDjs: TopDjStat[];
  recentHistory: PlayHistoryEntry[];
}
