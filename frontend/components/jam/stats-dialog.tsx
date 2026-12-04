"use client";

import { useEffect, useState } from "react";
import { Award, Clock, Flame, Loader2, Music2, Trophy } from "lucide-react";
import ApiService from "@/services/api.service";
import { formatDurationSeconds, getDisplayName } from "@/lib/discord";
import { DiscordAvatar } from "@/components/ui/discord-avatar";
import { GuildStats } from "@jukebot/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface StatsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guildId: string;
}

export function StatsDialog({ open, onOpenChange, guildId }: StatsDialogProps) {
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<GuildStats | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    ApiService.getGuildStats(guildId)
      .then((res) => setStats(res.data))
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, [open, guildId]);

  const totalHours = stats
    ? Math.floor(stats.totalListenSeconds / 3600)
    : 0;
  const totalMins = stats
    ? Math.floor((stats.totalListenSeconds % 3600) / 60)
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-[#12121d] border-white/10 max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trophy className="size-5 text-amber-400" />
            DJ Wrapped & Statistiques du serveur
          </DialogTitle>
          <DialogDescription>
            Les sons légendaires et les meilleurs DJs de votre serveur.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-12 flex items-center justify-center text-muted-foreground gap-2">
            <Loader2 className="size-4 animate-spin" />
            Calcul du Wrapped...
          </div>
        ) : !stats ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            Aucune statistique disponible pour le moment.
          </p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 flex items-center gap-3">
                <Music2 className="size-8 text-primary-soft" />
                <div>
                  <p className="text-2xl font-bold">{stats.totalPlays}</p>
                  <p className="text-xs text-muted-foreground">
                    Lectures lancées
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 flex items-center gap-3">
                <Clock className="size-8 text-emerald-400" />
                <div>
                  <p className="text-2xl font-bold">
                    {totalHours}h {totalMins}m
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Temps de musique cumulé
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Flame className="size-3.5 text-orange-400" />
                  Top Pistes
                </h3>
                {stats.topTracks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Pas encore de lectures enregistrées.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {stats.topTracks.slice(0, 5).map((entry, idx) => (
                      <div
                        key={entry.music.hash}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-bold text-primary-soft w-4">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {entry.music.name}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {entry.music.author} •{" "}
                              {formatDurationSeconds(entry.music.duration)}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 text-xs">
                          <p className="font-semibold">
                            {entry.playCount} écoutes
                          </p>
                          <p className="text-orange-400">
                            🔥 {entry.flamesCount}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Award className="size-3.5 text-amber-400" />
                  Podium DJs
                </h3>
                {stats.topDjs.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Aucun DJ classé pour le moment.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {stats.topDjs.slice(0, 5).map((dj, idx) => (
                      <div
                        key={dj.user.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-bold text-amber-400 w-4">
                            #{idx + 1}
                          </span>
                          <DiscordAvatar user={dj.user} size={28} />
                          <span className="text-sm font-medium truncate">
                            {getDisplayName(dj.user)}
                          </span>
                        </div>
                        <div className="text-right shrink-0 text-xs">
                          <p className="font-semibold">
                            {dj.tracksAdded} sons joués
                          </p>
                          <p className="text-orange-400">
                            🔥 {dj.flamesReceived} flammes
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
