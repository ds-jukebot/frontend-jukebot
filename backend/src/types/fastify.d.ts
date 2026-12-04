import { Jukebot } from "@/bot/jukebot";
import { DiscordUser } from "@jukebot/types";

declare module "fastify" {
  interface FastifyInstance {
    jukebot: Jukebot;
  }

  interface FastifyRequest {
    user?: DiscordUser;
    discordAccessToken?: string;
  }
}
