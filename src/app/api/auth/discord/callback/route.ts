import { NextRequest, NextResponse } from "next/server";
import type { DiscordUser, Guild } from "@ds-jukebot/ui";
import {
  encodeSession,
  fetchBotGuildIds,
  getPublicOrigin,
  mapDiscordGuilds,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  setCachedGuilds,
  type DiscordApiGuild,
} from "@/lib/session";

interface DiscordTokenResponse {
  access_token: string;
  token_type: string;
}

interface DiscordApiUser {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
}

export async function GET(req: NextRequest) {
  const origin = getPublicOrigin(req);
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const savedState = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(
      new URL("/login?error=invalid_state", origin),
    );
  }

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL("/login?error=missing_discord_config", origin),
    );
  }

  const redirectUri =
    process.env.DISCORD_REDIRECT_URI || `${origin}/api/auth/discord/callback`;

  try {
    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      console.error("Discord token exchange failed:", await tokenRes.text());
      return NextResponse.redirect(
        new URL("/login?error=token_exchange_failed", origin),
      );
    }

    const tokenData = (await tokenRes.json()) as DiscordTokenResponse;
    const authHeader = `${tokenData.token_type} ${tokenData.access_token}`;

    const [userRes, guildsRes, botGuildIds] = await Promise.all([
      fetch("https://discord.com/api/users/@me", {
        headers: { Authorization: authHeader },
      }),
      fetch("https://discord.com/api/users/@me/guilds", {
        headers: { Authorization: authHeader },
      }),
      fetchBotGuildIds(),
    ]);

    if (!userRes.ok || !guildsRes.ok) {
      console.error("Discord user/guilds fetch failed");
      return NextResponse.redirect(
        new URL("/login?error=discord_fetch_failed", origin),
      );
    }

    const discordUser = (await userRes.json()) as DiscordApiUser;
    const discordGuilds = (await guildsRes.json()) as DiscordApiGuild[];

    const user: DiscordUser = {
      username: discordUser.global_name || discordUser.username,
      avatarUrl: discordUser.avatar
        ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
        : undefined,
    };

    const guilds = mapDiscordGuilds(discordGuilds, botGuildIds);
    setCachedGuilds(tokenData.access_token, guilds);

    const sessionToken = encodeSession({
      user,
      accessToken: tokenData.access_token,
      tokenType: tokenData.token_type,
    });

    const res = NextResponse.redirect(new URL("/server", origin));
    res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error("Discord OAuth callback error:", err);
    return NextResponse.redirect(
      new URL("/login?error=oauth_unexpected_error", origin),
    );
  }
}
