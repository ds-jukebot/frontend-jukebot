import type { AudioFxPreset, RepeatMode } from "../playback";
import type { ReactionEmoji } from "../social";
import type { BaseWSMessage, PauseStateUpdatedWSMessage } from "./base";

export interface UpdateVCClientMessage extends BaseWSMessage {
  type: "update_vc";
  payload: { channelId?: string | null };
}

export interface SeekAudioWSMessage extends BaseWSMessage {
  type: "seek_audio";
  payload: { positionMs: number };
}

export interface SetVolumeWSMessage extends BaseWSMessage {
  type: "set_volume";
  payload: { volume: number };
}

export interface SetRepeatModeWSMessage extends BaseWSMessage {
  type: "set_repeat_mode";
  payload: { repeatMode: RepeatMode };
}

export interface SetAudioFxWSMessage extends BaseWSMessage {
  type: "set_audio_fx";
  payload: { preset: AudioFxPreset };
}

export interface SetMysteryModeWSMessage extends BaseWSMessage {
  type: "set_mystery_mode";
  payload: { enabled: boolean };
}

export interface NextAudioWSMessage extends BaseWSMessage {
  type: "next_audio";
}

export interface PreviousAudioWSMessage extends BaseWSMessage {
  type: "previous_audio";
}

export interface ClearQueueWSMessage extends BaseWSMessage {
  type: "clear_queue";
}

export interface ShuffleQueueWSMessage extends BaseWSMessage {
  type: "shuffle_queue";
}

export interface ReorderQueueWSMessage extends BaseWSMessage {
  type: "reorder_queue";
  /** Complete ordered list of QueueItem IDs after @dnd-kit drag-and-drop */
  payload: { itemIds: string[] };
}

export interface RemoveFromQueueWSMessage extends BaseWSMessage {
  type: "remove_from_queue";
  payload: { itemId: string };
}

export interface PlayImmediatelyWSMessage extends BaseWSMessage {
  type: "play_immediately";
  payload: { hash: string };
}

export interface PlayNextWSMessage extends BaseWSMessage {
  type: "play_next";
  payload: { hash: string };
}

/**
 * Enqueue / play track by hash (kept for backward compatibility alongside `play_immediately` / `play_next`).
 */
export interface PlayMusicWSMessage extends BaseWSMessage {
  type: "play_music";
  payload: { hash: string };
}

export interface VoteSkipWSMessage extends BaseWSMessage {
  type: "vote_skip";
}

export interface SendReactionWSMessage extends BaseWSMessage {
  type: "send_reaction";
  payload: { emoji: ReactionEmoji };
}

export interface TriggerChaosWSMessage extends BaseWSMessage {
  type: "trigger_chaos";
  payload?: { count?: number };
}

export interface PlaySfxWSMessage extends BaseWSMessage {
  type: "play_sfx";
  payload: { hash: string };
}

export interface BlindTestStartWSMessage extends BaseWSMessage {
  type: "blindtest_start";
  payload?: {
    totalRounds?: number;
    snippetDurationSec?: number;
  };
}

export interface BlindTestGuessWSMessage extends BaseWSMessage {
  type: "blindtest_guess";
  payload: { guess: string };
}

export interface BlindTestStopWSMessage extends BaseWSMessage {
  type: "blindtest_stop";
}

export interface PingWSMessage extends BaseWSMessage {
  type: "ping";
  payload?: { ts?: number };
}

export type WSClientMessage =
  | UpdateVCClientMessage
  | PauseStateUpdatedWSMessage
  | SeekAudioWSMessage
  | SetVolumeWSMessage
  | SetRepeatModeWSMessage
  | SetAudioFxWSMessage
  | SetMysteryModeWSMessage
  | NextAudioWSMessage
  | PreviousAudioWSMessage
  | ClearQueueWSMessage
  | ShuffleQueueWSMessage
  | ReorderQueueWSMessage
  | RemoveFromQueueWSMessage
  | PlayImmediatelyWSMessage
  | PlayNextWSMessage
  | PlayMusicWSMessage
  | VoteSkipWSMessage
  | SendReactionWSMessage
  | TriggerChaosWSMessage
  | PlaySfxWSMessage
  | BlindTestStartWSMessage
  | BlindTestGuessWSMessage
  | BlindTestStopWSMessage
  | PingWSMessage;

export type WSClientMessageType = WSClientMessage["type"];
