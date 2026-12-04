import { FastifyReply, FastifyRequest } from "fastify";
import { COOKIE_NAME } from "@/config/constants";
import AuthService from "@/services/auth.service";
import PermissionsService from "@/services/permissions.service";
import Errors from "@/utils/errors";
import { PermissionFlag } from "@jukebot/types";

export function extractSessionFromRequest(req: FastifyRequest) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  return AuthService.verifySessionToken(token);
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const session = extractSessionFromRequest(req);
  if (!session) {
    return reply
      .status(401)
      .send(Errors.createError("Authentification Discord requise."));
  }

  req.user = session.user;
  req.discordAccessToken = session.discordAccessToken;
}

export function requireGuildPermission(flag: PermissionFlag) {
  return async (
    req: FastifyRequest<{ Params: { guild_id: string } }>,
    reply: FastifyReply,
  ) => {
    const session = extractSessionFromRequest(req);
    if (!session) {
      return reply
        .status(401)
        .send(Errors.createError("Authentification Discord requise."));
    }

    req.user = session.user;
    req.discordAccessToken = session.discordAccessToken;

    const guildId = req.params.guild_id;
    if (!guildId) {
      return reply
        .status(400)
        .send(Errors.createError("Identifiant de serveur Discord manquant."));
    }

    if (!req.server.jukebot.isInGuild(guildId)) {
      return reply
        .status(404)
        .send(Errors.createError("Le bot n'est pas présent sur ce serveur."));
    }

    const access = await PermissionsService.getUserGuildAccess(
      req.server.jukebot,
      guildId,
      session.user,
    );

    if (!PermissionsService.hasPermission(access, flag)) {
      return reply.status(403).send(
        Errors.createError(
          `Permission requise manquante : ${flag}`,
        ),
      );
    }
  };
}
