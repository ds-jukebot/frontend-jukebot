"use client";

import type { CSSProperties, MouseEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "jukebot_christmas_mode";

export function isChristmasSeason(date = new Date()): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 7);
}

export function useChristmasTheme() {
  const season = isChristmasSeason();
  const [enabled, setEnabled] = useState<boolean>(season);
  const [sleighTrigger, setSleighTrigger] = useState(0);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "true") setEnabled(true);
      else if (saved === "false") setEnabled(false);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("theme-violet", !enabled);
  }, [enabled]);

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

  const triggerSleigh = useCallback(() => {
    if (!enabled) return;
    setSleighTrigger((c) => c + 1);
  }, [enabled]);

  return {
    enabled,
    toggle,
    isSeason: season,
    sleighTrigger,
    triggerSleigh,
  };
}

const BULB_COLORS = [
  "#ef4444", // Rouge Noël
  "#10b981", // Sapin émeraude
  "#fbbf24", // Or chaud
  "#f8fafc", // Blanc neige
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

interface GiftDrop {
  id: number;
  leftPercent: number;
  variant: "crimson" | "emerald";
}

interface BurstParticle {
  id: number;
  tx: number;
  ty: number;
  rot: number;
  color: string;
  symbol?: string;
}

interface BurstEffect {
  id: number;
  x: number;
  y: number;
  message: string;
  particles: BurstParticle[];
}

const GIFT_MESSAGES = [
  "Ho Ho Ho ! +100 Vibe 🎄",
  "Rudolph valide le son 🦌",
  "Cadeau du DJ Santa 🎵",
  "Esprit de Noël activé ✨",
  "Joyeuses Fêtes sur Discord ! ❄️",
];

const TRAIL_NOTES = [
  { symbol: "♪", color: "#fbbf24", delay: "0s", top: "24%" },
  { symbol: "✦", color: "#f8fafc", delay: "0.22s", top: "48%" },
  { symbol: "♫", color: "#ef4444", delay: "0.45s", top: "30%" },
  { symbol: "❄", color: "#bae6fd", delay: "0.68s", top: "62%" },
  { symbol: "♪", color: "#10b981", delay: "0.9s", top: "20%" },
  { symbol: "✦", color: "#fbbf24", delay: "1.12s", top: "54%" },
];

const BURST_COLORS = ["#fbbf24", "#ef4444", "#10b981", "#f8fafc"];
const BURST_SYMBOLS = ["✦", "♪", "❄", undefined];

function ParachutedGiftSvg({ variant }: { variant: "crimson" | "emerald" }) {
  const boxColor = variant === "crimson" ? "#dc2626" : "#059669";
  const ribbonColor = variant === "crimson" ? "#fbbf24" : "#f8fafc";

  return (
    <svg viewBox="0 0 56 72" fill="none" className="w-12 h-16 drop-shadow-md">
      {/* Parachute canopy */}
      <path d="M8 24C8 10 48 10 48 24H8Z" fill="#dc2626" />
      <path d="M16 24C16 12 40 12 40 24H16Z" fill="#f8fafc" />
      <path d="M23 24C23 13 33 13 33 24H23Z" fill="#10b981" />
      {/* Suspension strings */}
      <line x1="10" y1="24" x2="21" y2="42" stroke="#fde68a" strokeWidth="1.2" />
      <line x1="28" y1="24" x2="28" y2="42" stroke="#fde68a" strokeWidth="1.2" />
      <line x1="46" y1="24" x2="35" y2="42" stroke="#fde68a" strokeWidth="1.2" />
      {/* Gift box */}
      <rect x="15" y="42" width="26" height="24" rx="3" fill={boxColor} />
      <rect x="13" y="40" width="30" height="6" rx="2" fill={boxColor} />
      {/* Ribbons */}
      <rect x="26" y="40" width="4" height="26" fill={ribbonColor} />
      <rect x="15" y="51" width="26" height="4" fill={ribbonColor} />
      {/* Bow */}
      <circle cx="25" cy="38" r="3" fill={ribbonColor} />
      <circle cx="31" cy="38" r="3" fill={ribbonColor} />
    </svg>
  );
}

function SleighSvg() {
  return (
    <svg
      viewBox="0 0 260 72"
      fill="none"
      className="w-64 h-[70px] drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]"
    >
      {/* Reins */}
      <path
        d="M84 36 L146 39 M84 39 L204 37"
        stroke="#fbbf24"
        strokeWidth="1.3"
        strokeDasharray="3 2"
      />

      {/* Sleigh Runners */}
      <path
        d="M14 58 H74 C82 58 86 52 84 46"
        stroke="#fbbf24"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line x1="26" y1="50" x2="26" y2="58" stroke="#fbbf24" strokeWidth="2.5" />
      <line x1="62" y1="50" x2="62" y2="58" stroke="#fbbf24" strokeWidth="2.5" />

      {/* Gift Sack */}
      <circle cx="32" cy="36" r="11" fill="#059669" />
      <rect x="24" y="24" width="7" height="7" rx="1" fill="#fbbf24" />
      <rect x="33" y="22" width="8" height="8" rx="1" fill="#f8fafc" />

      {/* Sleigh Body */}
      <path
        d="M18 36 H54 C62 36 68 42 78 42 L74 51 H20 Z"
        fill="#dc2626"
      />
      <path d="M18 36 H54 C62 36 68 42 78 42" stroke="#fbbf24" strokeWidth="2.5" />

      {/* Santa */}
      <circle cx="54" cy="27" r="7" fill="#dc2626" />
      <circle cx="56" cy="20" r="5" fill="#fde68a" />
      {/* Beard */}
      <path d="M52 21 C53 27 60 27 61 21 Z" fill="#f8fafc" />
      {/* Hat */}
      <path d="M51 17 C53 10 60 11 63 15 L55 18 Z" fill="#dc2626" />
      <rect x="50" y="16" width="11" height="2.6" rx="1.3" fill="#f8fafc" />
      <circle cx="64" cy="15" r="2" fill="#f8fafc" />
      {/* Waving arm */}
      <path
        d="M58 25 L67 18"
        stroke="#dc2626"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="68" cy="17.5" r="2.2" fill="#f8fafc" />

      {/* Back Reindeer */}
      <g className="animate-reindeer-bob">
        <g className="animate-leg-back">
          <line x1="130" y1="45" x2="124" y2="59" stroke="#a16207" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="150" y1="45" x2="145" y2="59" stroke="#a16207" strokeWidth="2.6" strokeLinecap="round" />
        </g>
        <g className="animate-leg-front">
          <line x1="135" y1="45" x2="141" y2="59" stroke="#ca8a04" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="155" y1="45" x2="162" y2="59" stroke="#ca8a04" strokeWidth="2.6" strokeLinecap="round" />
        </g>
        <ellipse cx="143" cy="40" rx="15" ry="7.5" fill="#a16207" />
        <path d="M153 38 L161 25" stroke="#a16207" strokeWidth="6.5" strokeLinecap="round" />
        <circle cx="163" cy="24" r="5" fill="#ca8a04" />
        <ellipse cx="168" cy="25" rx="4" ry="2.6" fill="#ca8a04" />
        {/* Antlers */}
        <path
          d="M161 19 L158 11 M161 14 L165 10"
          stroke="#fde68a"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="164" cy="23" r="1" fill="#0c0c12" />
      </g>

      {/* Lead Reindeer (Rudolph!) */}
      <g className="animate-reindeer-bob" style={{ animationDelay: "0.18s" }}>
        <g className="animate-leg-front">
          <line x1="192" y1="43" x2="186" y2="57" stroke="#a16207" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="212" y1="43" x2="207" y2="57" stroke="#a16207" strokeWidth="2.6" strokeLinecap="round" />
        </g>
        <g className="animate-leg-back">
          <line x1="197" y1="43" x2="203" y2="57" stroke="#ca8a04" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="217" y1="43" x2="225" y2="57" stroke="#ca8a04" strokeWidth="2.6" strokeLinecap="round" />
        </g>
        <ellipse cx="205" cy="38" rx="15" ry="7.5" fill="#b45309" />
        <path d="M215 36 L223 23" stroke="#b45309" strokeWidth="6.5" strokeLinecap="round" />
        <circle cx="225" cy="22" r="5" fill="#d97706" />
        <ellipse cx="230" cy="23" rx="4" ry="2.6" fill="#d97706" />
        {/* Antlers */}
        <path
          d="M223 17 L220 9 M223 12 L227 8"
          stroke="#fde68a"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="226" cy="21" r="1" fill="#0c0c12" />
        {/* Pulsing Rudolph Nose */}
        <circle cx="234" cy="23" r="3" fill="#ef4444" className="animate-twinkle" />
      </g>
    </svg>
  );
}

export function SantaSleighFlyby({
  enabled,
  triggerCount,
}: {
  enabled: boolean;
  triggerCount: number;
}) {
  const [flybyId, setFlybyId] = useState<number | null>(null);
  const [gifts, setGifts] = useState<GiftDrop[]>([]);
  const [bursts, setBursts] = useState<BurstEffect[]>([]);

  const isFlyingRef = useRef(false);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const prevTriggerRef = useRef(triggerCount);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      clearTimeout(id);
    }
    timersRef.current.clear();
  }, []);

  const launchFlyby = useCallback(() => {
    if (isFlyingRef.current) return;
    isFlyingRef.current = true;
    const currentFlyby = nextIdRef.current++;
    setFlybyId(currentFlyby);

    const spawnGift = (leftPercent: number, variant: "crimson" | "emerald") => {
      const giftId = nextIdRef.current++;
      setGifts((prev) => [...prev, { id: giftId, leftPercent, variant }]);
      scheduleTimeout(() => {
        setGifts((prev) => prev.filter((g) => g.id !== giftId));
      }, 10_200);
    };

    scheduleTimeout(() => spawnGift(28, "crimson"), 2600);
    scheduleTimeout(() => spawnGift(68, "emerald"), 6000);

    scheduleTimeout(() => {
      isFlyingRef.current = false;
      setFlybyId(null);
    }, 9800);
  }, [scheduleTimeout]);

  useEffect(() => {
    if (!enabled) {
      clearAllTimers();
      isFlyingRef.current = false;
      setFlybyId(null);
      setGifts([]);
      setBursts([]);
      return;
    }

    const initialTimer = scheduleTimeout(() => {
      launchFlyby();
    }, 2500);

    const interval = setInterval(() => {
      launchFlyby();
    }, 75_000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      clearAllTimers();
      isFlyingRef.current = false;
    };
  }, [enabled, launchFlyby, scheduleTimeout, clearAllTimers]);

  useEffect(() => {
    if (triggerCount > prevTriggerRef.current) {
      prevTriggerRef.current = triggerCount;
      if (enabled) {
        launchFlyby();
      }
    } else {
      prevTriggerRef.current = triggerCount;
    }
  }, [triggerCount, enabled, launchFlyby]);

  const handleGiftClick = (gift: GiftDrop, e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setGifts((prev) => prev.filter((g) => g.id !== gift.id));

    const burstId = nextIdRef.current++;
    const message = GIFT_MESSAGES[burstId % GIFT_MESSAGES.length];
    const particles: BurstParticle[] = Array.from({ length: 12 }, (_, idx) => {
      const angle = (idx / 12) * Math.PI * 2 + (idx % 2) * 0.2;
      const dist = 46 + (idx % 3) * 22;
      return {
        id: idx,
        tx: Math.round(Math.cos(angle) * dist),
        ty: Math.round(Math.sin(angle) * dist),
        rot: (idx % 2 === 0 ? 1 : -1) * (120 + idx * 25),
        color: BURST_COLORS[idx % BURST_COLORS.length],
        symbol: BURST_SYMBOLS[idx % BURST_SYMBOLS.length],
      };
    });

    setBursts((prev) => [
      ...prev,
      { id: burstId, x: e.clientX, y: e.clientY, message, particles },
    ]);

    scheduleTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 2000);
  };

  if (!enabled) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
      aria-hidden="true"
    >
      {/* Sleigh Flyby */}
      {flybyId !== null && (
        <div
          key={flybyId}
          className="animate-sleigh-fly absolute top-14 left-0 flex items-center"
        >
          {/* Trailing Stars & Music Notes */}
          <div className="relative w-24 h-16 -mr-3">
            {TRAIL_NOTES.map((note, idx) => (
              <span
                key={idx}
                className="animate-trail-drift absolute right-0 text-sm font-bold"
                style={{
                  color: note.color,
                  top: note.top,
                  animationDelay: note.delay,
                }}
              >
                {note.symbol}
              </span>
            ))}
          </div>
          <SleighSvg />
        </div>
      )}

      {/* Parachuted Interactive Gifts */}
      {gifts.map((gift) => (
        <div
          key={gift.id}
          className="animate-gift-fall absolute top-16"
          style={{ left: `${gift.leftPercent}%` }}
        >
          <button
            type="button"
            onClick={(e) => handleGiftClick(gift, e)}
            title="Attrapez le cadeau de Noël !"
            className="animate-gift-sway pointer-events-auto cursor-pointer hover:scale-110 active:scale-95 transition-transform focus:outline-none"
          >
            <ParachutedGiftSvg variant={gift.variant} />
          </button>
        </div>
      ))}

      {/* Click Burst Particles & Festive Message */}
      {bursts.map((burst) => (
        <div
          key={burst.id}
          className="fixed z-50 pointer-events-none"
          style={{ left: burst.x, top: burst.y }}
        >
          {burst.particles.map((p) => {
            const style = {
              "--tx": `${p.tx}px`,
              "--ty": `${p.ty}px`,
              "--rot": `${p.rot}deg`,
              color: p.color,
            } as CSSProperties;

            return p.symbol ? (
              <span
                key={p.id}
                className="animate-burst-particle absolute -translate-x-1/2 -translate-y-1/2 text-sm font-bold"
                style={style}
              >
                {p.symbol}
              </span>
            ) : (
              <span
                key={p.id}
                className="animate-burst-particle absolute -translate-x-1/2 -translate-y-1/2 size-2 rounded-sm"
                style={{ ...style, backgroundColor: p.color }}
              />
            );
          })}

          <div className="animate-gift-message absolute left-0 top-0 whitespace-nowrap rounded-full bg-[#13131d]/95 border border-amber-400/50 px-3 py-1 text-xs font-bold text-amber-300 shadow-lg">
            {burst.message}
          </div>
        </div>
      ))}
    </div>
  );
}
