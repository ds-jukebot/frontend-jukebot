"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  Disc3,
  ExternalLink,
  Headphones,
  LogOut,
  Music2,
  Radio,
  Search,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import ApiService from "@/services/api.service";
import { getDiscordGuildIconUrl, getDisplayName } from "@/lib/discord";
import { DiscordAvatar } from "@/components/ui/discord-avatar";
import {
  ChristmasLightsBar,
  SantaHatIcon,
  SantaSleighFlyby,
  SnowfallOverlay,
  useChristmasTheme,
} from "@/components/seasonal/christmas-decor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { GuildSummary } from "@jukebot/types";

function PortalContent() {
  const { user, loading: authLoading, logout } = useAuth();
  const christmas = useChristmasTheme();
  const searchParams = useSearchParams();
  const authError = searchParams.get("auth_error");

  const [guilds, setGuilds] = useState<GuildSummary[]>([]);
  const [guildsLoading, setGuildsLoading] = useState(false);
  const [guildsError, setGuildsError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!user) {
      setGuilds([]);
      return;
    }

    let cancelled = false;
    setGuildsLoading(true);
    setGuildsError(null);

    ApiService.getGuilds()
      .then((res) => {
        if (!cancelled) setGuilds(res.data);
      })
      .catch(() => {
        if (!cancelled) {
          setGuildsError(
            "Impossible de charger la liste de vos serveurs Discord.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setGuildsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const filteredGuilds = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return guilds;
    return guilds.filter((g) => g.name.toLowerCase().includes(q));
  }, [guilds, search]);

  const activeGuilds = filteredGuilds.filter((g) => g.botPresent);
  const invitableGuilds = filteredGuilds.filter(
    (g) => !g.botPresent && g.inviteUrl,
  );

  return (
    <div className="min-h-screen flex flex-col relative">
      <SnowfallOverlay enabled={christmas.enabled} />
      <SantaSleighFlyby
        enabled={christmas.enabled}
        triggerCount={christmas.sleighTrigger}
      />
      <header className="border-b border-white/10 bg-black/30 backdrop-blur-xl sticky top-0 z-20">
        <ChristmasLightsBar enabled={christmas.enabled} />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="relative size-9 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/25">
              <Disc3 className="size-5 text-white animate-spin [animation-duration:8s]" />
              {christmas.enabled && (
                <SantaHatIcon className="absolute -top-3 -right-2 w-7 h-5 pointer-events-none" />
              )}
            </div>
            <div className="flex items-center flex-wrap gap-2">
              <span className="font-bold text-lg tracking-tight">Jukebot</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary/20 text-primary-soft border border-primary/30">
                Discord Jam
              </span>
              {christmas.enabled && (
                <button
                  type="button"
                  onClick={christmas.triggerSleigh}
                  title="Cliquer pour faire passer le traîneau du Père Noël !"
                  className="text-xs px-2 py-0.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 active:scale-95 transition-all cursor-pointer"
                >
                  Édition Noël ❄️
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant={christmas.enabled ? "secondary" : "ghost"}
              onClick={christmas.toggle}
              title="Activer / désactiver le thème Noël"
              className={`size-8 active:scale-90 transition-transform ${
                christmas.enabled
                  ? "text-sky-300 border border-sky-400/30"
                  : "text-muted-foreground"
              }`}
            >
              <Snowflake className="size-4" />
            </Button>

            {user ? (
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex items-center gap-2.5 bg-white/5 border border-white/10 rounded-full pl-1.5 pr-3 py-1">
                  <DiscordAvatar user={user} size={26} />
                  <span className="text-sm font-medium">
                    {getDisplayName(user)}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void logout()}
                  className="text-muted-foreground hover:text-foreground gap-1.5"
                >
                  <LogOut className="size-4" />
                  <span className="hidden sm:inline">Déconnexion</span>
                </Button>
              </div>
            ) : (
              <Button
                asChild
                className="bg-[#5865F2] hover:bg-[#4752C4] text-white font-medium gap-2 shadow-lg shadow-[#5865F2]/25"
              >
                <a href={ApiService.getDiscordLoginUrl()}>
                  Se connecter avec Discord
                </a>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10">
        {authError && (
          <div className="mb-6 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {authError === "missing_oauth_config"
              ? "Configuration OAuth2 Discord manquante côté backend (DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET)."
              : `Échec de la connexion Discord (${authError}). Veuillez réessayer.`}
          </div>
        )}

        {authLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        ) : !user ? (
          <div className="flex flex-col items-center text-center py-14 sm:py-24 max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/15 border border-primary/30 text-primary-soft text-xs font-medium mb-6">
              <Sparkles className="size-3.5" />
              Votre Spotify Jam collaboratif sur Discord
            </div>
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white">
              Partagez le contrôle du son en{" "}
              <span className="text-primary-soft">vocal.</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
              Connectez-vous avec Discord, rejoignez la salle Jam de votre
              serveur, empilez vos sons, réagissez en direct, lancez des Blind
              Tests et gérez les permissions par rôle Discord.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Button
                asChild
                size="lg"
                className="h-12 px-7 text-base bg-[#5865F2] hover:bg-[#4752C4] text-white shadow-xl shadow-[#5865F2]/30"
              >
                <a href={ApiService.getDiscordLoginUrl()}>
                  Continuer avec Discord
                </a>
              </Button>
            </div>

            <div className="mt-14 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full text-left">
              <div className="rounded-2xl border border-white/10 bg-[#13131d] p-5 transition-transform duration-150 hover:-translate-y-0.5 hover:border-primary/40">
                <ShieldCheck className="size-5 text-primary-soft mb-2.5" />
                <h3 className="font-semibold text-sm">Rôles & Permissions</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Admins automatiquement complets, rôles DJ et accès sur mesure.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#13131d] p-5 transition-transform duration-150 hover:-translate-y-0.5 hover:border-primary/40">
                <Headphones className="size-5 text-primary-soft mb-2.5" />
                <h3 className="font-semibold text-sm">Lecteur & FX Temps Réel</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Slider fluide, Nightcore, Slowed+Reverb, Bass Boost & 8D.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#13131d] p-5 transition-transform duration-150 hover:-translate-y-0.5 hover:border-primary/40">
                <Radio className="size-5 text-primary-soft mb-2.5" />
                <h3 className="font-semibold text-sm">Blind Test & Vibe Meter</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Quiz sur votre bibliothèque, vote-skip, Soundpad et réactions.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  Vos salles Discord Jam
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Sélectionnez un serveur pour rejoindre l’écoute collaborative.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un serveur..."
                  className="pl-9 bg-white/5 border-white/10"
                />
              </div>
            </div>

            {guildsError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
                {guildsError}
              </div>
            )}

            {guildsLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-36 rounded-2xl" />
                ))}
              </div>
            ) : (
              <>
                <section className="space-y-4">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Serveurs actifs ({activeGuilds.length})
                  </h2>
                  {activeGuilds.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-10 text-center text-sm text-muted-foreground">
                      Aucun serveur commun avec Jukebot trouvé. Invitez le bot
                      sur un de vos serveurs ci-dessous.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {activeGuilds.map((guild) => {
                        const iconUrl = getDiscordGuildIconUrl(
                          guild.id,
                          guild.icon,
                        );
                        return (
                          <Link
                            key={guild.id}
                            href={`/jam/${guild.id}`}
                            className="group rounded-2xl border border-white/10 bg-[#13131d] hover:bg-[#1a1a28] hover:border-primary/50 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-150 p-5 flex flex-col justify-between gap-4"
                          >
                            <div className="flex items-start gap-3.5">
                              {iconUrl ? (
                                <Image
                                  src={iconUrl}
                                  alt={guild.name}
                                  width={48}
                                  height={48}
                                  className="size-12 rounded-xl object-cover border border-white/10 shrink-0"
                                />
                              ) : (
                                <div className="size-12 rounded-xl bg-primary flex items-center justify-center font-bold text-lg text-primary-foreground shrink-0">
                                  {guild.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <h3 className="font-semibold truncate group-hover:text-primary-soft transition-colors">
                                  {guild.name}
                                </h3>
                                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                  {(guild.isOwner || guild.isAdmin) && (
                                    <span className="px-1.5 py-0.5 rounded bg-primary/20 text-primary-soft border border-primary/30 text-[10px] font-medium">
                                      Admin
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-1">
                                    <Users className="size-3" />
                                    {guild.activeListenersCount} en ligne
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
                              {guild.currentTrackName ? (
                                <div className="flex items-center gap-2 text-xs text-emerald-400 min-w-0">
                                  <Music2 className="size-3.5 shrink-0 animate-pulse" />
                                  <span className="truncate">
                                    {guild.currentTrackName}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  Prêt pour un Jam
                                </span>
                              )}
                              <span className="text-xs font-medium text-primary-soft group-hover:translate-x-0.5 transition-transform shrink-0">
                                Rejoindre →
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </section>

                {invitableGuilds.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Inviter Jukebot ({invitableGuilds.length})
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {invitableGuilds.map((guild) => {
                        const iconUrl = getDiscordGuildIconUrl(
                          guild.id,
                          guild.icon,
                        );
                        return (
                          <div
                            key={guild.id}
                            className="rounded-xl border border-white/10 bg-white/[0.02] p-4 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {iconUrl ? (
                                <Image
                                  src={iconUrl}
                                  alt={guild.name}
                                  width={36}
                                  height={36}
                                  className="size-9 rounded-lg object-cover shrink-0"
                                />
                              ) : (
                                <div className="size-9 rounded-lg bg-white/10 flex items-center justify-center text-xs font-bold shrink-0">
                                  {guild.name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <span className="text-sm font-medium truncate">
                                {guild.name}
                              </span>
                            </div>
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="shrink-0 gap-1.5 border-white/15"
                            >
                              <a
                                href={guild.inviteUrl!}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Inviter
                                <ExternalLink className="size-3.5" />
                              </a>
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-muted-foreground text-sm">
          Chargement...
        </div>
      }
    >
      <PortalContent />
    </Suspense>
  );
}
