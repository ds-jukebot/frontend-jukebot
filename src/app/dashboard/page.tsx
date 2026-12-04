"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth/auth-guard";
import GuildDashboard from "@/components/guild-dashboard";

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const guildId = searchParams.get("guild");

  useEffect(() => {
    if (!guildId) {
      router.replace("/server");
    }
  }, [guildId, router]);

  if (!guildId) return null;

  return (
    <AuthGuard>
      {({ user, guilds }) => {
        const guild = guilds.find((g) => g.id === guildId);
        return <GuildDashboard guildId={guildId} user={user} guild={guild} />;
      }}
    </AuthGuard>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DashboardContent />
    </Suspense>
  );
}
