/**
 * Voice channel representation within a Discord guild.
 */
export interface Channel {
  id: string;
  name: string;
  /** Number of non-bot users currently connected to this voice channel */
  userCount?: number;
}

/**
 * Authenticated Discord user profile (resolved via Discord OAuth2 or guild cache).
 */
export interface DiscordUser {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
}

/**
 * Discord guild role metadata used for role-based access control (RBAC) configuration.
 */
export interface DiscordRoleInfo {
  id: string;
  name: string;
  /** Hex color string (e.g. "#5865F2" or "#99AAB5") */
  color: string;
  position: number;
  isEveryone: boolean;
}

/**
 * Summary of a Discord guild returned on the server selection / dashboard page.
 */
export interface GuildSummary {
  id: string;
  name: string;
  icon: string | null;
  botPresent: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  activeListenersCount: number;
  currentTrackName: string | null;
  inviteUrl?: string | null;
}
