"use client";

import { ReactionEventPayload } from "@jukebot/types";
import { getDisplayName } from "@/lib/discord";

interface FloatingReactionsProps {
  reactions: ReactionEventPayload[];
}

function getHorizontalOffset(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 100;
  }
  return 10 + (hash % 80);
}

export function FloatingReactions({ reactions }: FloatingReactionsProps) {
  if (reactions.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-28 z-40 h-64 overflow-hidden"
      aria-hidden="true"
    >
      {reactions.map((reaction) => {
        const left = getHorizontalOffset(reaction.id);
        return (
          <div
            key={reaction.id}
            className="animate-float-up absolute bottom-0 flex flex-col items-center gap-1"
            style={{ left: `${left}%` }}
          >
            <span className="text-3xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]">
              {reaction.emoji}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/70 text-white/90 border border-white/10 backdrop-blur-sm whitespace-nowrap">
              {getDisplayName(reaction.user)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
