"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ServerList,
  TopBar,
  type DiscordUser,
  type Guild,
} from "@ds-jukebot/ui";

const INITIAL_GUILDS: Guild[] = [
  {
    id: "1",
    name: "Serveur de test",
    role: "admin",
    iconUrl: "/jukebot-logo.png",
    botPresent: true,
  },
];

export function ServersPageView() {
  const router = useRouter();
  const [guilds] = useState<Guild[]>(INITIAL_GUILDS);
  const user: DiscordUser = { username: "Discord" };

  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col">
      <TopBar user={user} />
      <ServerList
        guilds={guilds}
        onOpenGuild={(guild) => router.push(`/${guild.id}`)}
      />
    </div>
  );
}
