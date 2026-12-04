"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ListMusic, RefreshCw, ShieldAlert, WifiOff } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { useJamSocket } from "@/hooks/use-jam-socket";
import ApiService from "@/services/api.service";
import { JamHeader } from "@/components/jam/jam-header";
import { LibraryPanel } from "@/components/jam/library-panel";
import { QueuePanel } from "@/components/jam/queue-panel";
import { PlayerBar } from "@/components/jam/player-bar";
import { FloatingReactions } from "@/components/jam/floating-reactions";
import { BlindTestOverlay } from "@/components/jam/blind-test-overlay";
import { SoundpadSheet } from "@/components/jam/soundpad-sheet";
import { StatsDialog } from "@/components/jam/stats-dialog";
import { PermissionsDialog } from "@/components/jam/permissions-dialog";
import {
  SantaSleighFlyby,
  SnowfallOverlay,
  useChristmasTheme,
} from "@/components/seasonal/christmas-decor";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

interface JamRoomProps {
  guildId: string;
}

export function JamRoom({ guildId }: JamRoomProps) {
  const { user, loading: authLoading, logout } = useAuth();
  const jam = useJamSocket(guildId, Boolean(user));
  const christmas = useChristmasTheme();

  const [blindTestOpen, setBlindTestOpen] = useState(false);
  const [soundpadOpen, setSoundpadOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewHash, setPreviewHash] = useState<string | null>(null);

  useEffect(() => {
    if (
      jam.blindTest.status === "playing_round" ||
      jam.blindTest.status === "round_reveal"
    ) {
      setBlindTestOpen(true);
    }
  }, [jam.blindTest.status]);

  useEffect(() => {
    const audio = previewAudioRef.current;
    return () => {
      audio?.pause();
    };
  }, []);

  const handleTogglePreview = (hash: string) => {
    const audio = previewAudioRef.current;
    if (!audio) return;

    if (previewHash === hash) {
      audio.pause();
      setPreviewHash(null);
      return;
    }

    audio.src = ApiService.getPreviewUrl(guildId, hash);
    audio.volume = 0.6;
    void audio.play().catch(() => setPreviewHash(null));
    setPreviewHash(hash);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Chargement de votre session Discord...
      </div>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-white/[0.03] p-7 text-center space-y-4">
          <h1 className="text-2xl font-bold">Connexion requise</h1>
          <p className="text-sm text-muted-foreground">
            Connectez-vous avec votre compte Discord pour accéder au Jam de ce
            serveur et vérifier vos rôles.
          </p>
          <Button
            asChild
            className="w-full bg-[#5865F2] hover:bg-[#4752C4] text-white"
          >
            <a href={ApiService.getDiscordLoginUrl()}>
              Se connecter avec Discord
            </a>
          </Button>
        </div>
      </main>
    );
  }

  if (jam.accessDenied) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-red-500/30 bg-red-500/10 p-7 text-center space-y-4">
          <ShieldAlert className="size-10 mx-auto text-red-400" />
          <h1 className="text-xl font-bold">Accès refusé</h1>
          <p className="text-sm text-red-200/80">
            {jam.connectionError ||
              "Votre rôle Discord ne vous permet pas de rejoindre cette salle Jam."}
          </p>
          <Button asChild variant="outline">
            <Link href="/">Retour à mes serveurs</Link>
          </Button>
        </div>
      </main>
    );
  }

  if (!jam.connected && jam.connectionError && jam.library.length === 0) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-white/[0.03] p-7 text-center space-y-4">
          <WifiOff className="size-10 mx-auto text-amber-400" />
          <h1 className="text-xl font-bold">Connexion au Jam impossible</h1>
          <p className="text-sm text-muted-foreground">{jam.connectionError}</p>
          <div className="flex gap-2 justify-center">
            <Button onClick={jam.reconnectNow} className="gap-2">
              <RefreshCw className="size-4" />
              Réessayer
            </Button>
            <Button asChild variant="ghost">
              <Link href="/">Serveurs</Link>
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const canAddQueue = jam.hasPermission("ADD_TO_QUEUE");
  const canUpload = jam.hasPermission("UPLOAD_MUSIC");
  const canOrganize = jam.hasPermission("ORGANIZE_QUEUE");
  const canPlaybackControl = jam.hasPermission("PLAYBACK_CONTROL");
  const canManageLibrary = jam.hasPermission("MANAGE_LIBRARY");
  const canManagePermissions = jam.hasPermission("MANAGE_PERMISSIONS");

  const sfxTracks = jam.library.filter((m) => m.isSfx);

  const queueProps = {
    playback: jam.playback,
    queue: jam.queue,
    history: jam.history,
    currentUserId: user.id,
    canOrganize,
    canAddQueue,
    christmasEnabled: christmas.enabled,
    onReorder: (itemIds: string[]) =>
      jam.send({ type: "reorder_queue", payload: { itemIds } }),
    onRemove: (itemId: string) =>
      jam.send({ type: "remove_from_queue", payload: { itemId } }),
    onShuffle: () => jam.send({ type: "shuffle_queue" }),
    onClear: () => jam.send({ type: "clear_queue" }),
    onToggleMystery: (enabled: boolean) =>
      jam.send({ type: "set_mystery_mode", payload: { enabled } }),
    onTriggerChaos: () =>
      jam.send({ type: "trigger_chaos", payload: { count: 5 } }),
    onVoteSkip: () => jam.send({ type: "vote_skip" }),
    onSendReaction: (emoji: (typeof jam.reactions)[number]["emoji"]) =>
      jam.send({ type: "send_reaction", payload: { emoji } }),
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden relative">
      <SnowfallOverlay enabled={christmas.enabled} />
      <SantaSleighFlyby
        enabled={christmas.enabled}
        triggerCount={christmas.sleighTrigger}
      />
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewHash(null)}
        className="hidden"
      />

      <FloatingReactions reactions={jam.reactions} />

      <JamHeader
        user={user}
        channels={jam.channels}
        selectedChannelId={jam.playback.voiceChannelId}
        listeners={jam.listeners}
        connected={jam.connected}
        canControlPlayback={canPlaybackControl}
        canManagePermissions={canManagePermissions}
        blindTestActive={
          jam.blindTest.status === "playing_round" ||
          jam.blindTest.status === "round_reveal"
        }
        christmasEnabled={christmas.enabled}
        onToggleChristmas={christmas.toggle}
        onTriggerSleigh={christmas.triggerSleigh}
        onSelectChannel={(channelId) =>
          jam.send({ type: "update_vc", payload: { channelId } })
        }
        onOpenBlindTest={() => setBlindTestOpen(true)}
        onOpenSoundpad={() => setSoundpadOpen(true)}
        onOpenStats={() => setStatsOpen(true)}
        onOpenPermissions={() => setPermissionsOpen(true)}
        onLogout={() => void logout()}
      />

      <main className="flex-1 min-h-0 max-w-[1600px] w-full mx-auto p-3 sm:p-4 flex gap-4 overflow-hidden">
        <LibraryPanel
          guildId={guildId}
          library={jam.library}
          playlists={jam.playlists}
          canAddQueue={canAddQueue}
          canUpload={canUpload}
          canOrganizeQueue={canOrganize}
          canPlaybackControl={canPlaybackControl}
          canManageLibrary={canManageLibrary}
          previewHash={previewHash}
          onTogglePreview={handleTogglePreview}
          onAddToQueue={(hash) =>
            jam.send({ type: "play_music", payload: { hash } })
          }
          onPlayNext={(hash) =>
            jam.send({ type: "play_next", payload: { hash } })
          }
          onPlayImmediately={(hash) =>
            jam.send({ type: "play_immediately", payload: { hash } })
          }
        />

        {/* Desktop Queue Panel */}
        <div className="hidden lg:flex">
          <QueuePanel {...queueProps} />
        </div>
      </main>

      {/* Mobile Queue Drawer Trigger */}
      <div className="lg:hidden fixed right-4 bottom-24 z-30">
        <Sheet>
          <SheetTrigger asChild>
            <Button
              size="sm"
              className="rounded-full shadow-xl bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
            >
              <ListMusic className="size-4" />
              File ({jam.queue.length})
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="p-0 bg-[#0d0d17] border-white/10 w-full sm:max-w-md flex flex-col"
          >
            <QueuePanel {...queueProps} />
          </SheetContent>
        </Sheet>
      </div>

      <PlayerBar
        playback={jam.playback}
        canControl={canPlaybackControl}
        canOrganize={canOrganize}
        hasQueue={jam.queue.length > 0}
        christmasEnabled={christmas.enabled}
        onTogglePause={() =>
          jam.send({
            type: "pause_state_updated",
            payload: { pause: !jam.playback.pause },
          })
        }
        onPrevious={() => jam.send({ type: "previous_audio" })}
        onNext={() => jam.send({ type: "next_audio" })}
        onSeek={(positionMs) =>
          jam.send({ type: "seek_audio", payload: { positionMs } })
        }
        onSetRepeatMode={(repeatMode) =>
          jam.send({ type: "set_repeat_mode", payload: { repeatMode } })
        }
        onSetAudioFx={(preset) =>
          jam.send({ type: "set_audio_fx", payload: { preset } })
        }
        onShuffle={() => jam.send({ type: "shuffle_queue" })}
      />

      <BlindTestOverlay
        open={blindTestOpen}
        onOpenChange={setBlindTestOpen}
        blindTest={jam.blindTest}
        canControl={canPlaybackControl}
        onStart={(totalRounds, snippetDurationSec) =>
          jam.send({
            type: "blindtest_start",
            payload: { totalRounds, snippetDurationSec },
          })
        }
        onGuess={(guess) =>
          jam.send({ type: "blindtest_guess", payload: { guess } })
        }
        onStop={() => jam.send({ type: "blindtest_stop" })}
      />

      <SoundpadSheet
        open={soundpadOpen}
        onOpenChange={setSoundpadOpen}
        sfxTracks={sfxTracks}
        canPlay={canAddQueue}
        onPlaySfx={(hash) =>
          jam.send({ type: "play_sfx", payload: { hash } })
        }
      />

      <StatsDialog
        open={statsOpen}
        onOpenChange={setStatsOpen}
        guildId={guildId}
      />

      {canManagePermissions && (
        <PermissionsDialog
          open={permissionsOpen}
          onOpenChange={setPermissionsOpen}
          guildId={guildId}
        />
      )}
    </div>
  );
}
