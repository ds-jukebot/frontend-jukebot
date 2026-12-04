import { FastifyInstance, FastifyRequest } from "fastify";
import {
  getMe,
  getUserGuilds,
  getWsTicket,
  handleDiscordCallback,
  logout,
  startDiscordAuth,
} from "@/controllers/auth.controller";
import { requireAuth } from "@/middleware/auth";

export default async function authRoutes(app: FastifyInstance) {
  app.get("/discord", startDiscordAuth);
  app.get("/login", startDiscordAuth);
  app.get(
    "/callback",
    (
      req: FastifyRequest<{
        Querystring: { code?: string; state?: string; error?: string };
      }>,
      reply,
    ) => handleDiscordCallback(req, reply),
  );
  app.get("/me", getMe);
  app.post("/logout", logout);
  app.get("/ws-ticket", { preHandler: requireAuth }, getWsTicket);
  app.get("/guilds", { preHandler: requireAuth }, getUserGuilds);
}
