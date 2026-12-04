import crypto from "crypto";
import { WebSocket } from "@fastify/websocket";
import { Jukebot } from "@/bot/jukebot";
import LibraryService from "@/services/library.service";
import PermissionsService from "@/services/permissions.service";
import WS from "@/utils/ws";
import {
  AUDIO_FX_PRESETS,
  DiscordUser,
  PermissionFlag,
  REACTION_EMOJIS,
  REPEAT_MODES,
  WSClientMessage,
  WSServerMessage,
} from "@jukebot/types";

export default class WSService {
  socket: WebSocket;
  jukebot: Jukebot;
  guildId: string;
  user: DiscordUser;
  private static voiceChannelVersions = new Map<string, number>();

  constructor(
    socket: WebSocket,
    jukebot: Jukebot,
    guildId: string,
    user: DiscordUser,
  ) {
    this.socket = socket;
    this.jukebot = jukebot;
    this.guildId = guildId;
    this.user = user;
  }

  private sendError(
    code: "BAD_REQUEST" | "FORBIDDEN" | "NOT_FOUND" | "INTERNAL",
    message: string,
    details?: unknown,
  ) {
    const msg: WSServerMessage = {
      type: "error",
      payload: {
        code,
        message,
        details: details instanceof Error ? details.message : details,
      },
    };
    WS.sendToSocket(this.socket, msg);
  }

  private async ensurePermission(flag: PermissionFlag): Promise<boolean> {
    const access = await PermissionsService.getUserGuildAccess(
      this.jukebot,
      this.guildId,
      this.user,
    );
    if (!PermissionsService.hasPermission(access, flag)) {
      this.sendError(
        "FORBIDDEN",
        `Permission requise : ${flag}`,
      );
      return false;
    }
    return true;
  }

  async handle(rawMessage: string) {
    try {
      const data = JSON.parse(rawMessage.toString()) as WSClientMessage;

      if (!data?.type) {
        return this.sendError(
          "BAD_REQUEST",
          "Impossible de déterminer le type de la requête WS",
        );
      }

      switch (data.type) {
        case "ping":
          return WS.sendToSocket(this.socket, {
            type: "pong",
            payload: { ts: data.payload?.ts ?? Date.now() },
          });

        case "update_vc":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return await this.updateVC(data.payload.channelId ?? undefined);

        case "pause_state_updated":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return await this.updatePauseState(Boolean(data.payload?.pause));

        case "seek_audio":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return await (await this.getJukebox()).seek(
            Number(data.payload?.positionMs ?? 0),
          );

        case "set_volume":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return (await this.getJukebox()).setVolume(
            Number(data.payload?.volume ?? 100),
          );

        case "set_repeat_mode":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          if (!REPEAT_MODES.includes(data.payload?.repeatMode)) {
            return this.sendError("BAD_REQUEST", "Mode de répétition invalide");
          }
          return (await this.getJukebox()).setRepeatMode(
            data.payload.repeatMode,
          );

        case "set_audio_fx":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          if (!AUDIO_FX_PRESETS.includes(data.payload?.preset)) {
            return this.sendError("BAD_REQUEST", "Filtre audio invalide");
          }
          return await (await this.getJukebox()).setAudioFx(data.payload.preset);

        case "set_mystery_mode":
          if (!(await this.ensurePermission("ORGANIZE_QUEUE"))) return;
          return (await this.getJukebox()).setMysteryMode(
            Boolean(data.payload?.enabled),
          );

        case "next_audio":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return await (await this.getJukebox()).playNextAudio();

        case "previous_audio":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return await (await this.getJukebox()).playPreviousAudio();

        case "clear_queue":
          if (!(await this.ensurePermission("ORGANIZE_QUEUE"))) return;
          return (await this.getJukebox()).resetQueue();

        case "shuffle_queue":
          if (!(await this.ensurePermission("ORGANIZE_QUEUE"))) return;
          return (await this.getJukebox()).shuffleQueue();

        case "reorder_queue":
          if (!(await this.ensurePermission("ORGANIZE_QUEUE"))) return;
          if (!Array.isArray(data.payload?.itemIds)) {
            return this.sendError("BAD_REQUEST", "itemIds invalide");
          }
          return (await this.getJukebox()).reorderQueue(data.payload.itemIds);

        case "remove_from_queue":
          if (!(await this.ensurePermission("ORGANIZE_QUEUE"))) return;
          return (await this.getJukebox()).removeFromQueue(
            data.payload?.itemId,
          );

        case "play_immediately":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return await this.playImmediately(data.payload?.hash);

        case "play_next":
          if (!(await this.ensurePermission("ORGANIZE_QUEUE"))) return;
          return await this.enqueueHash(data.payload?.hash, true);

        case "play_music":
          if (!(await this.ensurePermission("ADD_TO_QUEUE"))) return;
          return await this.enqueueHash(data.payload?.hash, false);

        case "vote_skip":
          if (!(await this.ensurePermission("JOIN_JAM"))) return;
          return await this.handleVoteSkip();

        case "send_reaction":
          if (!(await this.ensurePermission("JOIN_JAM"))) return;
          return await this.handleReaction(data.payload?.emoji);

        case "trigger_chaos":
          if (!(await this.ensurePermission("ADD_TO_QUEUE"))) return;
          return await this.handleTriggerChaos(data.payload?.count ?? 5);

        case "play_sfx":
          if (!(await this.ensurePermission("ADD_TO_QUEUE"))) return;
          return await this.handlePlaySfx(data.payload?.hash);

        case "blindtest_start":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return await (await this.getJukebox()).startBlindTest(
            data.payload?.totalRounds,
            data.payload?.snippetDurationSec,
          );

        case "blindtest_guess":
          if (!(await this.ensurePermission("JOIN_JAM"))) return;
          return await this.handleBlindTestGuess(data.payload?.guess);

        case "blindtest_stop":
          if (!(await this.ensurePermission("PLAYBACK_CONTROL"))) return;
          return await (await this.getJukebox()).stopBlindTest();

        default:
          return this.sendError(
            "NOT_FOUND",
            "Le type de la requête WS n'existe pas",
          );
      }
    } catch (err) {
      console.error(err);
      return this.sendError(
        "INTERNAL",
        err instanceof Error
          ? err.message
          : "Une erreur s'est produite lors du traitement de la requête WS",
        err,
      );
    }
  }

