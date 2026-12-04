"use client";

import { useEffect, useState } from "react";
import {
  Disc3,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Snowflake,
} from "lucide-react";
import {
  AUDIO_FX_PRESETS,
  AudioFxPreset,
  PlaybackState,
  RepeatMode,
} from "@jukebot/types";
import { formatDurationMs } from "@/lib/discord";
import { SantaHatIcon } from "@/components/seasonal/christmas-decor";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const FX_LABELS: Record<AudioFxPreset, string> = {
  none: "Normal (Sans FX)",
  nightcore: "Nightcore (x1.25)",
  slowed_reverb: "Slowed + Reverb",
  bassboost: "Bass Boost Extrême",
  "8d": "8D Audio",
  christmas: "Noël ❄️ (Chalet & Clochettes)",
};

interface PlayerBarProps {
  playback: PlaybackState;
  canControl: boolean;
  canOrganize: boolean;
  hasQueue: boolean;
  christmasEnabled: boolean;
  onTogglePause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (positionMs: number) => void;
  onSetRepeatMode: (mode: RepeatMode) => void;
  onSetAudioFx: (preset: AudioFxPreset) => void;
  onShuffle: () => void;
}

export function PlayerBar({
  playback,
  canControl,
  canOrganize,
  hasQueue,
  christmasEnabled,
  onTogglePause,
  onPrevious,
  onNext,
  onSeek,
  onSetRepeatMode,
  onSetAudioFx,
  onShuffle,
}: PlayerBarProps) {
  const [livePosMs, setLivePosMs] = useState(playback.positionMs);
  const [draggingPosMs, setDraggingPosMs] = useState<number | null>(null);

  useEffect(() => {
    setLivePosMs(playback.positionMs);

    if (playback.pause || !playback.currentItem) {
      return;
    }

    const rate =
      playback.activeFx === "nightcore"
        ? 1.25
        : playback.activeFx === "slowed_reverb"
          ? 0.85
          : 1.0;

    const timer = setInterval(() => {
      const elapsed = (Date.now() - playback.updatedAt) * rate;
      const next = playback.positionMs + elapsed;
      const clamped =
        playback.durationMs > 0
          ? Math.min(playback.durationMs, Math.max(0, next))
          : Math.max(0, next);
      setLivePosMs(clamped);
    }, 100);

    return () => clearInterval(timer);
  }, [
    playback.positionMs,
    playback.updatedAt,
    playback.pause,
    playback.durationMs,
    playback.activeFx,
    playback.currentItem,
  ]);

  const currentItem = playback.currentItem;
  const displayedPosMs = draggingPosMs !== null ? draggingPosMs : livePosMs;
  const maxMs = Math.max(1000, playback.durationMs || 1000);

  const cycleRepeat = () => {
    const next: RepeatMode =
      playback.repeatMode === "off"
        ? "queue"
        : playback.repeatMode === "queue"
          ? "track"
          : "off";
    onSetRepeatMode(next);
  };

  return (
    <footer className="sticky bottom-0 z-30 border-t border-white/10 bg-[#101019]/95 backdrop-blur-xl px-4 py-3">
      <div className="max-w-[1600px] mx-auto grid grid-cols-1 md:grid-cols-12 items-center gap-3 md:gap-6">
        {/* Left: Track Info */}
        <div className="md:col-span-3 flex items-center gap-3 min-w-0">
          {currentItem ? (
            <>
              <div className="relative size-11 rounded-lg shrink-0 bg-violet-600/20 border border-violet-500/35 text-violet-300 flex items-center justify-center">
                <Disc3
                  className={`size-5 ${!playback.pause ? "animate-spin [animation-duration:4s]" : ""}`}
                />
                {christmasEnabled && (
                  <SantaHatIcon className="absolute -top-2.5 -right-2 w-6 h-4 pointer-events-none" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {currentItem.music.name}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {currentItem.music.author}
                </p>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              Aucune lecture active
            </p>
          )}
        </div>

        {/* Center: Controls & Seek Slider */}
        <div className="md:col-span-6 flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={!canOrganize || !hasQueue}
              onClick={onShuffle}
              title="Mélanger la file"
              className="size-8 text-muted-foreground active:scale-90 transition-transform"
            >
              <Shuffle className="size-4" />
            </Button>

            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={!canControl || !currentItem}
              onClick={onPrevious}
              title="Précédent"
              className="size-8 active:scale-90 transition-transform"
            >
              <SkipBack className="size-4" />
            </Button>

            <Button
              type="button"
              size="icon"
              disabled={!canControl || (!currentItem && !hasQueue)}
              onClick={onTogglePause}
              title={
                canControl
                  ? playback.pause
                    ? "Lecture"
                    : "Pause"
                  : "Permission PLAYBACK_CONTROL requise"
              }
              className="size-10 rounded-full bg-violet-600 text-white hover:bg-violet-500 hover:scale-105 active:scale-90 transition-all shadow-lg shadow-violet-600/25"
            >
              {playback.pause ? (
                <Play className="size-5 fill-current ml-0.5" />
              ) : (
                <Pause className="size-5 fill-current" />
              )}
            </Button>

            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={!canControl || (!currentItem && !hasQueue)}
              onClick={onNext}
              title="Suivant"
              className="size-8 active:scale-90 transition-transform"
            >
              <SkipForward className="size-4" />
            </Button>

            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={!canControl}
              onClick={cycleRepeat}
              title={`Répétition : ${playback.repeatMode}`}
              className={`size-8 active:scale-90 transition-transform ${playback.repeatMode !== "off" ? "text-violet-400" : "text-muted-foreground"}`}
            >
              {playback.repeatMode === "track" ? (
                <Repeat1 className="size-4" />
              ) : (
                <Repeat className="size-4" />
              )}
            </Button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="text-[11px] tabular-nums text-muted-foreground w-10 text-right">
              {formatDurationMs(displayedPosMs)}
            </span>
            <Slider
              value={[Math.min(displayedPosMs, maxMs)]}
              min={0}
              max={maxMs}
              step={500}
              disabled={!canControl || !currentItem || playback.durationMs <= 0}
              onValueChange={(vals) => {
                if (vals[0] !== undefined) setDraggingPosMs(vals[0]);
              }}
              onValueCommit={(vals) => {
                setDraggingPosMs(null);
                if (vals[0] !== undefined) onSeek(vals[0]);
              }}
              className="flex-1 cursor-pointer"
            />
            <span className="text-[11px] tabular-nums text-muted-foreground w-10">
              {formatDurationMs(playback.durationMs)}
            </span>
          </div>
        </div>

        {/* Right: FX Selector */}
        <div className="md:col-span-3 flex items-center justify-end gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant={playback.activeFx !== "none" ? "default" : "outline"}
                disabled={!canControl}
                className={`h-8 gap-1.5 text-xs active:scale-95 transition-transform ${
                  playback.activeFx === "christmas"
                    ? "border-sky-400/50 bg-violet-600 text-white"
                    : "border-white/15"
                }`}
              >
                {playback.activeFx === "christmas" ? (
                  <Snowflake className="size-3.5 text-sky-200" />
                ) : (
                  <SlidersHorizontal className="size-3.5" />
                )}
                <span>
                  {playback.activeFx === "none"
                    ? "Effets Audio"
                    : FX_LABELS[playback.activeFx]}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {AUDIO_FX_PRESETS.map((preset) => (
                <DropdownMenuItem
                  key={preset}
                  onClick={() => onSetAudioFx(preset)}
                  className={
                    playback.activeFx === preset
                      ? "bg-violet-600/25 text-violet-200 font-medium"
                      : ""
                  }
                >
                  <span className="flex items-center justify-between gap-2 w-full">
                    <span className="flex items-center gap-1.5">
                      {preset === "christmas" && (
                        <Snowflake className="size-3.5 text-sky-300" />
                      )}
                      {FX_LABELS[preset]}
                    </span>
                    {preset === "christmas" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        Event
                      </span>
                    )}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </footer>
  );
}
