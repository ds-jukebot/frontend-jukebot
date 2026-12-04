"use client";

import Image from "next/image";
import { DiscordUser } from "@jukebot/types";
import { getDiscordAvatarUrl, getDisplayName } from "@/lib/discord";
import { cn } from "@/lib/utils";

interface DiscordAvatarProps {
  user?: DiscordUser | null;
  size?: number;
  className?: string;
}

export function DiscordAvatar({
  user,
  size = 32,
  className,
}: DiscordAvatarProps) {
  const url = getDiscordAvatarUrl(user);
  const name = getDisplayName(user, "?");
  const initials = name.slice(0, 2).toUpperCase();

  if (url) {
    return (
      <Image
        src={url}
        alt={name}
        width={size}
        height={size}
        className={cn(
          "rounded-full object-cover shrink-0 border border-white/10",
          className,
        )}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <div
      className={cn(
        "rounded-full shrink-0 flex items-center justify-center bg-primary text-primary-foreground font-semibold border border-white/15 select-none",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.38)),
      }}
    >
      {initials}
    </div>
  );
}
