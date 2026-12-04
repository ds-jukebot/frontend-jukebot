"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { toast } from "sonner";
import axios, { HttpStatusCode } from "axios";
import type {
  Channel,
  Music,
  NextAudioWSMessage,
  PauseStateUpdatedWSMessage,
  Playlist as ApiPlaylist,
  PlayMusicWSMessage,
  RemoveFromQueueWSMessage,
  ReorderQueueWSMessage,
  SeekAudioWSMessage,
  SendReactionWSMessage,
  SetAudioEffectWSMessage,
  UpdateVCClientMessage,
  WSErrorPayload,
} from "@ds-jukebot/types";
import {
  AddMusicModal,
  ALL_MUSICS_ID,
  BotSettingsModal,
  Button,
  MoveToPlaylistModal,
  PlayerBar,
  PlaylistSidebar,
  PlaylistTracks,
  QueuePanel,
  ReactionOverlay,
  RenameModal,
  TopBar,
  type AudioEffect,
  type AudioEffectId,
  type BotGuildSettings,
  type DiscordRole,
  type DiscordUser,
  type FloatingReaction,
  type Guild,
  type Playlist,
  type Track,
} from "@ds-jukebot/ui";
import { getEnvVar } from "@/config/constants";
import { useLogout } from "@/hooks/use-logout";
import ApiService from "@/services/api.service";
import WSService from "@/services/ws.service";

type Props = {
  guildId: string;
  user?: DiscordUser;
  guild?: Guild;
};

const AUDIO_EFFECTS: AudioEffect[] = [
  { id: "none", label: "Aucun effet" },
  { id: "bass_boost", label: "Bass Boost" },
  { id: "nightcore", label: "Nightcore" },
  { id: "slowed_reverb", label: "Slowed + Reverb" },
  { id: "8d", label: "8D Audio" },
];

const REACTION_EMOJIS = ["🔥", "❤️", "🎵", "👏", "😂", "⚡"];

const DEFAULT_ROLES: DiscordRole[] = [
  { id: "everyone", name: "@everyone", color: "#9ca3af", isEveryone: true },
];

const DEFAULT_SETTINGS: BotGuildSettings = {
  autoDisconnectMinutes: 5,
  maxQueueSize: 50,
  rolePermissions: {
    everyone: {
      canControlPlayback: false,
      canManageQueue: true,
      canUploadMusic: false,
      canManagePlaylists: false,
      canUseAudioEffects: false,
    },
  },
};

function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function musicToTrack(music: Music): Track {
  const durationSeconds = (music as Music & { duration?: number }).duration;
  return {
    id: music.hash,
    title: decodeURI(music.name),
    artist: music.author || "Inconnu",
    duration: formatDuration(durationSeconds),
  };
}

