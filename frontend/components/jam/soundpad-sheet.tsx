"use client";

import { Volume2, Zap } from "lucide-react";
import { Music } from "@jukebot/types";
import { formatDurationSeconds } from "@/lib/discord";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

interface SoundpadSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sfxTracks: Music[];
  canPlay: boolean;
  onPlaySfx: (hash: string) => void;
}

export function SoundpadSheet({
  open,
  onOpenChange,
  sfxTracks,
  canPlay,
  onPlaySfx,
}: SoundpadSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="bg-[#12121d] border-white/10 w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Zap className="size-5 text-fuchsia-400" />
            Soundpad Instantané
          </SheetTitle>
          <SheetDescription>
            Déclenchez un jingle ou effet sonore en vocal. La musique en cours
            reprendra automatiquement juste après !
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 grid grid-cols-2 gap-3 px-4 pb-6">
          {sfxTracks.length === 0 ? (
            <div className="col-span-2 rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-muted-foreground">
              Aucun effet sonore pour le moment. Lors d’un upload, cochez
              « Soundpad / Jingle » (ou importez un son de moins de 10s).
            </div>
          ) : (
            sfxTracks.map((track) => (
              <Button
                key={track.hash}
                type="button"
                variant="outline"
                disabled={!canPlay}
                onClick={() => onPlaySfx(track.hash)}
                className="h-auto py-3.5 px-3 flex flex-col items-start gap-1.5 border-white/10 bg-white/[0.04] hover:bg-fuchsia-500/20 hover:border-fuchsia-500/40 text-left"
              >
                <div className="flex items-center justify-between w-full">
                  <Volume2 className="size-4 text-fuchsia-400" />
                  <span className="text-[10px] text-muted-foreground">
                    {formatDurationSeconds(track.duration)}
                  </span>
                </div>
                <span className="text-sm font-semibold truncate w-full">
                  {track.name}
                </span>
              </Button>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
