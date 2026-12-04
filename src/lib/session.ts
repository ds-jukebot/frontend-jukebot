import crypto from "crypto";
import type { DiscordUser, Guild } from "@ds-jukebot/ui";

export interface SessionData {
  user: DiscordUser;
  accessToken: string;
  tokenType: string;
  exp: number;
}

export interface DiscordApiGuild {
  id: string;
  name: string;
  icon?: string | null;
  owner?: boolean;
  permissions: string;
}

export const SESSION_COOKIE_NAME = "jukebot_session";
export const OAUTH_STATE_COOKIE_NAME = "jukebot_oauth_state";

const ADMINISTRATOR_BIT = BigInt(0x8);

// In-memory cache for user guilds so the session cookie stays < 4KB
const guildsCache = new Map<string, { guilds: Guild[]; cachedAt: number }>();
const GUILDS_CACHE_TTL_MS = 60_000;

let botGuildIdsCache: { ids: Set<string>; cachedAt: number } | null = null;

export async function fetchBotGuildIds(): Promise<Set<string> | null> {
  if (
    botGuildIdsCache &&
    Date.now() - botGuildIdsCache.cachedAt < GUILDS_CACHE_TTL_MS
  ) {
    return botGuildIdsCache.ids;
  }

  const rawApiUrl =
    process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
  const backendApiUrl = rawApiUrl
    ? `${rawApiUrl.replace(/\/api\/v1\/?$/, "").replace(/\/$/, "")}/api/v1`
    : undefined;
  if (backendApiUrl) {
    try {
      const res = await fetch(`${backendApiUrl}/guilds/bot_guilds`, {
        cache: "no-store",
      });
      if (res.ok) {
        const guildIds = (await res.json()) as string[];
        const ids = new Set(guildIds);
        botGuildIdsCache = { ids, cachedAt: Date.now() };
        return ids;
      }
    } catch {
      // Fallback to DISCORD_BOT_TOKEN below if backend is offline
    }
  }

  const botToken = process.env.DISCORD_BOT_TOKEN || process.env.DISCORD_TOKEN;
  if (!botToken) {
    return null;
  }

  try {
    const res = await fetch("https://discord.com/api/users/@me/guilds", {
      headers: { Authorization: `Bot ${botToken}` },
    });
    if (!res.ok) {
      return null;
    }
    const guilds = (await res.json()) as { id: string }[];
    const ids = new Set(guilds.map((g) => g.id));
    botGuildIdsCache = { ids, cachedAt: Date.now() };
    return ids;
  } catch {
    return null;
  }
}

export function getPublicOrigin(req: {
  headers: Headers;
  nextUrl: { origin: string; protocol: string };
}): string {
  const forwardedHost = req.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = req.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  if (forwardedHost && !forwardedHost.startsWith("0.0.0.0")) {
    return `${forwardedProto || "http"}://${forwardedHost}`;
  }

  const host = req.headers.get("host")?.trim();
  if (host && !host.startsWith("0.0.0.0")) {
    const proto = req.nextUrl.protocol.replace(":", "") || "http";
    return `${proto}://${host}`;
  }

  if (process.env.DISCORD_REDIRECT_URI) {
    try {
      return new URL(process.env.DISCORD_REDIRECT_URI).origin;
    } catch {
      // Fallback below
    }
  }

  return req.nextUrl.origin;
}

export function mapDiscordGuilds(
  discordGuilds: DiscordApiGuild[],
  botGuildIds: Set<string> | null,
): Guild[] {
  return discordGuilds.map((g) => {
    const isAdmin =
      Boolean(g.owner) ||
      (BigInt(g.permissions) & ADMINISTRATOR_BIT) === ADMINISTRATOR_BIT;
    return {
      id: g.id,
      name: g.name,
      role: isAdmin ? "admin" : "member",
      iconUrl: g.icon
        ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png`
        : undefined,
      botPresent: botGuildIds ? botGuildIds.has(g.id) : false,
    };
  });
}

export function setCachedGuilds(accessToken: string, guilds: Guild[]): void {
  guildsCache.set(accessToken, { guilds, cachedAt: Date.now() });
}

export function getCachedGuilds(accessToken: string): Guild[] | null {
  const entry = guildsCache.get(accessToken);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > GUILDS_CACHE_TTL_MS) {
    guildsCache.delete(accessToken);
    return null;
  }
  return entry.guilds;
}

function getAuthSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.DISCORD_CLIENT_SECRET ||
    "dev-insecure-secret-change-me"
  );
}

function sign(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function encodeSession(data: Omit<SessionData, "exp">): string {
  const full: SessionData = {
    ...data,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const payloadB64 = Buffer.from(JSON.stringify(full)).toString("base64url");
  const signature = sign(payloadB64);
  return `${payloadB64}.${signature}`;
}

export function decodeSession(token: string | undefined): SessionData | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, signature] = parts;
  const expected = sign(payloadB64);

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    ) as SessionData;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
