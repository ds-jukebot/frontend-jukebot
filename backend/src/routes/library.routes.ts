import { FastifyInstance, FastifyRequest } from "fastify";
import {
  deleteMusic,
  previewMusic,
  toggleFlame,
  updateMusic,
  uploadFile,
  uploadFromUrl,
} from "@/controllers/library.controller";
import { requireGuildPermission } from "@/middleware/auth";
import { MusicUpdateInput } from "@jukebot/types";

export default async function libraryRoutes(app: FastifyInstance) {
  app.post(
    "/file/:guild_id",
    { preHandler: requireGuildPermission("UPLOAD_MUSIC") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      uploadFile(req, reply),
  );

  app.post(
    "/url/:guild_id",
    { preHandler: requireGuildPermission("UPLOAD_MUSIC") },
    (
      req: FastifyRequest<{
        Params: { guild_id: string };
        Body: {
          url?: string;
          name?: string;
          author?: string;
          tags?: string[];
          isSfx?: boolean;
        };
      }>,
      reply,
    ) => uploadFromUrl(req, reply),
  );

  app.patch(
    "/:guild_id/:music_hash",
    { preHandler: requireGuildPermission("MANAGE_LIBRARY") },
    (
      req: FastifyRequest<{
        Params: { guild_id: string; music_hash: string };
        Body: MusicUpdateInput;
      }>,
      reply,
    ) => updateMusic(req, reply, app.jukebot),
  );

  app.post(
    "/:guild_id/:music_hash/flame",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (
      req: FastifyRequest<{ Params: { guild_id: string; music_hash: string } }>,
      reply,
    ) => toggleFlame(req, reply),
  );

  app.get(
    "/:guild_id/:music_hash/preview",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (
      req: FastifyRequest<{ Params: { guild_id: string; music_hash: string } }>,
      reply,
    ) => previewMusic(req, reply),
  );

  app.delete(
    "/delete_music/:guild_id/:music_hash",
    { preHandler: requireGuildPermission("MANAGE_LIBRARY") },
    (
      req: FastifyRequest<{ Params: { guild_id: string; music_hash: string } }>,
      reply,
    ) => deleteMusic(req, reply),
  );
}
