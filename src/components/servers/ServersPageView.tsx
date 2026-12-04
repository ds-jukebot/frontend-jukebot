"use client";

import { useRouter } from "next/navigation";
import { ServerList, TopBar, type Guild } from "@ds-jukebot/ui";
import { AuthGuard } from "@/components/auth/auth-guard";
import { logoutSession } from "@/lib/auth";

export function ServersPageView() {
  const router = useRouter();

  const handleInviteBot = (guild: Guild, botClientId: string | null) => {
    if (!botClientId) return;
    const url = new URL("https://discord.com/oauth2/authorize");
    url.searchParams.set("client_id", botClientId);
    url.searchParams.set("permissions", "3147776");
    url.searchParams.set("scope", "bot applications.commands");
    url.searchParams.set("guild_id", guild.id);
    url.searchParams.set("disable_guild_select", "true");
    window.open(url.toString(), "_blank", "noopener,noreferrer");
  };

  return (
    <AuthGuard>
      {({ user, guilds, botClientId }) => (
        <div className="bg-background text-foreground flex min-h-screen flex-col">
          <TopBar
            user={user}
            onDisconnect={async () => {
              await logoutSession();
              router.replace("/login");
            }}
          />
          <ServerList
            guilds={guilds}
            onOpenGuild={(guild) => router.push(`/dashboard?guild=${guild.id}`)}
            onInviteBot={(guild) => handleInviteBot(guild, botClientId)}
          />
        </div>
      )}
    </AuthGuard>
  );
}
