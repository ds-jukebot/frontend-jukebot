"use client";

import { use } from "react";
import { AuthGuard } from "@/components/auth/auth-guard";
import GuildDashboard from "@/components/guild-dashboard";

type Props = {
  params: Promise<{
    guild_id: string;
  }>;
};

export default function Page({ params }: Props) {
  const { guild_id } = use(params);
  return (
    <AuthGuard>
      {({ user, guilds }) => {
        const guild = guilds.find((g) => g.id === guild_id);
        return <GuildDashboard guildId={guild_id} user={user} guild={guild} />;
      }}
    </AuthGuard>
  );
}
