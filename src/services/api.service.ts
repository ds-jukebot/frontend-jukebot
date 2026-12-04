import { getEnvVar } from "@/config/constants";
import type {
  BotGuildSettings,
  Channel,
  DiscordRole,
  Music,
  Playlist,
} from "@ds-jukebot/types";
import axios from "axios";

const apiUrl = () => getEnvVar("NEXT_PUBLIC_API_URL");
const baseApiUrl = () => apiUrl().replace(/\/api\/v1\/?$/, "") + "/api/v1";

export default class ApiService {
  // Channels
  static async getChannels(guildId: string) {
    return await axios.get<Channel[]>(
      `${apiUrl()}/guilds/get_channels/${guildId}`,
      { headers: { "Content-Type": "application/json" } },
    );
  }

  static async getSelectedChannelId(guildId: string) {
    return await axios.get<{ ok: boolean; channel_id?: string | null }>(
      `${apiUrl()}/guilds/get_selected_channel/${guildId}`,
      { headers: { "Content-Type": "application/json" } },
    );
  }

  // Musics & Queue
  static async addToQueue(guildId: string, musicHash: string) {
    return await axios.put<Music[]>(
      `${apiUrl()}/guilds/add_to_queue/${guildId}/${musicHash}`,
      { headers: { "Content-Type": "application/json" } },
    );
  }

  static async getMusics(guildId: string) {
    return await axios.get<Music[]>(
      `${apiUrl()}/guilds/get_musics/${guildId}`,
      { headers: { "Content-Type": "application/json" } },
    );
  }

  static async getQueue(guildId: string) {
    return await axios.get<{
      ok: boolean;
      current_music?: Music;
      queue: Music[];
    }>(`${apiUrl()}/guilds/get_queue/${guildId}`, {
      headers: { "Content-Type": "application/json" },
    });
  }

  static async getPauseState(guildId: string) {
    return await axios.get<boolean>(
      `${apiUrl()}/guilds/get_pause_state/${guildId}`,
    );
  }

  static async uploadMusic(
    guildId: string,
    fileName: string,
    fileType: string,
    rawData: unknown,
    title?: string,
    author?: string,
  ) {
    return await axios.post<Music>(
      `${apiUrl()}/library/file/${guildId}`,
      rawData,
      {
        headers: {
          "Content-Type": fileType || "audio/*",
          "X-File-Name": encodeURI(fileName),
          ...(title ? { "X-File-Title": encodeURI(title) } : {}),
          ...(author ? { "X-File-Author": encodeURI(author) } : {}),
        },
      },
    );
  }

  static async renameMusic(guildId: string, musicHash: string, name: string) {
    return await axios.patch<Music>(
      `${apiUrl()}/library/rename_music/${guildId}/${musicHash}`,
      { name },
    );
  }

  static async deleteMusic(guildId: string, musicHash: string) {
    return await axios.delete(
      `${apiUrl()}/library/delete_music/${guildId}/${musicHash}`,
    );
  }

  // Playlists
  static async getPlaylists(guildId: string) {
    return await axios.get<Playlist[]>(`${baseApiUrl()}/playlists/${guildId}`);
  }

  static async createPlaylist(guildId: string, name: string) {
    return await axios.post<Playlist[]>(
      `${baseApiUrl()}/playlists/${guildId}`,
      { name },
    );
  }

  static async renamePlaylist(
    guildId: string,
    playlistId: string,
    name: string,
  ) {
    return await axios.patch<Playlist[]>(
      `${baseApiUrl()}/playlists/${guildId}/${playlistId}`,
      { name },
    );
  }

  static async deletePlaylist(guildId: string, playlistId: string) {
    return await axios.delete<Playlist[]>(
      `${baseApiUrl()}/playlists/${guildId}/${playlistId}`,
    );
  }

  static async removeTrackFromPlaylist(
    guildId: string,
    playlistId: string,
    musicHash: string,
  ) {
    return await axios.delete<Playlist[]>(
      `${baseApiUrl()}/playlists/${guildId}/${playlistId}/tracks/${musicHash}`,
    );
  }

  static async moveTrackBetweenPlaylists(
    guildId: string,
    fromPlaylistId: string | null,
    toPlaylistId: string,
    musicHash: string,
  ) {
    return await axios.post<Playlist[]>(
      `${baseApiUrl()}/playlists/${guildId}/move`,
      { fromPlaylistId, toPlaylistId, musicHash },
    );
  }

  // Guild Roles & Settings
  static async getGuildRoles(guildId: string) {
    return await axios.get<DiscordRole[]>(
      `${apiUrl()}/guilds/${guildId}/roles`,
    );
  }

  static async getGuildSettings(guildId: string) {
    return await axios.get<BotGuildSettings>(
      `${apiUrl()}/guilds/${guildId}/settings`,
    );
  }

  static async updateGuildSettings(
    guildId: string,
    settings: BotGuildSettings,
  ) {
    return await axios.put<BotGuildSettings>(
      `${apiUrl()}/guilds/${guildId}/settings`,
      settings,
    );
  }
}
