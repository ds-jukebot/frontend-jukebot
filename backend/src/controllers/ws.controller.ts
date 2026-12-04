import { WebSocket } from "@fastify/websocket";
import { FastifyRequest } from "fastify";
import { ChannelType } from "discord.js";
import { Jukebot } from "@/bot/jukebot";
import { COOKIE_NAME } from "@/config/constants";
import AuthService from "@/services/auth.service";
import LibraryService from "@/services/library.service";
import PermissionsService from "@/services/permissions.service";
import WSService from "@/services/ws.service";
import WS from "@/utils/ws";
import { DiscordUser, WSServerMessage } from "@jukebot/types";

function rejectSocket(
  socket: WebSocket,
  code: "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND",
  message: string,
) {
  const msg: WSServerMessage = {
    type: "error",
    payload: { code, message },
  };
  socket.send(JSON.stringify(msg), () => socket.close());
}

export async function wsInit(
  socket: WebSocket,
  req: FastifyRequest<{
    Params: { guild_id: string };
    Querystring: { ticket?: string };
  }>,
  jukebot: Jukebot,
) {
  const guildId = req.params.guild_id;

  let user: DiscordUser | null = null;
  if (req.query?.ticket) {
    user = AuthService.verifyWsTicket(req.query.ticket);
  }
  const cookieToken = req.cookies?.[COOKIE_NAME];
  if (!user && cookieToken) {
    user = AuthService.verifySessionToken(cookieToken)?.user ?? null;
  }

  if (!user) {
    return rejectSocket(
      socket,
      "UNAUTHORIZED",
      "Authentification Discord requise pour rejoindre le Jam.",
    );
  }

  if (!guildId || !jukebot.isInGuild(guildId)) {
    return rejectSocket(
      socket,
      "NOT_FOUND",
      "Impossible de se connecter au serveur Discord demandé.",
    );
  }

  const access = await PermissionsService.getUserGuildAccess(
    jukebot,
    guildId,
    user,
  );
  if (!PermissionsService.hasPermission(access, "JOIN_JAM")) {
    return rejectSocket(
      socket,
      "FORBIDDEN",
      "Vous n'avez pas la permission JOIN_JAM sur ce serveur.",
    );
  }

  const jukebox = await jukebot.createJukebox(guildId);
  if (!jukebox) {
    return rejectSocket(
      socket,
      "NOT_FOUND",
      "Impossible d'initialiser la session Jam pour ce serveur.",
    );
  }

  WS.addClient(guildId, socket, user);

  const wsHandler = new WSService(socket, jukebot, guildId, user);
  socket.on("message", (rawMessage) => wsHandler.handle(rawMessage.toString()));

  const heartbeatInterval = setInterval(() => {
    if (socket.readyState === 1) {
      try {
        socket.ping();
      } catch {
        // Ignore ping errors on closing socket
      }
    }
  }, 25_000);

  socket.on("close", () => {
    clearInterval(heartbeatInterval);
    WS.removeClient(guildId, socket);
    WS.broadcastListeners(guildId, jukebot);
  });

  // Send hydrated initial_state and notify peers of new listener
  try {
    const [channels, library, playlists, permissionsConfig] = await Promise.all([
      jukebot.getChannels(guildId, ChannelType.GuildVoice),
      LibraryService.getMusics(guildId),
      LibraryService.getPlaylists(guildId),
      PermissionsService.getPermissionsConfig(guildId),
    ]);

    WS.sendToSocket(socket, {
      type: "initial_state",
      payload: {
        playback: jukebox.getPlaybackState(),
        queue: jukebox.getPublicQueue(),
        history: jukebox.history,
        listeners: WS.buildListeners(guildId, jukebot),
        blindTest: jukebox.getBlindTestState(),
        channels: channels ?? [],
        library,
        playlists,
        access,
        permissionsConfig,
      },
    });
    WS.broadcastListeners(guildId, jukebot);
  } catch (err) {
    console.error("Failed to send initial_state:", err);
  }
}
