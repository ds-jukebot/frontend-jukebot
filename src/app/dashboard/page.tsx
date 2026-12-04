"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ProtectedGuildDashboard } from "@/components/protected-guild-dashboard";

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

  return <ProtectedGuildDashboard guildId={guildId} />;
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DashboardContent />
    </Suspense>
  );
}
