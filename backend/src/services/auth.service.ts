import crypto from "crypto";
import jwt from "jsonwebtoken";
import {
  DISCORD_APP_ID,
  DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET,
  DISCORD_REDIRECT_URI,
  DISCORD_TOKEN,
  JWT_SECRET,
} from "@/config/constants";
import Logger from "@/utils/logger";
import { DiscordUser, GuildSummary } from "@jukebot/types";
import type { Jukebot } from "@/bot/jukebot";

const DISCORD_API_BASE = "https://discord.com/api/v10";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const WS_TICKET_TTL_SECONDS = 60;
const GUILDS_CACHE_TTL_MS = 30_000;

export interface SessionPayload {
  type: "session";
  user: DiscordUser;
  discordAccessToken: string;
}

export interface WsTicketPayload {
  type: "ws_ticket";
  user: DiscordUser;
}

interface DiscordApiUser {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
}

interface DiscordApiGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
}

let cachedFallbackSecret: string | undefined;

function getJwtSecret(): string {
  if (JWT_SECRET && JWT_SECRET.trim().length > 0) {
    return JWT_SECRET;
  }
  if (!cachedFallbackSecret) {
    Logger.warn(
      "JWT_SECRET is not set; using derived development fallback key.",
    );
    cachedFallbackSecret = crypto
      .createHash("sha256")
      .update(DISCORD_TOKEN || "jukebot-fallback-dev-key")
      .digest("hex");
  }
  return cachedFallbackSecret;
}

export default class AuthService {
  private static userGuildsCache = new Map<
    string,
    { expiresAt: number; guilds: DiscordApiGuild[] }
  >();

  static isOAuthConfigured(): boolean {
    const clientId = DISCORD_CLIENT_ID || DISCORD_APP_ID;
    return Boolean(clientId && DISCORD_CLIENT_SECRET);
  }

  static getEffectiveClientId(): string {
    return DISCORD_CLIENT_ID || DISCORD_APP_ID;
  }

  static buildDiscordAuthorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.getEffectiveClientId(),
      redirect_uri: DISCORD_REDIRECT_URI,
      response_type: "code",
      scope: "identify guilds",
      state,
      prompt: "none",
    });
    return `https://discord.com/oauth2/authorize?${params.toString()}`;
  }

  static signSessionToken(
    user: DiscordUser,
    discordAccessToken: string,
  ): string {
    const payload: SessionPayload = {
      type: "session",
      user,
      discordAccessToken,
    };
    return jwt.sign(payload, getJwtSecret(), {
      expiresIn: SESSION_TTL_SECONDS,
    });
  }

  static verifySessionToken(token: string): SessionPayload | null {
    try {
      const decoded = jwt.verify(token, getJwtSecret()) as SessionPayload;
      if (decoded?.type !== "session" || !decoded.user?.id) return null;
      return decoded;
    } catch {
      return null;
    }
  }

  static signWsTicket(user: DiscordUser): string {
    const payload: WsTicketPayload = {
      type: "ws_ticket",
      user,
    };
    return jwt.sign(payload, getJwtSecret(), {
      expiresIn: WS_TICKET_TTL_SECONDS,
    });
  }

  static verifyWsTicket(ticket: string): DiscordUser | null {
    try {
      const decoded = jwt.verify(ticket, getJwtSecret()) as WsTicketPayload;
      if (decoded?.type !== "ws_ticket" || !decoded.user?.id) return null;
      return decoded.user;
    } catch {
      return null;
    }
  }

  static toDiscordUser(raw: DiscordApiUser): DiscordUser {
    return {
      id: raw.id,
      username: raw.username,
      globalName: raw.global_name ?? null,
      avatar: raw.avatar ?? null,
    };
  }

  static async exchangeCodeForToken(code: string): Promise<string> {
    const body = new URLSearchParams({
      client_id: this.getEffectiveClientId(),
      client_secret: DISCORD_CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      redirect_uri: DISCORD_REDIRECT_URI,
    });

    const response = await fetch(`${DISCORD_API_BASE}/oauth2/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Discord token exchange failed (${response.status}): ${text}`);
    }

    const data = (await response.json()) as { access_token?: string };
    if (!data.access_token) {
      throw new Error("Discord token exchange returned no access_token.");
    }
    return data.access_token;
  }

  static async fetchCurrentDiscordUser(
    accessToken: string,
  ): Promise<DiscordUser> {
    const response = await fetch(`${DISCORD_API_BASE}/users/@me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Discord /users/@me failed (${response.status}): ${text}`);
    }

    const raw = (await response.json()) as DiscordApiUser;
    return this.toDiscordUser(raw);
  }

  static async fetchUserGuilds(
    userId: string,
    accessToken: string,
    jukebot: Jukebot,
  ): Promise<GuildSummary[]> {
    const cached = this.userGuildsCache.get(userId);
    let rawGuilds: DiscordApiGuild[];

    if (cached && cached.expiresAt > Date.now()) {
      rawGuilds = cached.guilds;
    } else {
      const response = await fetch(`${DISCORD_API_BASE}/users/@me/guilds`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        if (cached) {
          rawGuilds = cached.guilds;
        } else {
          const text = await response.text();
          throw new Error(
            `Discord /users/@me/guilds failed (${response.status}): ${text}`,
          );
        }
      } else {
        rawGuilds = (await response.json()) as DiscordApiGuild[];
        this.userGuildsCache.set(userId, {
          expiresAt: Date.now() + GUILDS_CACHE_TTL_MS,
          guilds: rawGuilds,
        });
      }
    }

    const adminBit = BigInt(8);
    const botInviteUrl = jukebot.getBotInviteUrl();

    const summaries: GuildSummary[] = rawGuilds.map((g) => {
      let isAdmin = Boolean(g.owner);
      try {
        const perms = BigInt(g.permissions || "0");
        if ((perms & adminBit) === adminBit) {
          isAdmin = true;
        }
      } catch {
        // Ignore malformed permission bitfield
      }

      const botPresent = jukebot.isInGuild(g.id);
      const jukebox = botPresent ? jukebot.getJukebox(g.id) : undefined;
      const activeListenersCount = botPresent
        ? jukebot.getActiveListenersCount(g.id)
        : 0;
      const currentTrackName = jukebox?.currentItem?.music?.name ?? null;

      return {
        id: g.id,
        name: g.name,
        icon: g.icon,
        botPresent,
        isOwner: Boolean(g.owner),
        isAdmin,
        activeListenersCount,
        currentTrackName,
        inviteUrl: !botPresent && isAdmin && botInviteUrl
          ? `${botInviteUrl}&guild_id=${encodeURIComponent(g.id)}`
          : null,
      };
    });

    summaries.sort((a, b) => {
      if (a.botPresent !== b.botPresent) return a.botPresent ? -1 : 1;
      if (a.activeListenersCount !== b.activeListenersCount) {
        return b.activeListenersCount - a.activeListenersCount;
      }
      return a.name.localeCompare(b.name);
    });

    return summaries;
  }
}
