import type { DiscordUser, Guild } from "@ds-jukebot/ui";

export interface ClientSession {
  user: DiscordUser | null;
  guilds: Guild[];
  botClientId: string | null;
}

export async function fetchSession(): Promise<ClientSession> {
  try {
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    if (!res.ok) return { user: null, guilds: [], botClientId: null };
    return (await res.json()) as ClientSession;
  } catch {
    return { user: null, guilds: [], botClientId: null };
  }
}

export async function logoutSession(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
}
