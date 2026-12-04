import axios from "axios";
import { getEnvVar } from "@/config/constants";
import {
  Channel,
  DiscordRoleInfo,
  DiscordUser,
  GuildStats,
  GuildSummary,
  Music,
  MusicUpdateInput,
  PermissionFlag,
  Playlist,
  PlaylistCreateInput,
  PlaylistUpdateInput,
  QueueItem,
  RolePermissionsConfig,
  UserGuildAccess,
} from "@jukebot/types";

const apiUrl = () => getEnvVar("NEXT_PUBLIC_API_URL");

const http = axios.create({
  withCredentials: true,
});

export default class ApiService {
  // Auth

  static getDiscordLoginUrl(): string {
    return `${apiUrl()}/auth/discord`;
  }

  static async getMe() {
    return await http.get<{ authenticated: boolean; user: DiscordUser }>(
      `${apiUrl()}/auth/me`,
    );
  }

  static async logout() {
    return await http.post<{ ok: boolean }>(`${apiUrl()}/auth/logout`);
  }

  static async getWsTicket() {
    return await http.get<{ ticket: string }>(`${apiUrl()}/auth/ws-ticket`);
  }

  static async getGuilds() {
    return await http.get<GuildSummary[]>(`${apiUrl()}/auth/guilds`);
  }

  // Guild Access & Permissions

  static async getGuildAccess(guildId: string) {
    return await http.get<{
      access: UserGuildAccess;
      config: RolePermissionsConfig;
      roles: DiscordRoleInfo[];
    }>(`${apiUrl()}/guilds/${guildId}/access`);
  }

  static async updatePermissions(
    guildId: string,
    payload: {
      openJamMode?: boolean;
      rolePermissions?: Record<string, PermissionFlag[]>;
    },
  ) {
    return await http.put<{ ok: boolean; config: RolePermissionsConfig }>(
      `${apiUrl()}/guilds/${guildId}/permissions`,
      payload,
    );
  }

  // Channels & Queue

  static async getChannels(guildId: string) {
    return await http.get<Channel[]>(
      `${apiUrl()}/guilds/get_channels/${guildId}`,
    );
  }

  static async addToQueue(guildId: string, musicHash: string) {
    return await http.put<{ ok: boolean; item: QueueItem }>(
      `${apiUrl()}/guilds/add_to_queue/${guildId}/${musicHash}`,
    );
  }

  static async getMusics(guildId: string) {
    return await http.get<Music[]>(
      `${apiUrl()}/guilds/get_musics/${guildId}`,
    );
  }

  static async getGuildStats(guildId: string) {
    return await http.get<GuildStats>(`${apiUrl()}/guilds/${guildId}/stats`);
  }

  // Playlists

  static async getPlaylists(guildId: string) {
    return await http.get<Playlist[]>(
      `${apiUrl()}/guilds/${guildId}/playlists`,
    );
  }

  static async createPlaylist(guildId: string, payload: PlaylistCreateInput) {
    return await http.post<Playlist>(
      `${apiUrl()}/guilds/${guildId}/playlists`,
      payload,
    );
  }

  static async updatePlaylist(
    guildId: string,
    playlistId: string,
    payload: PlaylistUpdateInput,
  ) {
    return await http.patch<Playlist>(
      `${apiUrl()}/guilds/${guildId}/playlists/${playlistId}`,
      payload,
    );
  }

  static async deletePlaylist(guildId: string, playlistId: string) {
    return await http.delete<{ ok: boolean }>(
      `${apiUrl()}/guilds/${guildId}/playlists/${playlistId}`,
    );
  }

  static async enqueuePlaylist(guildId: string, playlistId: string) {
    return await http.post<{ ok: boolean; added: number }>(
      `${apiUrl()}/guilds/${guildId}/playlists/${playlistId}/enqueue`,
    );
  }

  // Library

  static async uploadMusic(
    guildId: string,
    fileName: string,
    fileType: string,
    rawData: ArrayBuffer,
    options?: {
      author?: string;
      tags?: string[];
      isSfx?: boolean;
      onProgress?: (percent: number) => void;
    },
  ) {
    return await http.post<Music>(
      `${apiUrl()}/library/file/${guildId}`,
      rawData,
      {
        headers: {
          "Content-Type": fileType || "audio/mpeg",
          "X-File-Name": encodeURIComponent(fileName),
          ...(options?.author
            ? { "X-Author": encodeURIComponent(options.author) }
            : {}),
          ...(options?.tags?.length
            ? { "X-Tags": encodeURIComponent(JSON.stringify(options.tags)) }
            : {}),
          ...(options?.isSfx !== undefined
            ? { "X-Is-Sfx": String(options.isSfx) }
            : {}),
        },
        onUploadProgress: (evt) => {
          if (options?.onProgress && evt.total) {
            options.onProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      },
    );
  }

  static async uploadFromUrl(
    guildId: string,
    payload: {
      url: string;
      name?: string;
      author?: string;
      tags?: string[];
      isSfx?: boolean;
    },
  ) {
    return await http.post<Music>(
      `${apiUrl()}/library/url/${guildId}`,
      payload,
    );
  }

  static async updateMusic(
    guildId: string,
    musicHash: string,
    payload: MusicUpdateInput,
  ) {
    return await http.patch<Music>(
      `${apiUrl()}/library/${guildId}/${musicHash}`,
      payload,
    );
  }

  static async toggleFlame(guildId: string, musicHash: string) {
    return await http.post<{ flamesCount: number; liked: boolean }>(
      `${apiUrl()}/library/${guildId}/${musicHash}/flame`,
    );
  }

  static getPreviewUrl(guildId: string, musicHash: string): string {
    return `${apiUrl()}/library/${guildId}/${musicHash}/preview`;
  }

  static async deleteMusic(guildId: string, musicHash: string) {
    return await http.delete<{ ok: boolean }>(
      `${apiUrl()}/library/delete_music/${guildId}/${musicHash}`,
    );
  }
}
