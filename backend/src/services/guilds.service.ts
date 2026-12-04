import { ChannelType } from "discord.js";
import { Jukebot } from "@/bot/jukebot";
import LibraryService from "@/services/library.service";
import { DiscordUser } from "@jukebot/types";

export default class GuildsService {
  private static async getJukebox(jukebot: Jukebot, guildId: string) {
    const guildJukebox = await jukebot.createJukebox(guildId);
    if (!guildJukebox) {
      throw new Error(`Impossible de créer la jukebox du serveur ${guildId}`);
    }
    return guildJukebox;
  }

  static async getChannels(jukebot: Jukebot, guildId: string) {
    return await jukebot.getChannels(guildId, ChannelType.GuildVoice);
  }

  static async getSelectedChannel(jukebot: Jukebot, guildId: string) {
    return (await this.getJukebox(jukebot, guildId)).voiceChannelId ?? null;
  }

  static async getMusics(jukebot: Jukebot, guildId: string) {
    return await jukebot.getMusics(guildId);
  }

  static async getCurrentItem(jukebot: Jukebot, guildId: string) {
    return (await this.getJukebox(jukebot, guildId)).currentItem;
  }

  static async addToQueue(
    jukebot: Jukebot,
    guildId: string,
    musicHash: string,
    addedBy: DiscordUser | null,
    playNext = false,
  ) {
    const music = await LibraryService.getMusic(guildId, musicHash);
    if (!music) {
      throw new Error("Musique introuvable dans la bibliothèque.");
    }
    const jukebox = await this.getJukebox(jukebot, guildId);
    return await jukebox.enqueue(music, addedBy, playNext);
  }

  static async getQueue(jukebot: Jukebot, guildId: string) {
    return (await this.getJukebox(jukebot, guildId)).getPublicQueue();
  }

  static async getHistory(jukebot: Jukebot, guildId: string) {
    return (await this.getJukebox(jukebot, guildId)).history;
  }

  static async getPauseState(jukebot: Jukebot, guildId: string) {
    return (await this.getJukebox(jukebot, guildId)).pauseState;
  }
}