export default function GuildDashboard({ guildId, user, guild }: Props) {
  const handleDisconnect = useLogout();
  const retryDelayMs = 10000;
  const wsBaseUrl =
    getEnvVar("NEXT_PUBLIC_WS_URL")
      .replace(/\/api\/v1\/ws\/?$/, "")
      .replace(/\/$/, "") + "/api/v1/ws";
  const wsUrl = `${wsBaseUrl}/${guildId}`;

  const reconnectTimerRef = useRef<NodeJS.Timeout | undefined>(undefined);
  const selectedChannelByUserRef = useRef(false);

  const [ws, setWs] = useState<WebSocket | undefined>(undefined);
  const [wsError, setWsError] = useState(false);
  const [connectAttempt, setConnectAttempt] = useState(0);

  const [musics, setMusics] = useState<Music[]>([]);
  const [queue, setQueue] = useState<Music[]>([]);
  const [currentMusic, setCurrentMusic] = useState<Music | undefined>(
    undefined,
  );
  const [pauseState, setPauseState] = useState<boolean>(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string>("");

  const [rawPlaylists, setRawPlaylists] = useState<ApiPlaylist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] =
    useState<string>(ALL_MUSICS_ID);
  const [effectId, setEffectId] = useState<AudioEffectId>("none");
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [renamingPlaylist, setRenamingPlaylist] = useState<Playlist | null>(
    null,
  );
  const [renamingTrack, setRenamingTrack] = useState<Track | null>(null);
  const [movingTrack, setMovingTrack] = useState<Track | null>(null);
  const [botSettingsOpen, setBotSettingsOpen] = useState(false);
  const [guildRoles, setGuildRoles] = useState<DiscordRole[]>(DEFAULT_ROLES);
  const [botSettings, setBotSettings] =
    useState<BotGuildSettings>(DEFAULT_SETTINGS);

  const currentUser: DiscordUser = user ?? { username: "Discord" };
  const currentGuild: Guild = guild ?? {
    id: guildId,
    name: `Serveur ${guildId.slice(0, 6)}`,
    role: "admin",
    iconUrl: "/jukebot-logo.png",
  };

  useEffect(() => {
    let activeSocket: WebSocket | undefined;
    let closedByComponent = false;

    async function initWS() {
      function tryReconnecting() {
        if (closedByComponent) return;
        setWsError(true);
        if (!reconnectTimerRef.current) {
          reconnectTimerRef.current = setTimeout(() => {
            reconnectTimerRef.current = undefined;
            initWS();
          }, retryDelayMs);
        }
      }

      activeSocket = new WebSocket(wsUrl);
      setWs(activeSocket);

      activeSocket.onopen = () => setWsError(false);
      activeSocket.onmessage = (evt) => WSService.handle(evt.data);
      activeSocket.onclose = tryReconnecting;
      activeSocket.onerror = tryReconnecting;
    }

    initWS();

    const onServerError = (payload: WSErrorPayload) => {
      toast.error(payload.message, {
        description:
          typeof payload.details === "string" ? payload.details : payload.code,
      });
    };
    WSService.wsEvents.on("ws_error", onServerError);

    return () => {
      closedByComponent = true;
      activeSocket?.close();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      WSService.wsEvents.off("ws_error", onServerError);
    };
  }, [wsUrl, connectAttempt]);

  useEffect(() => {
    if (!ws) return;
    selectedChannelByUserRef.current = false;

    ApiService.getMusics(guildId)
      .then((res) => setMusics(res.data))
      .catch(() => {});
    ApiService.getQueue(guildId)
      .then((res) => {
        setQueue(res.data.queue);
        setCurrentMusic(res.data.current_music);
        setElapsedSeconds(Math.floor(res.data.elapsed_seconds ?? 0));
      })
      .catch(() => {});
    ApiService.getPauseState(guildId)
      .then((res) => setPauseState(res.data))
      .catch(() => {});
    ApiService.getChannels(guildId)
      .then((res) => setChannels(res.data))
      .catch(() => {});
    ApiService.getSelectedChannelId(guildId)
      .then((res) => {
        if (!selectedChannelByUserRef.current) {
          setSelectedChannelId(res.data.channel_id ?? "");
        }
      })
      .catch(() => {});
    ApiService.getPlaylists(guildId)
      .then((res) => setRawPlaylists(res.data))
      .catch(() => {});
    ApiService.getGuildRoles(guildId)
      .then((res) => setGuildRoles(res.data))
      .catch(() => {});
    ApiService.getGuildSettings(guildId)
      .then((res) => setBotSettings(res.data))
      .catch(() => {});

    const onMusicAdded = (music: Music) =>
      setMusics((prev) => [...prev, music]);
    const onMusicRemoved = (music: Music) =>
      setMusics((prev) => prev.filter((m) => m.hash !== music.hash));
    const onMusicUpdated = (music: Music) =>
      setMusics((prev) => prev.map((m) => (m.hash === music.hash ? music : m)));
    const onQueueUpdated = (curMusic: Music | undefined, curQueue: Music[]) => {
      setQueue(curQueue);
      setCurrentMusic((prev) => {
        if (prev?.hash !== curMusic?.hash) {
          setElapsedSeconds(0);
        }
        return curMusic;
      });
      if (!curMusic) {
        setPauseState(true);
        setElapsedSeconds(0);
      }
    };
    const onPauseStateUpdated = (pause: boolean) => setPauseState(pause);
    const onUpdateVC = (channelId?: string | null) =>
      setSelectedChannelId(channelId ?? "");
    const onAudioEffectUpdated = (effect: AudioEffectId) => setEffectId(effect);
    const onPlaylistsUpdated = (updated: ApiPlaylist[]) =>
      setRawPlaylists(updated);
    const onPlaybackProgress = (seconds: number) =>
      setElapsedSeconds(Math.max(0, Math.floor(seconds)));
    const onMusicsReordered = (reordered: Music[]) => setMusics(reordered);
    const onReactionReceived = (payload: { emoji: string; author: string }) => {
      const id = `${Date.now()}-${Math.random()}`;
      setReactions((prev) => [
        ...prev,
        {
          id,
          emoji: payload.emoji,
          author: payload.author,
          leftPercent: 15 + Math.random() * 70,
        },
      ]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== id));
      }, 2200);
    };

    WSService.wsEvents.on("music_added", onMusicAdded);
    WSService.wsEvents.on("music_removed", onMusicRemoved);
    WSService.wsEvents.on("music_updated", onMusicUpdated);
    WSService.wsEvents.on("queue_updated", onQueueUpdated);
    WSService.wsEvents.on("pause_state_updated", onPauseStateUpdated);
    WSService.wsEvents.on("update_vc", onUpdateVC);
    WSService.wsEvents.on("audio_effect_updated", onAudioEffectUpdated);
    WSService.wsEvents.on("playlists_updated", onPlaylistsUpdated);
    WSService.wsEvents.on("playback_progress", onPlaybackProgress);
    WSService.wsEvents.on("musics_reordered", onMusicsReordered);
    WSService.wsEvents.on("reaction_received", onReactionReceived);

    return () => {
      WSService.wsEvents.off("music_added", onMusicAdded);
      WSService.wsEvents.off("music_removed", onMusicRemoved);
      WSService.wsEvents.off("music_updated", onMusicUpdated);
      WSService.wsEvents.off("queue_updated", onQueueUpdated);
      WSService.wsEvents.off("pause_state_updated", onPauseStateUpdated);
      WSService.wsEvents.off("update_vc", onUpdateVC);
      WSService.wsEvents.off("audio_effect_updated", onAudioEffectUpdated);
      WSService.wsEvents.off("playlists_updated", onPlaylistsUpdated);
      WSService.wsEvents.off("playback_progress", onPlaybackProgress);
      WSService.wsEvents.off("musics_reordered", onMusicsReordered);
      WSService.wsEvents.off("reaction_received", onReactionReceived);
    };
  }, [guildId, ws]);

  useEffect(() => {
    if (pauseState || !currentMusic) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [pauseState, currentMusic]);

  const allTracks = useMemo(() => musics.map(musicToTrack), [musics]);
  const tracksById = useMemo(
    () => new Map(allTracks.map((t) => [t.id, t])),
    [allTracks],
  );
  const playlists: Playlist[] = useMemo(
    () =>
      rawPlaylists.map((p) => ({
        id: p.id,
        name: p.name,
        tracks: p.trackHashes
          .map((h) => tracksById.get(h))
          .filter((t): t is Track => Boolean(t)),
      })),
    [rawPlaylists, tracksById],
  );

  const reconnectNow = () => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = undefined;
    }
    setWs(undefined);
    setWsError(false);
    setConnectAttempt((a) => a + 1);
  };

  if (wsError) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center p-6">
        <div className="w-full max-w-xl space-y-5">
          <div className="bg-muted flex h-12 w-12 items-center justify-center rounded-md border">
            <WifiOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold">
              WebSocket connection lost
            </h1>
            <p className="text-muted-foreground">
              The dashboard cannot reach the backend right now. It will retry in{" "}
              {retryDelayMs / 1000} seconds.
            </p>
          </div>
          <code className="bg-muted block rounded-md border p-3 text-sm">
            {wsUrl}
          </code>
          <Button type="button" onClick={reconnectNow}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Reconnect now
          </Button>
        </div>
      </main>
    );
  }

  if (!ws) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center p-6">
        <div className="w-full max-w-xl space-y-4">
          <h1 className="text-2xl font-semibold">Connecting to Jukebot</h1>
          <p className="text-muted-foreground">
            Opening the live dashboard for Discord server {guildId}.
          </p>
        </div>
      </main>
    );
  }

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId);
  const displayedTitle =
    selectedPlaylistId === ALL_MUSICS_ID
      ? "Toutes les musiques"
      : (activePlaylist?.name ?? "Toutes les musiques");
  const displayedTracks =
    selectedPlaylistId === ALL_MUSICS_ID
      ? allTracks
      : (activePlaylist?.tracks ?? []);

  const currentTrack = currentMusic ? musicToTrack(currentMusic) : null;
  const currentDurationSeconds =
    (currentMusic as (Music & { duration?: number }) | undefined)?.duration ??
    0;
  const progress =
    currentDurationSeconds > 0
      ? Math.min(100, (elapsedSeconds / currentDurationSeconds) * 100)
      : 0;
  const queueTracks = queue.map(musicToTrack);

  const requireVoiceChannel = () => {
    if (selectedChannelId) return true;
    toast.warning("Aucun salon vocal sélectionné", {
      description: "Sélectionnez un salon vocal avant de lancer une musique.",
    });
    return false;
  };

  const handleTogglePlay = () => {
    if (pauseState && !requireVoiceChannel()) return;
    const msg: PauseStateUpdatedWSMessage = {
      type: "pause_state_updated",
      payload: { pause: !pauseState },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleNext = () => {
    if (!requireVoiceChannel()) return;
    const msg: NextAudioWSMessage = { type: "next_audio" };
    ws.send(JSON.stringify(msg));
    toast.message("Musique passée");
  };

  const handleClearQueue = () => {
    ws.send(JSON.stringify({ type: "clear_queue" }));
    toast.message("File d'attente vidée");
  };

  const handleRemoveFromQueue = (index: number) => {
    const msg: RemoveFromQueueWSMessage = {
      type: "remove_from_queue",
      payload: { index },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleReorderQueue = (fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return prev;
      next.splice(toIndex, 0, moved);
      return next;
    });
    const msg: ReorderQueueWSMessage = {
      type: "reorder_queue",
      payload: { fromIndex, toIndex },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleReorderTracks = async (fromIndex: number, toIndex: number) => {
    if (selectedPlaylistId === ALL_MUSICS_ID) {
      const next = [...musics];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return;
      next.splice(toIndex, 0, moved);
      setMusics(next);
      await ApiService.reorderMusics(
        guildId,
        next.map((m) => m.hash),
      );
      return;
    }

    const targetPlaylist = rawPlaylists.find(
      (p) => p.id === selectedPlaylistId,
    );
    if (!targetPlaylist) return;
    const nextHashes = [...targetPlaylist.trackHashes];
    const [movedHash] = nextHashes.splice(fromIndex, 1);
    if (!movedHash) return;
    nextHashes.splice(toIndex, 0, movedHash);
    setRawPlaylists((prev) =>
      prev.map((p) =>
        p.id === selectedPlaylistId ? { ...p, trackHashes: nextHashes } : p,
      ),
    );
    await ApiService.reorderPlaylistTracks(
      guildId,
      selectedPlaylistId,
      nextHashes,
    );
  };

  const handlePlayNow = (track: Track) => {
    if (!requireVoiceChannel()) return;
    const msg: PlayMusicWSMessage = {
      type: "play_music",
      payload: { hash: track.id },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleSeek = (percent: number) => {
    if (!currentMusic || currentDurationSeconds <= 0) return;
    if (!requireVoiceChannel()) return;
    const seconds = Math.round((percent / 100) * currentDurationSeconds);
    setElapsedSeconds(seconds);
    const msg: SeekAudioWSMessage = {
      type: "seek_audio",
      payload: { seconds },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleSelectChannel = (channelId: string) => {
    selectedChannelByUserRef.current = true;
    setSelectedChannelId(channelId);
    const msg: UpdateVCClientMessage = {
      type: "update_vc",
      payload: { channelId },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleSelectEffect = (effect: AudioEffectId) => {
    setEffectId(effect);
    const msg: SetAudioEffectWSMessage = {
      type: "set_audio_effect",
      payload: { effect },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleSendReaction = (emoji: string) => {
    const msg: SendReactionWSMessage = {
      type: "send_reaction",
      payload: { emoji, author: currentUser.username },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleAddToQueue = async (track: Track) => {
    await ApiService.addToQueue(guildId, track.id);
    toast.success("Ajouté à la file", { description: track.title });
  };

  const handlePlayPlaylist = async () => {
    if (displayedTracks.length === 0) return;
    if (!requireVoiceChannel()) return;
    await ApiService.playTracks(
      guildId,
      displayedTracks.map((t) => t.id),
    );
    toast.success("Playlist ajoutée à la file", {
      description: `${displayedTracks.length} morceau${displayedTracks.length > 1 ? "x" : ""}`,
    });
  };

  const handleDeleteTrack = async (track: Track) => {
    if (selectedPlaylistId !== ALL_MUSICS_ID) {
      await ApiService.removeTrackFromPlaylist(
        guildId,
        selectedPlaylistId,
        track.id,
      );
      return;
    }

    try {
      await ApiService.deleteMusic(guildId, track.id);
      toast.success("Supprimé", { description: "La musique a été supprimée." });
    } catch (err) {
      if (axios.isAxiosError(err)) {
        toast.error("Impossible de supprimer la musique", {
          description: err.response?.data.err_message,
        });
      }
    }
  };

  const handleUploadMusic = (data: {
    file: File;
    fileName: string;
    title: string;
    artist: string;
  }) => {
    if (!data.file.type.startsWith("audio")) {
      toast.error("Impossible d'uploader le fichier", {
        description: "Le fichier n'est pas un fichier audio valide.",
      });
      return;
    }

    const toastId = toast.loading("Envoi de la musique...", {
      description: data.title,
    });

    const reader = new FileReader();
    reader.onload = async (e) => {
      const arrayBuffer = e.target?.result;
      if (!arrayBuffer) {
        toast.error("Impossible de lire le fichier", { id: toastId });
        return;
      }

      try {
        await ApiService.uploadMusic(
          guildId,
          data.fileName,
          data.file.type,
          arrayBuffer,
          data.title,
          data.artist,
          (percent) => {
            toast.loading(
              percent >= 100
                ? "Conversion audio en cours..."
                : `Envoi en cours (${percent}%)...`,
              { id: toastId, description: data.title },
            );
          },
        );
        toast.success("Upload réussi", {
          id: toastId,
          description: `${data.title} a été ajouté.`,
        });
      } catch (err) {
        if (axios.isAxiosError(err)) {
          if (err.response?.status === HttpStatusCode.PayloadTooLarge) {
            toast.error("Impossible d'uploader le fichier", {
              id: toastId,
              description: "La taille du fichier ne doit pas dépasser 20Mo",
            });
          } else {
            toast.error("Impossible d'uploader le fichier", {
              id: toastId,
              description:
                err.response?.data?.err_message ??
                err.response?.data?.message ??
                err.message,
            });
          }
        } else {
          toast.error("Impossible d'uploader le fichier", {
            id: toastId,
            description: "Une erreur inattendue est survenue.",
          });
        }
      }
    };
    reader.onerror = () => {
      toast.error("Impossible de lire le fichier", { id: toastId });
    };
    reader.readAsArrayBuffer(data.file);
  };

  return (
    <div className="bg-background text-foreground flex h-screen flex-col overflow-hidden">
      <TopBar
        user={currentUser}
        currentGuild={currentGuild}
        onOpenSettings={() => setBotSettingsOpen(true)}
        onDisconnect={handleDisconnect}
      />

      <div className="flex min-h-0 flex-1">
        <PlaylistSidebar
          playlists={playlists}
          selectedPlaylistId={selectedPlaylistId}
          onSelectPlaylist={setSelectedPlaylistId}
          onCreatePlaylist={async () => {
            const res = await ApiService.createPlaylist(
              guildId,
              `Nouvelle playlist ${playlists.length + 1}`,
            );
            const created = res.data[res.data.length - 1];
            if (created) setSelectedPlaylistId(created.id);
          }}
          onRenamePlaylist={setRenamingPlaylist}
          onDeletePlaylist={async (pl) => {
            await ApiService.deletePlaylist(guildId, pl.id);
            if (selectedPlaylistId === pl.id) {
              setSelectedPlaylistId(ALL_MUSICS_ID);
            }
          }}
        />

        <PlaylistTracks
          title={displayedTitle}
          tracks={displayedTracks}
          currentTrackId={currentTrack?.id}
          onPlayTrack={handlePlayNow}
          onAddToQueue={handleAddToQueue}
          onRenameTrack={setRenamingTrack}
          onMoveTrack={setMovingTrack}
          onDeleteTrack={handleDeleteTrack}
          onAddMusicClick={() => setAddModalOpen(true)}
          onPlayPlaylist={handlePlayPlaylist}
          onReorderTracks={handleReorderTracks}
        />

        <QueuePanel
          currentTrack={currentTrack}
          isPlaying={!pauseState}
          queue={queueTracks}
          onRemoveFromQueue={handleRemoveFromQueue}
          onClearQueue={handleClearQueue}
          onReorderQueue={handleReorderQueue}
        />
      </div>

      <ReactionOverlay reactions={reactions} />

      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={!pauseState}
        progress={progress}
        currentTime={formatDuration(elapsedSeconds)}
        channels={channels}
        selectedChannelId={selectedChannelId}
        effects={AUDIO_EFFECTS}
        selectedEffectId={effectId}
        reactionEmojis={REACTION_EMOJIS}
        onTogglePlay={handleTogglePlay}
        onNext={handleNext}
        onSeek={handleSeek}
        onSelectChannel={handleSelectChannel}
        onSelectEffect={handleSelectEffect}
        onSendReaction={handleSendReaction}
      />

      <AddMusicModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onAddMusic={handleUploadMusic}
      />

      <RenameModal
        open={Boolean(renamingPlaylist)}
        title="Renommer la playlist"
        initialValue={renamingPlaylist?.name ?? ""}
        onClose={() => setRenamingPlaylist(null)}
        onConfirm={async (newName) => {
          if (!renamingPlaylist) return;
          await ApiService.renamePlaylist(
            guildId,
            renamingPlaylist.id,
            newName,
          );
        }}
      />

      <RenameModal
        open={Boolean(renamingTrack)}
        title="Renommer la musique"
        initialValue={renamingTrack?.title ?? ""}
        onClose={() => setRenamingTrack(null)}
        onConfirm={async (newTitle) => {
          if (!renamingTrack) return;
          await ApiService.renameMusic(guildId, renamingTrack.id, newTitle);
        }}
      />

      <MoveToPlaylistModal
        open={Boolean(movingTrack)}
        track={movingTrack}
        playlists={playlists}
        currentPlaylistId={selectedPlaylistId}
        onClose={() => setMovingTrack(null)}
        onSelectPlaylist={async (targetId) => {
          if (!movingTrack) return;
          await ApiService.moveTrackBetweenPlaylists(
            guildId,
            selectedPlaylistId === ALL_MUSICS_ID ? null : selectedPlaylistId,
            targetId,
            movingTrack.id,
          );
        }}
      />

      <BotSettingsModal
        open={botSettingsOpen}
        guildName={currentGuild.name}
        discordRoles={guildRoles}
        settings={botSettings}
        onClose={() => setBotSettingsOpen(false)}
        onSave={async (updated) => {
          const res = await ApiService.updateGuildSettings(guildId, updated);
          setBotSettings(res.data);
          toast.success("Paramètres enregistrés");
        }}
      />
    </div>
  );
}
