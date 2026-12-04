import { FastifyInstance, FastifyRequest } from "fastify";
import {
  addToQueue,
  createPlaylist,
  deletePlaylist,
  enqueuePlaylist,
  getChannels,
  getGuildAccess,
  getGuildStats,
  getMusics,
  getPauseState,
  getPlaylists,
  getQueue,
  getSelectedChannel,
  updateGuildPermissions,
  updatePlaylist,
} from "@/controllers/guilds.controller";
import { requireGuildPermission } from "@/middleware/auth";
import {
  PermissionFlag,
  PlaylistCreateInput,
  PlaylistUpdateInput,
} from "@jukebot/types";

export default async function guildsRoutes(app: FastifyInstance) {
  app.get(
    "/get_channels/:guild_id",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      getChannels(req, reply, app.jukebot),
  );
  app.get(
    "/get_selected_channel/:guild_id",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      getSelectedChannel(req, reply, app.jukebot),
  );
  app.get(
    "/get_musics/:guild_id",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      getMusics(req, reply, app.jukebot),
  );
  app.put(
    "/add_to_queue/:guild_id/:music_hash",
    { preHandler: requireGuildPermission("ADD_TO_QUEUE") },
    (
      req: FastifyRequest<{ Params: { guild_id: string; music_hash: string } }>,
      reply,
    ) => addToQueue(req, reply, app.jukebot),
  );
  app.get(
    "/get_queue/:guild_id",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      getQueue(req, reply, app.jukebot),
  );
  app.get(
    "/get_pause_state/:guild_id",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      getPauseState(req, reply, app.jukebot),
  );

  // Access & RBAC permissions
  app.get(
    "/:guild_id/access",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      getGuildAccess(req, reply, app.jukebot),
  );
  app.put(
    "/:guild_id/permissions",
    { preHandler: requireGuildPermission("MANAGE_PERMISSIONS") },
    (
      req: FastifyRequest<{
        Params: { guild_id: string };
        Body: {
          openJamMode?: boolean;
          rolePermissions?: Record<string, PermissionFlag[]>;
        };
      }>,
      reply,
    ) => updateGuildPermissions(req, reply),
  );

  // Stats / DJ Wrapped
  app.get(
    "/:guild_id/stats",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      getGuildStats(req, reply),
  );

  // Playlists
  app.get(
    "/:guild_id/playlists",
    { preHandler: requireGuildPermission("JOIN_JAM") },
    (req: FastifyRequest<{ Params: { guild_id: string } }>, reply) =>
      getPlaylists(req, reply),
  );
  app.post(
    "/:guild_id/playlists",
    { preHandler: requireGuildPermission("UPLOAD_MUSIC") },
    (
      req: FastifyRequest<{
        Params: { guild_id: string };
        Body: PlaylistCreateInput;
      }>,
      reply,
    ) => createPlaylist(req, reply),
  );
  app.patch(
    "/:guild_id/playlists/:playlist_id",
    { preHandler: requireGuildPermission("MANAGE_LIBRARY") },
    (
      req: FastifyRequest<{
        Params: { guild_id: string; playlist_id: string };
        Body: PlaylistUpdateInput;
      }>,
      reply,
    ) => updatePlaylist(req, reply),
  );
  app.delete(
    "/:guild_id/playlists/:playlist_id",
    { preHandler: requireGuildPermission("MANAGE_LIBRARY") },
    (
      req: FastifyRequest<{ Params: { guild_id: string; playlist_id: string } }>,
      reply,
    ) => deletePlaylist(req, reply),
  );
  app.post(
    "/:guild_id/playlists/:playlist_id/enqueue",
    { preHandler: requireGuildPermission("ADD_TO_QUEUE") },
    (
      req: FastifyRequest<{ Params: { guild_id: string; playlist_id: string } }>,
      reply,
    ) => enqueuePlaylist(req, reply, app.jukebot),
  );
}
