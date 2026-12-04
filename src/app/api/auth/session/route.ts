import { NextRequest, NextResponse } from "next/server";
import {
  decodeSession,
  fetchBotGuildIds,
  getCachedGuilds,
  mapDiscordGuilds,
  SESSION_COOKIE_NAME,
  setCachedGuilds,
} from "@/lib/session";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = decodeSession(token);

  if (!session) {
    return NextResponse.json(
      { user: null, guilds: [], botClientId: null },
      { status: 401 },
    );
  }

  let guilds = getCachedGuilds(session.accessToken);
  if (!guilds) {
    try {
      const [guildsRes, botGuildIds] = await Promise.all([
        fetch("https://discord.com/api/users/@me/guilds", {
          headers: {
            Authorization: `${session.tokenType} ${session.accessToken}`,
          },
        }),
        fetchBotGuildIds(),
      ]);
      if (guildsRes.ok) {
        const raw = await guildsRes.json();
        guilds = mapDiscordGuilds(raw, botGuildIds);
        setCachedGuilds(session.accessToken, guilds);
      } else {
        guilds = [];
      }
    } catch {
      guilds = [];
    }
  }

  return NextResponse.json({
    user: session.user,
    guilds,
    botClientId: process.env.DISCORD_CLIENT_ID ?? null,
  });
}
