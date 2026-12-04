"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, WifiOff } from "lucide-react";
import { toast } from "sonner";
import axios, { HttpStatusCode } from "axios";
import type {
  Channel,
  Music,
  PauseStateUpdatedWSMessage,
  NextAudioWSMessage,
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
import { logoutSession } from "@/lib/auth";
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
  { id: "role-dj", name: "DJ", color: "#a855f7" },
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
    "role-dj": {
      canControlPlayback: true,
      canManageQueue: true,
      canUploadMusic: true,
      canManagePlaylists: true,
      canUseAudioEffects: true,
    },
  },
};

function musicToTrack(music: Music): Track {
  return {
    id: music.hash,
    title: decodeURI(music.name),
    artist: music.author || "Inconnu",
    duration: "",
  };
}

export default function GuildDashboard({ guildId, user, guild }: Props) {
  const router = useRouter();
  const retryDelayMs = 10000;
  const wsUrl = `${getEnvVar("NEXT_PUBLIC_WS_URL")}/${guildId}`;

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
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string>("");

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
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

    const onMusicAdded = (music: Music) =>
      setMusics((prev) => [...prev, music]);
    const onMusicRemoved = (music: Music) =>
      setMusics((prev) => prev.filter((m) => m.hash !== music.hash));
    const onQueueUpdated = (curMusic: Music | undefined, curQueue: Music[]) => {
      setQueue(curQueue);
      setCurrentMusic(curMusic);
    };
    const onPauseStateUpdated = (pause: boolean) => setPauseState(pause);
    const onUpdateVC = (channelId?: string | null) =>
      setSelectedChannelId(channelId ?? "");

    WSService.wsEvents.on("music_added", onMusicAdded);
    WSService.wsEvents.on("music_removed", onMusicRemoved);
    WSService.wsEvents.on("queue_updated", onQueueUpdated);
    WSService.wsEvents.on("pause_state_updated", onPauseStateUpdated);
    WSService.wsEvents.on("update_vc", onUpdateVC);

    return () => {
      WSService.wsEvents.off("music_added", onMusicAdded);
      WSService.wsEvents.off("music_removed", onMusicRemoved);
      WSService.wsEvents.off("queue_updated", onQueueUpdated);
      WSService.wsEvents.off("pause_state_updated", onPauseStateUpdated);
      WSService.wsEvents.off("update_vc", onUpdateVC);
    };
  }, [guildId, ws]);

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

  const allTracks = musics.map(musicToTrack);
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
  const queueTracks = queue.map(musicToTrack);

  const handleTogglePlay = () => {
    const msg: PauseStateUpdatedWSMessage = {
      type: "pause_state_updated",
      payload: { pause: !pauseState },
    };
    ws.send(JSON.stringify(msg));
  };

  const handleNext = () => {
    const msg: NextAudioWSMessage = { type: "next_audio" };
    ws.send(JSON.stringify(msg));
    toast.message("Musique passée");
  };

  const handleClearQueue = () => {
    ws.send(JSON.stringify({ type: "clear_queue" }));
    toast.message("File d'attente vidée");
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

  const handleAddToQueue = async (track: Track) => {
    await ApiService.addToQueue(guildId, track.id);
    toast.success("Ajouté à la file", { description: track.title });
  };

  const handleDeleteTrack = async (track: Track) => {
    if (selectedPlaylistId !== ALL_MUSICS_ID) {
      setPlaylists((prev) =>
        prev.map((p) =>
          p.id === selectedPlaylistId
            ? { ...p, tracks: p.tracks.filter((t) => t.id !== track.id) }
            : p,
        ),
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

    const reader = new FileReader();
    reader.onload = async (e) => {
      const arrayBuffer = e.target?.result;
      if (!arrayBuffer) return;

      try {
        await ApiService.uploadMusic(
          guildId,
          data.fileName,
          data.file.type,
          arrayBuffer,
        );
        toast.success("Upload réussi", {
          description: `${data.title} a été ajouté.`,
        });
      } catch (err) {
        if (axios.isAxiosError(err)) {
          if (err.response?.status === HttpStatusCode.PayloadTooLarge) {
            toast.error("Impossible d'uploader le fichier", {
              description: "La taille du fichier ne doit pas dépasser 20Mo",
            });
          } else {
            toast.error("Impossible d'uploader le fichier", {
              description: err.response?.data?.err_message,
            });
          }
        }
      }
    };
    reader.readAsArrayBuffer(data.file);
  };

  const handleSendReaction = (emoji: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setReactions((prev) => [
      ...prev,
      {
        id,
        emoji,
        author: currentUser.username,
        leftPercent: 15 + Math.random() * 70,
      },
    ]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2200);
  };

  return (
    <div className="bg-background text-foreground flex h-screen flex-col overflow-hidden">
      <TopBar
        user={currentUser}
        currentGuild={currentGuild}
        onOpenSettings={() => setBotSettingsOpen(true)}
        onDisconnect={async () => {
          await logoutSession();
          router.replace("/login");
        }}
      />

      <div className="flex min-h-0 flex-1">
        <PlaylistSidebar
          playlists={playlists}
          selectedPlaylistId={selectedPlaylistId}
          onSelectPlaylist={setSelectedPlaylistId}
          onCreatePlaylist={() => {
            const id = `pl-${Date.now()}`;
            setPlaylists((prev) => [
              ...prev,
              { id, name: `Nouvelle playlist ${prev.length + 1}`, tracks: [] },
            ]);
            setSelectedPlaylistId(id);
          }}
          onRenamePlaylist={setRenamingPlaylist}
          onDeletePlaylist={(pl) => {
            setPlaylists((prev) => prev.filter((p) => p.id !== pl.id));
            if (selectedPlaylistId === pl.id) {
              setSelectedPlaylistId(ALL_MUSICS_ID);
            }
          }}
        />

        <PlaylistTracks
          title={displayedTitle}
          tracks={displayedTracks}
          currentTrackId={currentTrack?.id}
          onPlayTrack={handleAddToQueue}
          onAddToQueue={handleAddToQueue}
          onRenameTrack={setRenamingTrack}
          onMoveTrack={setMovingTrack}
          onDeleteTrack={handleDeleteTrack}
          onAddMusicClick={() => setAddModalOpen(true)}
        />

        <QueuePanel
          currentTrack={currentTrack}
          isPlaying={!pauseState}
          queue={queueTracks}
          onClearQueue={handleClearQueue}
        />
      </div>

      <ReactionOverlay reactions={reactions} />

      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={!pauseState}
        channels={channels}
        selectedChannelId={selectedChannelId}
        effects={AUDIO_EFFECTS}
        selectedEffectId={effectId}
        reactionEmojis={REACTION_EMOJIS}
        onTogglePlay={handleTogglePlay}
        onNext={handleNext}
        onSelectChannel={handleSelectChannel}
        onSelectEffect={setEffectId}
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
        onConfirm={(newName) => {
          if (!renamingPlaylist) return;
          setPlaylists((prev) =>
            prev.map((p) =>
              p.id === renamingPlaylist.id ? { ...p, name: newName } : p,
            ),
          );
        }}
      />

      <RenameModal
        open={Boolean(renamingTrack)}
        title="Renommer la musique"
        initialValue={renamingTrack?.title ?? ""}
        onClose={() => setRenamingTrack(null)}
        onConfirm={(newTitle) => {
          if (!renamingTrack) return;
          setMusics((prev) =>
            prev.map((m) =>
              m.hash === renamingTrack.id ? { ...m, name: newTitle } : m,
            ),
          );
        }}
      />

      <MoveToPlaylistModal
        open={Boolean(movingTrack)}
        track={movingTrack}
        playlists={playlists}
        currentPlaylistId={selectedPlaylistId}
        onClose={() => setMovingTrack(null)}
        onSelectPlaylist={(targetId) => {
          if (!movingTrack) return;
          setPlaylists((prev) =>
            prev.map((p) => {
              if (p.id === targetId) {
                const exists = p.tracks.some((t) => t.id === movingTrack.id);
                return exists
                  ? p
                  : { ...p, tracks: [...p.tracks, movingTrack] };
              }
              return p;
            }),
          );
        }}
      />

      <BotSettingsModal
        open={botSettingsOpen}
        guildName={currentGuild.name}
        discordRoles={DEFAULT_ROLES}
        settings={botSettings}
        onClose={() => setBotSettingsOpen(false)}
        onSave={setBotSettings}
      />
    </div>
  );
}
