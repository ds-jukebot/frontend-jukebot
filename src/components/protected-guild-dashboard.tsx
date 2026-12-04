"use client";

import { AuthGuard } from "@/components/auth/auth-guard";
import GuildDashboard from "@/components/guild-dashboard";

type Props = {
  guildId: string;
};

export function ProtectedGuildDashboard({ guildId }: Props) {
  return (
    <AuthGuard>
      {({ user, guilds }) => {
        const guild = guilds.find((g) => g.id === guildId);
        return <GuildDashboard guildId={guildId} user={user} guild={guild} />;
      }}
    </AuthGuard>
  );
}
