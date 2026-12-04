import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getPublicOrigin, OAUTH_STATE_COOKIE_NAME } from "@/lib/session";

export async function GET(req: NextRequest) {
  const origin = getPublicOrigin(req);
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(
      new URL("/login?error=missing_discord_client_id", origin),
    );
  }

  const redirectUri =
    process.env.DISCORD_REDIRECT_URI || `${origin}/api/auth/discord/callback`;

  const state = crypto.randomBytes(16).toString("hex");

  const authorizeUrl = new URL("https://discord.com/oauth2/authorize");
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("scope", "identify guilds");
  authorizeUrl.searchParams.set("state", state);

  const res = NextResponse.redirect(authorizeUrl);
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 60 * 10, // 10 minutes
  });

  return res;
}
