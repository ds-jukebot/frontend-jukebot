"use client";

import { FormEvent, useEffect, useState } from "react";
import { Disc3, HelpCircle, Play, Send, Square, Trophy } from "lucide-react";
import { BlindTestState } from "@jukebot/types";
import { getDisplayName } from "@/lib/discord";
import { DiscordAvatar } from "@/components/ui/discord-avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface BlindTestOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blindTest: BlindTestState;
  canControl: boolean;
  onStart: (rounds: number, snippetSec: number) => void;
  onGuess: (guess: string) => void;
  onStop: () => void;
}

export function BlindTestOverlay({
  open,
  onOpenChange,
  blindTest,
  canControl,
  onStart,
  onGuess,
  onStop,
}: BlindTestOverlayProps) {
  const [guess, setGuess] = useState("");
  const [rounds, setRounds] = useState(5);
  const [snippetSec, setSnippetSec] = useState(20);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (blindTest.status !== "playing_round" || !blindTest.roundEndsAt) {
      setRemainingSec(0);
      return;
    }

    const update = () => {
      const rem = Math.max(
        0,
        Math.ceil((blindTest.roundEndsAt! - Date.now()) / 1000),
      );
      setRemainingSec(rem);
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [blindTest.status, blindTest.roundEndsAt]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = guess.trim();
    if (!trimmed) return;
    onGuess(trimmed);
    setGuess("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-[#12121d] border-white/10">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HelpCircle className="size-5 text-emerald-400" />
            Blind Test du Serveur
          </DialogTitle>
          <DialogDescription>
            Devinez le titre et l’artiste des morceaux piochés dans votre
            bibliothèque Discord !
          </DialogDescription>
        </DialogHeader>

        {blindTest.status === "idle" ? (
          <div className="space-y-5 py-2">
            <div className="grid grid-cols-2 gap-4">
              <label className="space-y-1.5 text-sm">
                <span className="text-muted-foreground">Nombre de manches</span>
                <Input
                  type="number"
                  min={2}
                  max={20}
                  value={rounds}
                  onChange={(e) => setRounds(Number(e.target.value) || 5)}
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span className="text-muted-foreground">Durée d’extrait (s)</span>
                <Input
                  type="number"
                  min={10}
                  max={45}
                  value={snippetSec}
                  onChange={(e) => setSnippetSec(Number(e.target.value) || 20)}
                />
              </label>
            </div>
            <Button
              className="w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-white"
              disabled={!canControl}
              onClick={() => onStart(rounds, snippetSec)}
            >
              <Play className="size-4" />
              Lancer le Blind Test
            </Button>
            {!canControl && (
              <p className="text-xs text-center text-muted-foreground">
                Permission PLAYBACK_CONTROL requise pour démarrer une partie.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Manche {blindTest.round} / {blindTest.totalRounds}
              </span>
              {blindTest.status === "playing_round" && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">
                  {remainingSec}s restantes
                </span>
              )}
              {canControl && (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={onStop}
                  className="h-7 gap-1 text-xs"
                >
                  <Square className="size-3" />
                  Arrêter
                </Button>
              )}
            </div>

            {blindTest.status === "playing_round" && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center space-y-4">
                <Disc3 className="size-12 mx-auto text-primary-soft animate-spin [animation-duration:3s]" />
                {blindTest.hint ? (
                  <p className="font-mono tracking-widest text-sm text-amber-300">
                    Indice : {blindTest.hint}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Écoutez le salon vocal et tapez votre réponse ci-dessous !
                  </p>
                )}

                <form onSubmit={handleSubmit} className="flex gap-2">
                  <Input
                    value={guess}
                    onChange={(e) => setGuess(e.target.value)}
                    placeholder="Titre ou artiste..."
                    autoFocus
                  />
                  <Button type="submit" className="gap-1.5">
                    <Send className="size-4" />
                    Valider
                  </Button>
                </form>
              </div>
            )}

            {blindTest.status === "round_reveal" && blindTest.revealedMusic && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center space-y-2">
                <p className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
                  Réponse révélée
                </p>
                <p className="text-xl font-bold">{blindTest.revealedMusic.name}</p>
                <p className="text-sm text-muted-foreground">
                  {blindTest.revealedMusic.author}
                </p>
              </div>
            )}

            {blindTest.status === "finished" && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-center space-y-3">
                <Trophy className="size-10 mx-auto text-amber-400" />
                <p className="text-lg font-bold">Partie terminée !</p>
                {canControl && (
                  <Button
                    size="sm"
                    onClick={() => onStart(rounds, snippetSec)}
                    className="gap-1.5"
                  >
                    <Play className="size-3.5" />
                    Rejouer
                  </Button>
                )}
              </div>
            )}

            {blindTest.scores.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Classement
                </p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {blindTest.scores.map((entry, idx) => (
                    <div
                      key={entry.user.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-primary-soft w-4">
                          #{idx + 1}
                        </span>
                        <DiscordAvatar user={entry.user} size={24} />
                        <span>{getDisplayName(entry.user)}</span>
                      </div>
                      <span className="font-semibold text-emerald-400">
                        {entry.points} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
