import type { DiscordRoleInfo, DiscordUser } from "./auth";

/**
 * Granular guild-level permission flags mapped to Discord roles.
 */
export type PermissionFlag =
  | "JOIN_JAM"
  | "ADD_TO_QUEUE"
  | "UPLOAD_MUSIC"
  | "ORGANIZE_QUEUE"
  | "PLAYBACK_CONTROL"
  | "MANAGE_LIBRARY"
  | "MANAGE_PERMISSIONS";

/**
 * Ordered list of all supported permission flags.
 */
export const ALL_PERMISSIONS: readonly PermissionFlag[] = [
  "JOIN_JAM",
  "ADD_TO_QUEUE",
  "UPLOAD_MUSIC",
  "ORGANIZE_QUEUE",
  "PLAYBACK_CONTROL",
  "MANAGE_LIBRARY",
  "MANAGE_PERMISSIONS",
] as const;

/**
 * Baseline permissions automatically granted when `openJamMode` is enabled on a guild.
 */
export const OPEN_JAM_DEFAULT_PERMISSIONS: readonly PermissionFlag[] = [
  "JOIN_JAM",
  "ADD_TO_QUEUE",
  "UPLOAD_MUSIC",
  "ORGANIZE_QUEUE",
  "PLAYBACK_CONTROL",
] as const;

/**
 * Persisted RBAC configuration for a Discord guild.
 */
export interface RolePermissionsConfig {
  guildId: string;
  /** When true, any guild member gets OPEN_JAM_DEFAULT_PERMISSIONS regardless of roles */
  openJamMode: boolean;
  /** Map of Discord Role ID -> granted PermissionFlags */
  rolePermissions: Record<string, PermissionFlag[]>;
}

/**
 * Effective guild access and resolved permissions for an authenticated Discord user.
 */
export interface UserGuildAccess {
  user: DiscordUser;
  guildId: string;
  isOwner: boolean;
  isAdmin: boolean;
  permissions: PermissionFlag[];
  roles: DiscordRoleInfo[];
}
