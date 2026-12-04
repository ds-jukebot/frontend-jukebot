"use client";

import { use } from "react";
import { ProtectedGuildDashboard } from "@/components/protected-guild-dashboard";

type Props = {
  params: Promise<{
    guild_id: string;
  }>;
};

export default function Page({ params }: Props) {
  const { guild_id } = use(params);
  return <ProtectedGuildDashboard guildId={guild_id} />;
}
