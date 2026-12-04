import { FastifyReply, FastifyRequest } from "fastify";
import { Jukebot } from "@/bot/jukebot";
import GuildsService from "@/services/guilds.service";
import LibraryService from "@/services/library.service";
import PermissionsService from "@/services/permissions.service";
import Errors from "@/utils/errors";
import Logger from "@/utils/logger";
import WS from "@/utils/ws";
import {
  PermissionFlag,
  PlaylistCreateInput,
  PlaylistUpdateInput,
} from "@jukebot/types";

export const getChannels = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const guildId = req.params.guild_id;
  Logger.info(`Get voice channels called by ${guildId}`);

  try {
    return (await GuildsService.getChannels(jukebot, guildId)) ?? [];
  } catch (err) {
    return reply
      .status(500)
      .send(
        Errors.createError("Impossible de récupérer la liste des salons.", err),
      );
  }
};

export const getSelectedChannel = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const guildId = req.params.guild_id;

  try {
    const channelId = await GuildsService.getSelectedChannel(jukebot, guildId);
    return {
      ok: channelId !== null,
      channel_id: channelId,
    };
  } catch (err) {
    return reply
      .status(500)
      .send(
        Errors.createError("Impossible de récupérer le salon vocal actif.", err),
      );
  }
};

export const getMusics = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const guildId = req.params.guild_id;

  try {
    return await GuildsService.getMusics(jukebot, guildId);
  } catch (err) {
    return reply
      .status(500)
      .send(
        Errors.createError(
          "Impossible de récupérer la liste des musiques.",
          err,
        ),
      );
  }
};

export const addToQueue = async (
  req: FastifyRequest<{ Params: { guild_id: string; music_hash: string } }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const { guild_id: guildId, music_hash: musicHash } = req.params;

  try {
    const item = await GuildsService.addToQueue(
      jukebot,
      guildId,
      musicHash,
      req.user ?? null,
    );
    return { ok: true, item };
  } catch (err) {
    return reply
      .status(500)
      .send(
        Errors.createError("Impossible d'ajouter le titre à la file.", err),
      );
  }
};

export const getQueue = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const guildId = req.params.guild_id;

  try {
    const currentItem = await GuildsService.getCurrentItem(jukebot, guildId);
    return {
      ok: true,
      currentItem,
      current_music: currentItem?.music ?? null,
      queue: await GuildsService.getQueue(jukebot, guildId),
      history: await GuildsService.getHistory(jukebot, guildId),
    };
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de récupérer la file.", err));
  }
};

export const getPauseState = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const guildId = req.params.guild_id;
  try {
    return await GuildsService.getPauseState(jukebot, guildId);
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de récupérer l'état de lecture.", err));
  }
};

export const getGuildAccess = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const guildId = req.params.guild_id;
  if (!req.user) {
    return reply.status(401).send(Errors.createError("Non authentifié."));
  }

  try {
    const [access, config, roles] = await Promise.all([
      PermissionsService.getUserGuildAccess(jukebot, guildId, req.user),
      PermissionsService.getPermissionsConfig(guildId),
      jukebot.getGuildRoles(guildId),
    ]);

    return { access, config, roles };
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de récupérer les permissions.", err));
  }
};

export const updateGuildPermissions = async (
  req: FastifyRequest<{
    Params: { guild_id: string };
    Body: {
      openJamMode?: boolean;
      rolePermissions?: Record<string, PermissionFlag[]>;
    };
  }>,
  reply: FastifyReply,
) => {
  const guildId = req.params.guild_id;

  try {
    const config = await PermissionsService.savePermissionsConfig(
      guildId,
      req.body ?? {},
    );
    req.server.jukebot.invalidateMemberAccessCache(guildId);
    WS.broadcastPermissions(guildId, config);
    return { ok: true, config };
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible d'enregistrer les permissions.", err));
  }
};

export const getGuildStats = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
) => {
  const guildId = req.params.guild_id;
  try {
    return await LibraryService.getGuildStats(guildId);
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de charger les statistiques.", err));
  }
};

export const getPlaylists = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
) => {
  try {
    return await LibraryService.getPlaylists(req.params.guild_id);
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de récupérer les playlists.", err));
  }
};

export const createPlaylist = async (
  req: FastifyRequest<{
    Params: { guild_id: string };
    Body: PlaylistCreateInput;
  }>,
  reply: FastifyReply,
) => {
  const guildId = req.params.guild_id;
  try {
    const playlist = await LibraryService.createPlaylist(
      guildId,
      req.body ?? { name: "Nouvelle playlist" },
      req.user ?? null,
    );
    const all = await LibraryService.getPlaylists(guildId);
    WS.broadcastPlaylists(guildId, all);
    return playlist;
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de créer la playlist.", err));
  }
};

export const updatePlaylist = async (
  req: FastifyRequest<{
    Params: { guild_id: string; playlist_id: string };
    Body: PlaylistUpdateInput;
  }>,
  reply: FastifyReply,
) => {
  const { guild_id: guildId, playlist_id: playlistId } = req.params;
  try {
    const updated = await LibraryService.updatePlaylist(
      guildId,
      playlistId,
      req.body ?? {},
    );
    if (!updated) {
      return reply.status(404).send(Errors.createError("Playlist introuvable."));
    }
    const all = await LibraryService.getPlaylists(guildId);
    WS.broadcastPlaylists(guildId, all);
    return updated;
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de modifier la playlist.", err));
  }
};

export const deletePlaylist = async (
  req: FastifyRequest<{ Params: { guild_id: string; playlist_id: string } }>,
  reply: FastifyReply,
) => {
  const { guild_id: guildId, playlist_id: playlistId } = req.params;
  try {
    const deleted = await LibraryService.deletePlaylist(guildId, playlistId);
    if (!deleted) {
      return reply.status(404).send(Errors.createError("Playlist introuvable."));
    }
    const all = await LibraryService.getPlaylists(guildId);
    WS.broadcastPlaylists(guildId, all);
    return { ok: true };
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de supprimer la playlist.", err));
  }
};

export const enqueuePlaylist = async (
  req: FastifyRequest<{ Params: { guild_id: string; playlist_id: string } }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const { guild_id: guildId, playlist_id: playlistId } = req.params;
  try {
    const playlist = await LibraryService.getPlaylist(guildId, playlistId);
    if (!playlist) {
      return reply.status(404).send(Errors.createError("Playlist introuvable."));
    }

    let added = 0;
    for (const hash of playlist.trackHashes) {
      const music = await LibraryService.getMusic(guildId, hash);
      if (music) {
        await GuildsService.addToQueue(
          jukebot,
          guildId,
          hash,
          req.user ?? null,
          false,
        );
        added += 1;
      }
    }

    return { ok: true, added };
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible d'ajouter la playlist à la file.", err));
  }
};