  private async getJukebox() {
    const jukebox = await this.jukebot.createJukebox(this.guildId);
    if (!jukebox) {
      throw new Error(
        `Impossible de créer la jukebox du serveur ${this.guildId}`,
      );
    }
    return jukebox;
  }

  private nextVoiceChannelVersion() {
    const version = (WSService.voiceChannelVersions.get(this.guildId) ?? 0) + 1;
    WSService.voiceChannelVersions.set(this.guildId, version);
    return version;
  }

  private async updateVC(channelId?: string) {
    const version = this.nextVoiceChannelVersion();
    const jukebox = await this.getJukebox();
    jukebox.voiceChannelId = channelId;
    const didJoinRequestedChannel = await jukebox.joinVoiceChannel();

    if (
      didJoinRequestedChannel &&
      WSService.voiceChannelVersions.get(this.guildId) === version
    ) {
      WS.updateVoiceChannel(this.guildId, channelId ?? null);
      WS.broadcastListeners(this.guildId, this.jukebot);
      WS.broadcastChannels(this.guildId, this.jukebot);
    }
  }

  private async updatePauseState(pause: boolean) {
    const jukebox = await this.getJukebox();
    await jukebox.updatePauseState(pause);
  }

  private async playImmediately(hash: string) {
    const music = await LibraryService.getMusic(this.guildId, hash);
    if (!music) {
      return this.sendError("NOT_FOUND", "Musique introuvable.");
    }
    const jukebox = await this.getJukebox();
    await jukebox.playImmediately(music, this.user);
  }

  private async enqueueHash(hash: string, playNext: boolean) {
    const music = await LibraryService.getMusic(this.guildId, hash);
    if (!music) {
      return this.sendError("NOT_FOUND", "Musique introuvable.");
    }
    const jukebox = await this.getJukebox();
    await jukebox.enqueue(music, this.user, playNext);
  }

  private async handleVoteSkip() {
    const jukebox = await this.getJukebox();
    const res = await jukebox.voteSkip(this.user);
    if (res.skipped) {
      WS.broadcastToast(
        this.guildId,
        "info",
        "Skip démocratique validé !",
        `La majorité (${res.votes}/${res.required}) a voté pour passer le titre.`,
        this.user,
      );
    }
  }

  private async handleReaction(emoji: any) {
    if (!REACTION_EMOJIS.includes(emoji)) {
      return this.sendError("BAD_REQUEST", "Réaction non supportée.");
    }
    const jukebox = await this.getJukebox();
    WS.broadcastReaction(this.guildId, {
      id: crypto.randomUUID(),
      emoji,
      user: this.user,
      musicHash: jukebox.currentItem?.music.hash ?? null,
      createdAt: new Date().toISOString(),
    });
  }

  private async handleTriggerChaos(count: number) {
    const jukebox = await this.getJukebox();
    const added = await jukebox.triggerChaos(count, this.user);
    if (added > 0) {
      WS.broadcastToast(
        this.guildId,
        "info",
        "Mode Chaos activé !",
        `${added} morceaux aléatoires injectés dans la file.`,
        this.user,
      );
    }
  }

  private async handlePlaySfx(hash: string) {
    const music = await LibraryService.getMusic(this.guildId, hash);
    if (!music) {
      return this.sendError("NOT_FOUND", "Son Soundpad introuvable.");
    }
    const jukebox = await this.getJukebox();
    await jukebox.playSfx(music, this.user);
  }

  private async handleBlindTestGuess(guess: string) {
    if (!guess || typeof guess !== "string") return;
    const jukebox = await this.getJukebox();
    const result = jukebox.submitBlindTestGuess(this.user, guess);
    if (result.correct) {
      WS.broadcastToast(
        this.guildId,
        "success",
        `${this.user.globalName ?? this.user.username} a trouvé !`,
        `+${result.pointsAwarded} pts`,
        this.user,
      );
    }
  }
}
