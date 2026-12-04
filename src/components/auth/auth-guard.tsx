"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { DiscordUser, Guild } from "@ds-jukebot/ui";
import { fetchSession } from "@/lib/auth";

interface AuthGuardProps {
  children: (session: {
    user: DiscordUser;
    guilds: Guild[];
    botClientId: string | null;
  }) => ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const [session, setSession] = useState<{
    user: DiscordUser;
    guilds: Guild[];
    botClientId: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSession().then((data) => {
      if (cancelled) return;
      if (!data.user) {
        router.replace("/login");
        return;
      }
      setSession({
        user: data.user,
        guilds: data.guilds,
        botClientId: data.botClientId,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!session) {
    return null;
  }

  return <>{children(session)}</>;
}
