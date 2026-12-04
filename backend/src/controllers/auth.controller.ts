import crypto from "crypto";
import { FastifyReply, FastifyRequest } from "fastify";
import { COOKIE_NAME, FRONTEND_URL } from "@/config/constants";
import AuthService from "@/services/auth.service";
import { extractSessionFromRequest } from "@/middleware/auth";
import Errors from "@/utils/errors";
import Logger from "@/utils/logger";

const OAUTH_STATE_COOKIE = "jukebot_oauth_state";

export const startDiscordAuth = async (
  _req: FastifyRequest,
  reply: FastifyReply,
) => {
  if (!AuthService.isOAuthConfigured()) {
    return reply.redirect(`${FRONTEND_URL}/?auth_error=missing_oauth_config`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  reply.setCookie(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 300,
  });

  return reply.redirect(AuthService.buildDiscordAuthorizeUrl(state));
};

export const handleDiscordCallback = async (
  req: FastifyRequest<{
    Querystring: { code?: string; state?: string; error?: string };
  }>,
  reply: FastifyReply,
) => {
  const { code, state, error } = req.query;

  if (error) {
    return reply.redirect(
      `${FRONTEND_URL}/?auth_error=${encodeURIComponent(error)}`,
    );
  }

  const expectedState = req.cookies?.[OAUTH_STATE_COOKIE];
  reply.clearCookie(OAUTH_STATE_COOKIE, { path: "/" });

  if (!code || !state || !expectedState || state !== expectedState) {
    return reply.redirect(`${FRONTEND_URL}/?auth_error=invalid_oauth_state`);
  }

  try {
    const accessToken = await AuthService.exchangeCodeForToken(code);
    const user = await AuthService.fetchCurrentDiscordUser(accessToken);
    const sessionToken = AuthService.signSessionToken(user, accessToken);

    reply.setCookie(COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: FRONTEND_URL.startsWith("https://"),
    });

    return reply.redirect(`${FRONTEND_URL}/`);
  } catch (err) {
    Logger.error(
      `OAuth callback error: ${err instanceof Error ? err.message : String(err)}`,
    );
    return reply.redirect(`${FRONTEND_URL}/?auth_error=oauth_failed`);
  }
};

export const getMe = async (req: FastifyRequest, reply: FastifyReply) => {
  const session = extractSessionFromRequest(req);
  if (!session) {
    return reply.status(401).send({ authenticated: false });
  }
  return { authenticated: true, user: session.user };
};

export const logout = async (_req: FastifyRequest, reply: FastifyReply) => {
  reply.clearCookie(COOKIE_NAME, { path: "/" });
  return { ok: true };
};

export const getWsTicket = async (req: FastifyRequest, reply: FastifyReply) => {
  if (!req.user) {
    return reply
      .status(401)
      .send(Errors.createError("Authentification Discord requise."));
  }
  return { ticket: AuthService.signWsTicket(req.user) };
};

export const getUserGuilds = async (
  req: FastifyRequest,
  reply: FastifyReply,
) => {
  if (!req.user || !req.discordAccessToken) {
    return reply
      .status(401)
      .send(Errors.createError("Authentification Discord requise."));
  }

  try {
    return await AuthService.fetchUserGuilds(
      req.user.id,
      req.discordAccessToken,
      req.server.jukebot,
    );
  } catch (err) {
    return reply
      .status(502)
      .send(
        Errors.createError(
          "Impossible de récupérer vos serveurs Discord.",
          err,
        ),
      );
  }
};
