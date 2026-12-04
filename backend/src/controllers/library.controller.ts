import fs from "fs";
import path from "path";
import { FastifyReply, FastifyRequest } from "fastify";
import { Jukebot } from "@/bot/jukebot";
import { DATA_PATH } from "@/config/constants";
import LibraryService from "@/services/library.service";
import Errors from "@/utils/errors";
import Logger from "@/utils/logger";
import WS from "@/utils/ws";
import { MusicUpdateInput } from "@jukebot/types";

function parseTagsHeader(rawHeader: string | undefined): string[] {
  if (!rawHeader) return [];
  const decoded = decodeURIComponent(rawHeader).trim();
  if (!decoded) return [];
  if (decoded.startsWith("[")) {
    try {
      const parsed = JSON.parse(decoded);
      if (Array.isArray(parsed)) {
        return parsed.map((t) => String(t).trim()).filter(Boolean);
      }
    } catch {
      // Fallback to CSV parsing
    }
  }
  return decoded
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export const uploadFile = async (
  req: FastifyRequest<{ Params: { guild_id: string } }>,
  reply: FastifyReply,
) => {
  const guildId = req.params.guild_id;
  const rawData = req.body;
  const fileName = req.headers["x-file-name"] as string;
  const authorHeader = req.headers["x-author"] as string | undefined;
  const tagsHeader = req.headers["x-tags"] as string | undefined;
  const isSfxHeader = req.headers["x-is-sfx"] as string | undefined;

  Logger.info(`Upload file called by ${guildId}`);

  if (!guildId || !rawData || !fileName) {
    return reply.status(400).send(
      Errors.createError("Certaines informations sont manquantes.", {
        guildId,
        dataSpecified: rawData !== undefined,
        fileName,
      }),
    );
  }

  if (!Buffer.isBuffer(rawData)) {
    return reply
      .status(400)
      .send(Errors.createError("Les données reçues ne sont pas valides."));
  }

  if (await LibraryService.exists(guildId, rawData, true)) {
    return reply
      .status(400)
      .send(
        Errors.createError("Ce fichier audio existe déjà pour ce serveur."),
      );
  }

  try {
    const author = authorHeader ? decodeURIComponent(authorHeader) : "Inconnu";
    const tags = parseTagsHeader(tagsHeader);
    const isSfx =
      isSfxHeader !== undefined ? isSfxHeader === "true" : undefined;

    const newMusic = await LibraryService.uploadFile(
      rawData,
      guildId,
      fileName,
      author,
      req.user ?? null,
      { tags, isSfx },
    );

    WS.broadcastMusicAdded(guildId, newMusic);
    return newMusic;
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible d'importer le fichier audio.", err));
  }
};

export const uploadFromUrl = async (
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
  reply: FastifyReply,
) => {
  const guildId = req.params.guild_id;
  const { url, name, author, tags, isSfx } = req.body ?? {};

  if (!guildId || !url) {
    return reply
      .status(400)
      .send(Errors.createError("URL ou identifiant serveur manquant."));
  }

  try {
    const newMusic = await LibraryService.uploadFromUrl(
      url,
      guildId,
      req.user ?? null,
      { name, author, tags, isSfx },
    );

    WS.broadcastMusicAdded(guildId, newMusic);
    return newMusic;
  } catch (err) {
    return reply
      .status(400)
      .send(
        Errors.createError(
          err instanceof Error
            ? err.message
            : "Impossible d'importer l'audio depuis cette URL.",
          err,
        ),
      );
  }
};

export const updateMusic = async (
  req: FastifyRequest<{
    Params: { guild_id: string; music_hash: string };
    Body: MusicUpdateInput;
  }>,
  reply: FastifyReply,
  jukebot: Jukebot,
) => {
  const { guild_id: guildId, music_hash: musicHash } = req.params;
  if (!guildId || !musicHash) {
    return reply
      .status(400)
      .send(Errors.createError("Paramètres manquants."));
  }

  try {
    const updated = await LibraryService.updateMusic(
      guildId,
      musicHash,
      req.body ?? {},
    );
    if (!updated) {
      return reply
        .status(404)
        .send(Errors.createError("Musique introuvable."));
    }

    const jukebox = jukebot.getJukebox(guildId);
    jukebox?.updateTrackMetadata(updated);
    WS.broadcastMusicUpdated(guildId, updated);
    return updated;
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de modifier la musique.", err));
  }
};

export const toggleFlame = async (
  req: FastifyRequest<{ Params: { guild_id: string; music_hash: string } }>,
  reply: FastifyReply,
) => {
  const { guild_id: guildId, music_hash: musicHash } = req.params;
  if (!req.user) {
    return reply.status(401).send(Errors.createError("Non authentifié."));
  }

  try {
    const result = await LibraryService.toggleFlame(
      guildId,
      musicHash,
      req.user.id,
    );
    if (!result) {
      return reply
        .status(404)
        .send(Errors.createError("Musique introuvable."));
    }

    WS.broadcastFlames(guildId, musicHash, result.flamesCount, req.user.id);
    return result;
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de mettre à jour la flamme.", err));
  }
};

export const previewMusic = async (
  req: FastifyRequest<{ Params: { guild_id: string; music_hash: string } }>,
  reply: FastifyReply,
) => {
  const { guild_id: guildId, music_hash: musicHash } = req.params;
  const track = await LibraryService.getMusic(guildId, musicHash);
  if (!track) {
    return reply.status(404).send(Errors.createError("Musique introuvable."));
  }

  const filePath = path.join(DATA_PATH, `${musicHash}.opus`);
  if (!fs.existsSync(filePath)) {
    return reply
      .status(404)
      .send(Errors.createError("Fichier audio introuvable sur le disque."));
  }

  const stat = await fs.promises.stat(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  reply.header("Accept-Ranges", "bytes");
  reply.header("Content-Type", "audio/ogg; codecs=opus");

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = Number.parseInt(parts[0], 10);
    const end = parts[1] ? Number.parseInt(parts[1], 10) : fileSize - 1;

    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      start >= fileSize ||
      end >= fileSize ||
      start > end
    ) {
      return reply
        .status(416)
        .header("Content-Range", `bytes */${fileSize}`)
        .send();
    }

    const chunkSize = end - start + 1;
    reply
      .code(206)
      .header("Content-Range", `bytes ${start}-${end}/${fileSize}`)
      .header("Content-Length", chunkSize);

    return reply.send(fs.createReadStream(filePath, { start, end }));
  }

  reply.header("Content-Length", fileSize);
  return reply.send(fs.createReadStream(filePath));
};

export const deleteMusic = async (
  req: FastifyRequest<{ Params: { guild_id: string; music_hash: string } }>,
  reply: FastifyReply,
) => {
  const guildId = req.params.guild_id;
  const musicHash = req.params.music_hash;

  Logger.info(`Delete music called by ${guildId}`);

  if (!guildId || !musicHash) {
    return reply
      .status(400)
      .send(Errors.createError("Certaines informations sont manquantes."));
  }

  try {
    const deleted = await LibraryService.deleteMusic(guildId, musicHash);
    if (!deleted) {
      return reply
        .status(404)
        .send(Errors.createError("Musique introuvable."));
    }

    WS.broadcastMusicRemoved(guildId, musicHash, deleted);
    return { ok: true };
  } catch (err) {
    return reply
      .status(500)
      .send(Errors.createError("Impossible de supprimer la musique.", err));
  }
};
