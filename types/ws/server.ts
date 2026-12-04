import type { Channel, DiscordUser } from "../auth";
import type { Music, Playlist } from "../library";
import type { RolePermissionsConfig, UserGuildAccess } from "../permissions";
import type { JamListener, PlaybackState, QueueItem } from "../playback";
import type { BlindTestState, ReactionEventPayload } from "../social";
import type { BaseWSMessage, PauseStateUpdatedWSMessage, ToastLevel } from "./base";
import type { ErrorWSMessage } from "./errors";

export interface InitialStatePayload {
  playback: PlaybackState;
  queue: QueueItem[];
  history?: QueueItem[];
  listeners: JamListener[];
  blindTest: BlindTestState;
  channels?: Channel[];
  library?: Music[];
  playlists?: Playlist[];
  access?: UserGuildAccess;
  permissionsConfig?: RolePermissionsConfig;
}

export interface InitialStateWSMessage extends BaseWSMessage {
  type: "initial_state";
  payload: InitialStatePayload;
}

export interface PlaybackUpdatedWSMessage extends BaseWSMessage {
  type: "playback_updated";
  payload: { playback: PlaybackState };
}

export interface QueueUpdatedWSMessage extends BaseWSMessage {
  type: "queue_updated";
  payload: {
    queue: QueueItem[];
    currentItem?: QueueItem | null;
    history?: QueueItem[];
    /** Optional legacy compatibility field */
    current_music?: Music | null;
  };
}

export interface UpdateVCServerMessage extends BaseWSMessage {
  type: "update_vc";
  payload: { channelId: string | null };
}

export interface ReactionBroadcastWSMessage extends BaseWSMessage {
  type: "reaction_broadcast";
  payload: ReactionEventPayload;
}

export interface FlamesUpdatedWSMessage extends BaseWSMessage {
  type: "flames_updated";
  payload: {
    hash: string;
    flamesCount: number;
    userId?: string;
  };
}

export interface PlaylistsUpdatedWSMessage extends BaseWSMessage {
  type: "playlists_updated";
  payload: { playlists: Playlist[] };
}

export interface ListenersUpdatedWSMessage extends BaseWSMessage {
  type: "listeners_updated";
  payload: { listeners: JamListener[] };
}

export interface MusicAddedWSMessage extends BaseWSMessage {
  type: "music_added";
  payload: { music: Music };
}

export interface MusicUpdatedWSMessage extends BaseWSMessage {
  type: "music_updated";
  payload: { music: Music };
}

export interface MusicRemovedWSMessage extends BaseWSMessage {
  type: "music_removed";
  payload: {
    hash: string;
    music?: Music;
  };
}

export interface BlindTestUpdatedWSMessage extends BaseWSMessage {
  type: "blindtest_updated";
  payload: { blindTest: BlindTestState };
}

export interface PermissionsUpdatedWSMessage extends BaseWSMessage {
  type: "permissions_updated";
  payload: {
    config: RolePermissionsConfig;
    access?: UserGuildAccess;
  };
}

export interface ToastEventWSMessage extends BaseWSMessage {
  type: "toast_event";
  payload: {
    level: ToastLevel;
    title: string;
    description?: string;
    actor?: DiscordUser | null;
  };
}

export interface ChannelsUpdatedWSMessage extends BaseWSMessage {
  type: "channels_updated";
  payload: { channels: Channel[] };
}

export interface PongWSMessage extends BaseWSMessage {
  type: "pong";
  payload: { ts: number };
}

export type WSServerMessage =
  | InitialStateWSMessage
  | PlaybackUpdatedWSMessage
  | QueueUpdatedWSMessage
  | UpdateVCServerMessage
  | PauseStateUpdatedWSMessage
  | ReactionBroadcastWSMessage
  | FlamesUpdatedWSMessage
  | PlaylistsUpdatedWSMessage
  | ListenersUpdatedWSMessage
  | MusicAddedWSMessage
  | MusicUpdatedWSMessage
  | MusicRemovedWSMessage
  | BlindTestUpdatedWSMessage
  | PermissionsUpdatedWSMessage
  | ToastEventWSMessage
  | ChannelsUpdatedWSMessage
  | PongWSMessage
  | ErrorWSMessage;

export type WSServerMessageType = WSServerMessage["type"];
