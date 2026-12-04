import { eq } from "drizzle-orm";
import { db } from "@/db";
import { guildPermissions } from "@/db/schema";
import type { Jukebot } from "@/bot/jukebot";
import {
  ALL_PERMISSIONS,
  DiscordUser,
  OPEN_JAM_DEFAULT_PERMISSIONS,
  PermissionFlag,
  RolePermissionsConfig,
  UserGuildAccess,
} from "@jukebot/types";

const VALID_PERMISSION_SET = new Set<string>(ALL_PERMISSIONS);

function sanitizePermissionFlags(flags: unknown): PermissionFlag[] {
  if (!Array.isArray(flags)) return [];
  const unique = new Set<PermissionFlag>();
  for (const item of flags) {
    if (typeof item === "string" && VALID_PERMISSION_SET.has(item)) {
      unique.add(item as PermissionFlag);
    }
  }
  return Array.from(unique);
}

export default class PermissionsService {
  static defaultConfig(guildId: string): RolePermissionsConfig {
    return {
      guildId,
      openJamMode: false,
      rolePermissions: {
        [guildId]: ["JOIN_JAM", "ADD_TO_QUEUE", "UPLOAD_MUSIC"],
      },
    };
  }

  static async getPermissionsConfig(
    guildId: string,
  ): Promise<RolePermissionsConfig> {
    const rows = await db
      .select()
      .from(guildPermissions)
      .where(eq(guildPermissions.guildId, guildId))
      .limit(1);

    if (rows.length === 0) {
      return this.defaultConfig(guildId);
    }

    const row = rows[0];
    let parsedMap: Record<string, PermissionFlag[]> = {};
    try {
      const raw = JSON.parse(row.rolePermissionsJson) as Record<string, unknown>;
      for (const [roleId, flags] of Object.entries(raw ?? {})) {
        parsedMap[roleId] = sanitizePermissionFlags(flags);
      }
    } catch {
      parsedMap = {};
    }

    return {
      guildId,
      openJamMode: row.openJamMode === 1,
      rolePermissions: parsedMap,
    };
  }

  static async savePermissionsConfig(
    guildId: string,
    input: {
      openJamMode?: boolean;
      rolePermissions?: Record<string, PermissionFlag[]>;
    },
  ): Promise<RolePermissionsConfig> {
    const existing = await this.getPermissionsConfig(guildId);
    const nextOpenJamMode =
      typeof input.openJamMode === "boolean"
        ? input.openJamMode
        : existing.openJamMode;

    const nextRolePermissions: Record<string, PermissionFlag[]> = {};
    const sourceMap = input.rolePermissions ?? existing.rolePermissions;
    for (const [roleId, flags] of Object.entries(sourceMap)) {
      const cleaned = sanitizePermissionFlags(flags);
      if (cleaned.length > 0 || roleId === guildId) {
        nextRolePermissions[roleId] = cleaned;
      }
    }

    const serialized = JSON.stringify(nextRolePermissions);
    await db
      .insert(guildPermissions)
      .values({
        guildId,
        openJamMode: nextOpenJamMode ? 1 : 0,
        rolePermissionsJson: serialized,
      })
      .onConflictDoUpdate({
        target: guildPermissions.guildId,
        set: {
          openJamMode: nextOpenJamMode ? 1 : 0,
          rolePermissionsJson: serialized,
        },
      });

    return {
      guildId,
      openJamMode: nextOpenJamMode,
      rolePermissions: nextRolePermissions,
    };
  }

  static async getUserGuildAccess(
    jukebot: Jukebot,
    guildId: string,
    user: DiscordUser,
  ): Promise<UserGuildAccess> {
    const memberInfo = await jukebot.resolveMemberRolesAndAdmin(guildId, user.id);

    if (!memberInfo.isMember) {
      return {
        user,
        guildId,
        isOwner: false,
        isAdmin: false,
        permissions: [],
        roles: [],
      };
    }

    if (memberInfo.isOwner || memberInfo.isAdmin) {
      return {
        user,
        guildId,
        isOwner: memberInfo.isOwner,
        isAdmin: memberInfo.isAdmin,
        permissions: [...ALL_PERMISSIONS],
        roles: memberInfo.roles,
      };
    }

    const config = await this.getPermissionsConfig(guildId);
    const granted = new Set<PermissionFlag>();

    if (config.openJamMode) {
      for (const flag of OPEN_JAM_DEFAULT_PERMISSIONS) {
        granted.add(flag);
      }
    }

    // @everyone role shares the guildId
    for (const flag of config.rolePermissions[guildId] ?? []) {
      granted.add(flag);
    }

    for (const roleId of memberInfo.roleIds) {
      for (const flag of config.rolePermissions[roleId] ?? []) {
        granted.add(flag);
      }
    }

    return {
      user,
      guildId,
      isOwner: false,
      isAdmin: false,
      permissions: ALL_PERMISSIONS.filter((flag) => granted.has(flag)),
      roles: memberInfo.roles,
    };
  }

  static hasPermission(
    access: UserGuildAccess,
    flag: PermissionFlag,
  ): boolean {
    if (access.isOwner || access.isAdmin) return true;
    return access.permissions.includes(flag);
  }
}
