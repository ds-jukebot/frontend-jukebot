import {
  ChannelType,
  Client,
  Collection,
  Events,
  GatewayIntentBits,
  PermissionsBitField,
} from "discord.js";
import Jukebox from "./lib/jukebox";
import {
  DISCORD_APP_ID,
  DISCORD_CLIENT_ID,
  DISCORD_TOKEN,
} from "@/config/constants";
import LibraryService from "@/services/library.service";
import Logger from "@/utils/logger";
import WS from "@/utils/ws";
import {
  Channel,
  DiscordRoleInfo,
  DiscordUser,
  Music,
} from "@jukebot/types";

export interface MemberRoleResolution {
  isMember: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  roleIds: string[];
  roles: DiscordRoleInfo[];
}

export class Jukebot {
  private static readonly memberAccessCacheTtlMs = 15_000;
  private jukeboxes = new Collection<string, Jukebox>();
  private voiceDisconnectTimers = new Collection<string, NodeJS.Timeout>();
  private memberAccessCache = new Map<
    string,
    { expiresAt: number; value: MemberRoleResolution }
  >();
  private client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
  });

  constructor() {
    if (!DISCORD_TOKEN) {
      Logger.warn(
        "DISCORD_TOKEN is not set. Discord bot client will remain offline until configured.",
      );
    } else {
      this.client.login(DISCORD_TOKEN).catch((err) => {
        Logger.error(
          `Login bot client failed: ${err?.message ?? String(err)}`,
        );
      });
    }

    this.client.once(Events.ClientReady, (client) => {
      Logger.info(`Discord bot ready as ${client.user.tag}`);
    });

    this.client.on("voiceStateUpdate", (oldState, newState) => {
      const botId = this.client.user?.id;
      const guildId = newState.guild?.id ?? oldState.guild?.id;
      if (!guildId) return;

      const oldMemberId = oldState.member?.id;
      const newMemberId = newState.member?.id;

      // Update listener presence, channel counts & skip threshold when any user changes VC
      if (oldMemberId !== botId && newMemberId !== botId) {
        const jukebox = this.jukeboxes.get(guildId);
        if (jukebox) {
          jukebox.recalculateSkipVotes();
        }
        WS.broadcastListeners(guildId, this);
        WS.broadcastChannels(guildId, this);
        return;
      }

      if (!botId) return;

      const oldChannelId = oldState.channelId ?? null;
      const newChannelId = newState.channelId ?? null;
      if (oldChannelId === newChannelId) return;

      if (!newChannelId) {
        const jukebox = this.jukeboxes.get(guildId);
        jukebox?.disconnectVoiceConnection();
        this.scheduleVoiceDisconnect(guildId);
        WS.broadcastListeners(guildId, this);
        WS.broadcastChannels(guildId, this);
        return;
      }

      this.cancelVoiceDisconnect(guildId);

      const jukebox = this.jukeboxes.get(guildId);
      if (jukebox) {
        void jukebox.moveVoiceConnection(newChannelId).catch((err) => {
          console.error(
            `moveVoiceConnection: Failed for guild ${guildId}:`,
            err,
          );
        });
      }

      WS.updateVoiceChannel(guildId, newChannelId);
      WS.broadcastListeners(guildId, this);
      WS.broadcastChannels(guildId, this);
    });

    this.client.on("guildMemberUpdate", (_oldMember, newMember) => {
      this.invalidateMemberAccessCache(newMember.guild.id, newMember.id);
    });

    this.client.on("roleUpdate", (_oldRole, newRole) => {
      this.invalidateMemberAccessCache(newRole.guild.id);
    });

    this.client.on("roleDelete", (role) => {
      this.invalidateMemberAccessCache(role.guild.id);
    });

    this.client.on("channelCreate", (channel) => {
      if ("guild" in channel && channel.type === ChannelType.GuildVoice) {
        WS.broadcastChannels(channel.guild.id, this);
      }
    });

    this.client.on("channelUpdate", (_oldChannel, newChannel) => {
      if ("guild" in newChannel && newChannel.type === ChannelType.GuildVoice) {
        WS.broadcastChannels(newChannel.guild.id, this);
      }
    });

    this.client.on("channelDelete", (channel) => {
      if ("guild" in channel && channel.type === ChannelType.GuildVoice) {
        WS.broadcastChannels(channel.guild.id, this);
      }
    });
  }

  public invalidateMemberAccessCache(guildId: string, userId?: string): void {
    if (userId) {
      this.memberAccessCache.delete(`${guildId}:${userId}`);
      return;
    }
    const prefix = `${guildId}:`;
    for (const key of this.memberAccessCache.keys()) {
      if (key.startsWith(prefix)) {
        this.memberAccessCache.delete(key);
      }
    }
  }

  private scheduleVoiceDisconnect(guildId: string): void {
    if (this.voiceDisconnectTimers.has(guildId)) return;

    const timer = setTimeout(() => {
      this.voiceDisconnectTimers.delete(guildId);
      this.destroyJukebox(guildId);
      WS.updateVoiceChannel(guildId, null);
      WS.broadcastListeners(guildId, this);
      WS.broadcastChannels(guildId, this);
    }, 1500);

    this.voiceDisconnectTimers.set(guildId, timer);
  }

  private cancelVoiceDisconnect(guildId: string): void {
    const timer = this.voiceDisconnectTimers.get(guildId);
    if (!timer) return;

    clearTimeout(timer);
    this.voiceDisconnectTimers.delete(guildId);
  }

  public getJukebox(guildId: string): Jukebox | undefined {
    return this.jukeboxes.get(guildId);
  }

  public async createJukebox(guildId: string): Promise<Jukebox | null> {
    let guild;
    try {
      guild = await this.client.guilds.fetch(guildId);
    } catch {
      console.error(`createJukebox: Fetching guild failed: ${guildId}`);
      return null;
    }

    let jukebox = this.jukeboxes.get(guildId);
    if (!jukebox) {
      jukebox = new Jukebox(guild);
      this.jukeboxes.set(guildId, jukebox);
    }

    return jukebox;
  }

  public destroyJukebox(guildId: string): void {
    this.cancelVoiceDisconnect(guildId);

    const jukebox = this.jukeboxes.get(guildId);
    if (jukebox) {
      jukebox.destroy();
      this.jukeboxes.delete(guildId);
    }
  }

  public getBotInviteUrl(): string {
    const clientId = DISCORD_CLIENT_ID || DISCORD_APP_ID;
    if (!clientId) return "";
    return `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&permissions=3147776&scope=bot`;
  }

  public getVoiceChannelsSnapshot(guildId: string): Channel[] {
    const guild = this.client.guilds.cache.get(guildId);
    if (!guild) return [];

    return guild.channels.cache
      .filter((channel) => channel.type === ChannelType.GuildVoice)
      .sort((a, b) => {
        const posA = "rawPosition" in a ? a.rawPosition : 0;
        const posB = "rawPosition" in b ? b.rawPosition : 0;
        return posA - posB;
      })
      .map((channel) => ({
        id: channel.id,
        name: channel.name,
        userCount: channel.isVoiceBased()
          ? channel.members.filter((m) => !m.user.bot).size
          : 0,
      }));
  }

  public async getChannels(
    guildId: string,
    channelType?: ChannelType,
  ): Promise<Channel[] | null> {
    let guild = this.client.guilds.cache.get(guildId);
    if (!guild) {
      try {
        guild = await this.client.guilds.fetch(guildId);
      } catch {
        console.error(`getChannels: Fetching guild failed: ${guildId}`);
        return null;
      }
    }

    return guild.channels.cache
      .filter((channel) =>
        channelType !== undefined ? channel.type === channelType : true,
      )
      .sort((a, b) => {
        const posA = "rawPosition" in a ? a.rawPosition : 0;
        const posB = "rawPosition" in b ? b.rawPosition : 0;
        return posA - posB;
      })
      .map((channel) => ({
        id: channel.id,
        name: channel.name,
        userCount: channel.isVoiceBased()
          ? channel.members.filter((m) => !m.user.bot).size
          : 0,
      }));
  }

  public async getGuildRoles(guildId: string): Promise<DiscordRoleInfo[]> {
    const guild =
      this.client.guilds.cache.get(guildId) ??
      (await this.client.guilds.fetch(guildId));
    if (guild.roles.cache.size === 0) {
      await guild.roles.fetch();
    }
    return guild.roles.cache
      .filter((role) => !role.managed)
      .sort((a, b) => b.position - a.position)
      .map((role) => ({
        id: role.id,
        name: role.id === guild.id ? "@everyone" : role.name,
        color:
          role.color && role.color !== 0
            ? `#${role.color.toString(16).padStart(6, "0")}`
            : "#99AAB5",
        position: role.position,
        isEveryone: role.id === guild.id,
      }));
  }

  public async resolveMemberRolesAndAdmin(
    guildId: string,
    userId: string,
  ): Promise<MemberRoleResolution> {
    const cacheKey = `${guildId}:${userId}`;
    const cached = this.memberAccessCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    try {
      const guild =
        this.client.guilds.cache.get(guildId) ??
        (await this.client.guilds.fetch(guildId));
      const member =
        guild.members.cache.get(userId) ?? (await guild.members.fetch(userId));
      const isOwner = guild.ownerId === userId;
      const isAdmin =
        isOwner ||
        member.permissions.has(PermissionsBitField.Flags.Administrator);

      const allRoles = await this.getGuildRoles(guildId);
      const memberRoleSet = new Set(member.roles.cache.keys());
      const memberRoles = allRoles.filter(
        (r) => r.isEveryone || memberRoleSet.has(r.id),
      );

      const resolution: MemberRoleResolution = {
        isMember: true,
        isOwner,
        isAdmin,
        roleIds: Array.from(memberRoleSet),
        roles: memberRoles,
      };
      this.memberAccessCache.set(cacheKey, {
        expiresAt: Date.now() + Jukebot.memberAccessCacheTtlMs,
        value: resolution,
      });
      return resolution;
    } catch {
      return {
        isMember: false,
        isOwner: false,
        isAdmin: false,
        roleIds: [],
        roles: [],
      };
    }
  }

  public getVoiceListeners(guildId: string): DiscordUser[] {
    const guild = this.client.guilds.cache.get(guildId);
    const jukebox = this.jukeboxes.get(guildId);
    if (!guild || !jukebox?.voiceChannelId) return [];

    const channel = guild.channels.cache.get(jukebox.voiceChannelId);
    if (!channel || !channel.isVoiceBased()) return [];

    return channel.members
      .filter((m) => !m.user.bot)
      .map((m) => ({
        id: m.user.id,
        username: m.user.username,
        globalName: m.user.globalName ?? m.displayName ?? null,
        avatar: m.user.avatar ?? null,
      }));
  }

  public getActiveListenersCount(guildId: string): number {
    return WS.buildListeners(guildId, this).length;
  }

  public async getMusics(guildId: string): Promise<Music[]> {
    return await LibraryService.getMusics(guildId);
  }

  public isInGuild(guildId: string): boolean {
    return this.client.guilds.cache.has(guildId);
  }
}
