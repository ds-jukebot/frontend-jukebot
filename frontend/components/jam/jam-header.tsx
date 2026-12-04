"use client";

import Link from "next/link";
import {
  ArrowLeft,
  HelpCircle,
  LogOut,
  Radio,
  Shield,
  Snowflake,
  Trophy,
  Volume2,
  Zap,
} from "lucide-react";
import { Channel, DiscordUser, JamListener } from "@jukebot/types";
import { getDisplayName } from "@/lib/discord";
import { DiscordAvatar } from "@/components/ui/discord-avatar";
import { ChristmasLightsBar } from "@/components/seasonal/christmas-decor";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface JamHeaderProps {
  user: DiscordUser | null;
  channels: Channel[];
  selectedChannelId: string | null;
  listeners: JamListener[];
  connected: boolean;
  canControlPlayback: boolean;
  canManagePermissions: boolean;
  blindTestActive: boolean;
  christmasEnabled: boolean;
  onToggleChristmas: () => void;
  onTriggerSleigh: () => void;
  onSelectChannel: (channelId: string) => void;
  onOpenBlindTest: () => void;
  onOpenSoundpad: () => void;
  onOpenStats: () => void;
  onOpenPermissions: () => void;
  onLogout: () => void;
}

export function JamHeader({
  user,
  channels,
  selectedChannelId,
  listeners,
  connected,
  canControlPlayback,
  canManagePermissions,
  blindTestActive,
  christmasEnabled,
  onToggleChristmas,
  onTriggerSleigh,
  onSelectChannel,
  onOpenBlindTest,
  onOpenSoundpad,
  onOpenStats,
  onOpenPermissions,
  onLogout,
}: JamHeaderProps) {
  return (
    <header className="relative z-20 border-b border-white/10 bg-[#101019]/95 backdrop-blur-xl">
      <ChristmasLightsBar enabled={christmasEnabled} />
      <div className="max-w-[1600px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            asChild
            size="icon"
            variant="ghost"
            className="size-9 active:scale-90 transition-transform"
          >
            <Link href="/" title="Retour aux serveurs">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>

          <div className="flex items-center gap-2">
            <span
              title={
                connected
                  ? "WebSocket connecté en temps réel"
                  : "Reconnexion WebSocket..."
              }
              className={`size-2.5 rounded-full transition-colors ${
                connected
                  ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
                  : "bg-amber-400 animate-pulse"
              }`}
            />
            <span className="font-bold text-sm sm:text-base tracking-tight">
              Discord Jam
            </span>
            {christmasEnabled && (
              <button
                type="button"
                onClick={onTriggerSleigh}
                title="Faire passer le traîneau du Père Noël !"
                className="hidden sm:inline-flex text-[11px] px-2 py-0.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 active:scale-95 transition-all cursor-pointer"
              >
                Noël ❄️
              </button>
            )}
          </div>

          <Select
            value={selectedChannelId ?? ""}
            disabled={!canControlPlayback}
            onValueChange={(val) => onSelectChannel(val)}
          >
            <SelectTrigger className="w-48 sm:w-60 h-9 bg-[#181825] border-white/15 text-xs sm:text-sm">
              <div className="flex items-center gap-2 truncate">
                <Volume2 className="size-3.5 text-primary-soft shrink-0" />
                <SelectValue placeholder="Choisir un salon vocal" />
              </div>
            </SelectTrigger>
            <SelectContent>
              {channels.map((ch) => (
                <SelectItem key={ch.id} value={ch.id}>
                  <span className="flex items-center justify-between gap-2 w-full">
                    <span>{ch.name}</span>
                    {typeof ch.userCount === "number" && ch.userCount > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/20 text-primary-soft">
                        {ch.userCount}
                      </span>
                    )}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Live Listeners */}
        <div className="hidden xl:flex items-center gap-2 bg-[#181825] border border-white/10 rounded-full px-3 py-1">
          <Radio className="size-3.5 text-emerald-400" />
          <span className="text-xs text-muted-foreground">
            {listeners.length} participant{listeners.length > 1 ? "s" : ""}
          </span>
          <div className="flex -space-x-2 ml-1">
            {listeners.slice(0, 6).map((l) => (
              <div
                key={l.user.id}
                title={`${getDisplayName(l.user)}${l.inVoiceChannel ? " (Vocal)" : " (Web)"}`}
                className="relative"
              >
                <DiscordAvatar
                  user={l.user}
                  size={24}
                  className={
                    l.inVoiceChannel
                      ? "ring-2 ring-emerald-400"
                      : "ring-2 ring-primary/60"
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* Fun & Admin Actions */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant={christmasEnabled ? "secondary" : "ghost"}
            onClick={onToggleChristmas}
            title="Activer / désactiver le thème Noël"
            className={`size-8 active:scale-90 transition-transform ${
              christmasEnabled
                ? "text-sky-300 border border-sky-400/35"
                : "text-muted-foreground"
            }`}
          >
            <Snowflake className="size-3.5" />
          </Button>

          <Button
            type="button"
            size="sm"
            variant={blindTestActive ? "default" : "outline"}
            onClick={onOpenBlindTest}
            className="h-8 gap-1.5 text-xs border-white/15 active:scale-95 transition-transform"
          >
            <HelpCircle className="size-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Blind Test</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onOpenSoundpad}
            className="h-8 gap-1.5 text-xs border-white/15 active:scale-95 transition-transform"
          >
            <Zap className="size-3.5 text-primary-soft" />
            <span className="hidden sm:inline">Soundpad</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onOpenStats}
            className="h-8 gap-1.5 text-xs border-white/15 active:scale-95 transition-transform"
          >
            <Trophy className="size-3.5 text-amber-400" />
            <span className="hidden md:inline">Wrapped</span>
          </Button>

          {canManagePermissions && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onOpenPermissions}
              className="h-8 gap-1.5 text-xs border-primary/40 text-primary-soft hover:bg-primary/20 active:scale-95 transition-transform"
            >
              <Shield className="size-3.5" />
              <span className="hidden md:inline">Rôles</span>
            </Button>
          )}

          {user && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-white/10">
              <DiscordAvatar user={user} size={28} />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={onLogout}
                title="Déconnexion"
                className="size-8 text-muted-foreground active:scale-90 transition-transform"
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
