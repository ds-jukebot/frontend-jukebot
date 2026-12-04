import { WebSocket } from "@fastify/websocket";
import {
  BlindTestState,
  DiscordUser,
  JamListener,
  Music,
  PlaybackState,
  Playlist,
  QueueItem,
  ReactionEventPayload,
  RolePermissionsConfig,
  ToastLevel,
  UserGuildAccess,
  WSErrorCode,
  WSServerMessage,
} from "@jukebot/types";
import type { Jukebot } from "@/bot/jukebot";

export default class WS {
  static connections = new Map<string, Map<WebSocket, DiscordUser>>();

  public static addClient(
    guildId: string,
    socket: WebSocket,
    user: DiscordUser,
  ) {
    if (!this.connections.has(guildId)) {
      this.connections.set(guildId, new Map());
    }
    this.connections.get(guildId)!.set(socket, user);
  }

  public static removeClient(guildId: string, socket: WebSocket) {
    const guildConns = this.connections.get(guildId);
    if (!guildConns) return;
    guildConns.delete(socket);
    if (guildConns.size === 0) {
      this.connections.delete(guildId);
    }
  }

  public static getWebUsers(guildId: string): DiscordUser[] {
    const guildConns = this.connections.get(guildId);
    if (!guildConns) return [];
    const byId = new Map<string, DiscordUser>();
    for (const user of guildConns.values()) {
      byId.set(user.id, user);
    }
    return Array.from(byId.values());
  }

  public static buildListeners(
    guildId: string,
    jukebot: Jukebot,
  ): JamListener[] {
    const map = new Map<string, JamListener>();

    for (const vcUser of jukebot.getVoiceListeners(guildId)) {
      map.set(vcUser.id, {
        user: vcUser,
        inVoiceChannel: true,
        connectedOnWeb: false,
      });
    }

    for (const webUser of this.getWebUsers(guildId)) {
      const existing = map.get(webUser.id);
      if (existing) {
        existing.connectedOnWeb = true;
      } else {
        map.set(webUser.id, {
          user: webUser,
          inVoiceChannel: false,
          connectedOnWeb: true,
        });
      }
    }

    return Array.from(map.values());
  }

  public static sendToSocket(socket: WebSocket, msg: WSServerMessage) {
    if (socket.readyState === 1) {
      socket.send(JSON.stringify(msg));
    }
  }

  public static broadcast(guildId: string, msg: WSServerMessage) {
    const payload = JSON.stringify(msg);
    this.connections.get(guildId)?.forEach((_user, con) => {
      if (con.readyState === 1) {
        con.send(payload);
      }
    });
  }

  public static broadcastListeners(guildId: string, jukebot: Jukebot) {
    this.broadcast(guildId, {
      type: "listeners_updated",
      payload: {
        listeners: this.buildListeners(guildId, jukebot),
      },
    });
  }

  public static broadcastChannels(guildId: string, jukebot: Jukebot) {
    const channels = jukebot.getVoiceChannelsSnapshot(guildId);
    this.broadcast(guildId, {
      type: "channels_updated",
      payload: { channels },
    });
  }

  public static updatePlayback(guildId: string, playback: PlaybackState) {
    this.broadcast(guildId, {
      type: "playback_updated",
      payload: { playback },
    });
  }

  public static updatePauseState(guildId: string, pauseState: boolean) {
    this.broadcast(guildId, {
      type: "pause_state_updated",
      payload: { pause: pauseState },
    });
  }

  public static updateQueue(
    guildId: string,
    currentItem: QueueItem | null,
    queue: QueueItem[],
    history?: QueueItem[],
  ) {
    this.broadcast(guildId, {
      type: "queue_updated",
      payload: {
        currentItem,
        queue,
        history,
        current_music: currentItem?.music ?? null,
      },
    });
  }

  public static updateVoiceChannel(guildId: string, channelId: string | null) {
    this.broadcast(guildId, {
      type: "update_vc",
      payload: { channelId },
    });
  }

  public static broadcastReaction(
    guildId: string,
    payload: ReactionEventPayload,
  ) {
    this.broadcast(guildId, {
      type: "reaction_broadcast",
      payload,
    });
  }

  public static broadcastFlames(
    guildId: string,
    hash: string,
    flamesCount: number,
    userId?: string,
  ) {
    this.broadcast(guildId, {
      type: "flames_updated",
      payload: { hash, flamesCount, userId },
    });
  }

  public static broadcastPlaylists(guildId: string, playlists: Playlist[]) {
    this.broadcast(guildId, {
      type: "playlists_updated",
      payload: { playlists },
    });
  }

  public static broadcastMusicAdded(guildId: string, music: Music) {
    this.broadcast(guildId, {
      type: "music_added",
      payload: { music },
    });
  }

  public static broadcastMusicUpdated(guildId: string, music: Music) {
    this.broadcast(guildId, {
      type: "music_updated",
      payload: { music },
    });
  }

  public static broadcastMusicRemoved(
    guildId: string,
    hash: string,
    music?: Music,
  ) {
    this.broadcast(guildId, {
      type: "music_removed",
      payload: { hash, music },
    });
  }

  public static broadcastBlindTest(guildId: string, blindTest: BlindTestState) {
    this.broadcast(guildId, {
      type: "blindtest_updated",
      payload: { blindTest },
    });
  }

  public static broadcastPermissions(
    guildId: string,
    config: RolePermissionsConfig,
    access?: UserGuildAccess,
  ) {
    this.broadcast(guildId, {
      type: "permissions_updated",
      payload: { config, access },
    });
  }

  public static broadcastToast(
    guildId: string,
    level: ToastLevel,
    title: string,
    description?: string,
    actor?: DiscordUser | null,
  ) {
    this.broadcast(guildId, {
      type: "toast_event",
      payload: { level, title, description, actor },
    });
  }

  public static error(
    guildId: string,
    code: WSErrorCode,
    message: string,
    details?: unknown,
  ) {
    this.broadcast(guildId, {
      type: "error",
      payload: {
        code,
        message,
        details: details instanceof Error ? details.message : details,
      },
    });
  }
}
