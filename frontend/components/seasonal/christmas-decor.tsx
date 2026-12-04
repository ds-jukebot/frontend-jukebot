"use client";

import type { CSSProperties } from "react";
import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "jukebot_christmas_mode";

export function isChristmasSeason(date = new Date()): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 7);
}

export function useChristmasTheme() {
  const season = isChristmasSeason();
  const [enabled, setEnabled] = useState<boolean>(season);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "true") setEnabled(true);
      else if (saved === "false") setEnabled(false);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }, []);

  return {
    enabled,
    toggle,
    isSeason: season,
  };
}

const BULB_COLORS = [
  "#8b5cf6", // Violet
  "#f43f5e", // Noël rouge
  "#10b981", // Sapin émeraude
  "#fbbf24", // Or chaud
];

export function ChristmasLightsBar({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;

  const bulbs = Array.from({ length: 18 }, (_, idx) => {
    const color = BULB_COLORS[idx % BULB_COLORS.length];
    return { idx, color };
  });

  return (
    <div
      className="pointer-events-none w-full h-2.5 flex items-start justify-around px-3 border-t border-white/10 overflow-hidden"
      aria-hidden="true"
    >
      {bulbs.map(({ idx, color }) => {
        const style = {
          backgroundColor: color,
          boxShadow: `0 0 8px 1px ${color}`,
          "--twinkle-duration": `${1.8 + (idx % 4) * 0.45}s`,
          "--twinkle-delay": `${(idx % 5) * 0.3}s`,
        } as CSSProperties;

        return (
          <span
            key={idx}
            className="animate-twinkle block size-1.5 rounded-full mt-0.5"
            style={style}
          />
        );
      })}
    </div>
  );
}

const SNOWFLAKES = Array.from({ length: 24 }, (_, idx) => {
  const left = ((idx * 19 + 7) % 96) + 2;
  const size = 3 + (idx % 4);
  const duration = 8 + (idx % 7) * 1.3;
  const delay = -((idx * 1.7) % 10);
  const opacity = 0.2 + (idx % 4) * 0.1;
  return { idx, left, size, duration, delay, opacity };
});

export function SnowfallOverlay({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
      aria-hidden="true"
    >
      {SNOWFLAKES.map((flake) => {
        const style = {
          left: `${flake.left}%`,
          width: `${flake.size}px`,
          height: `${flake.size}px`,
          opacity: flake.opacity,
          "--snow-duration": `${flake.duration}s`,
          "--snow-delay": `${flake.delay}s`,
        } as CSSProperties;

        return (
          <span
            key={flake.idx}
            className="animate-snowfall absolute -top-4 rounded-full bg-white"
            style={style}
          />
        );
      })}
    </div>
  );
}

export function SantaHatIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path d="M5 17C6 8 15 3 24 6L27 11L17 17H5Z" fill="#e11d48" />
      <rect x="3" y="15.5" width="16.5" height="4.5" rx="2.25" fill="#f8fafc" />
      <circle cx="27.5" cy="11.5" r="2.75" fill="#f8fafc" />
    </svg>
  );
}
