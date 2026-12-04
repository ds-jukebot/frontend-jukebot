"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getEnvVar } from "@/config/constants";
import ApiService from "@/services/api.service";
import {
  BlindTestState,
  Channel,
  JamListener,
  Music,
  PermissionFlag,
  PlaybackState,
  Playlist,
  QueueItem,
  ReactionEventPayload,
  RolePermissionsConfig,
  UserGuildAccess,
  WSClientMessage,
  WSServerMessage,
} from "@jukebot/types";

const DEFAULT_PLAYBACK: PlaybackState = {
  currentItem: null,
  pause: true,
  positionMs: 0,
  durationMs: 0,
  updatedAt: Date.now(),
  volume: 100,
  repeatMode: "off",
  mysteryMode: false,
  activeFx: "none",
  voiceChannelId: null,
  skipVoterIds: [],
  requiredSkipVotes: 1,
};

const DEFAULT_BLIND_TEST: BlindTestState = {
  status: "idle",
  round: 0,
  totalRounds: 5,
  snippetDurationSec: 20,
  roundEndsAt: null,
  hint: null,
  revealedMusic: null,
  roundWinners: [],
  scores: [],
};

const RECONNECT_DELAYS_MS = [600, 1200, 2500, 4000];

export interface JamSessionState {
  connected: boolean;
  connectionError: string | null;
  accessDenied: boolean;
  playback: PlaybackState;
  queue: QueueItem[];
  history: QueueItem[];
  listeners: JamListener[];
  channels: Channel[];
  library: Music[];
  playlists: Playlist[];
  blindTest: BlindTestState;
  access: UserGuildAccess | null;
  permissionsConfig: RolePermissionsConfig | null;
  reactions: ReactionEventPayload[];
}

export function useJamSocket(guildId: string, enabled: boolean) {
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<NodeJS.Timeout | undefined>(undefined);
  const pingTimerRef = useRef<NodeJS.Timeout | undefined>(undefined);
  const pongTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);
  const retryCountRef = useRef(0);
  const [reconnectTick, setReconnectTick] = useState(0);

  const [state, setState] = useState<JamSessionState>({
    connected: false,
    connectionError: null,
    accessDenied: false,
    playback: DEFAULT_PLAYBACK,
    queue: [],
    history: [],
    listeners: [],
    channels: [],
    library: [],
    playlists: [],
    blindTest: DEFAULT_BLIND_TEST,
    access: null,
    permissionsConfig: null,
    reactions: [],
  });

  useEffect(() => {
    if (!enabled || !guildId) return;

    let cancelled = false;
    let activeSocket: WebSocket | null = null;

    const clearHeartbeats = () => {
      if (pingTimerRef.current) {
        clearInterval(pingTimerRef.current);
        pingTimerRef.current = undefined;
      }
      if (pongTimeoutRef.current) {
        clearTimeout(pongTimeoutRef.current);
        pongTimeoutRef.current = undefined;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled || reconnectTimerRef.current) return;
      const idx = Math.min(retryCountRef.current, RECONNECT_DELAYS_MS.length - 1);
      const delay = RECONNECT_DELAYS_MS[idx];
      retryCountRef.current += 1;
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = undefined;
        setReconnectTick((t) => t + 1);
      }, delay);
    };

    async function connect() {
      try {
        const ticketRes = await ApiService.getWsTicket();
        if (cancelled) return;

        const baseWs = getEnvVar("NEXT_PUBLIC_WS_URL");
        const wsUrl = `${baseWs}/${guildId}?ticket=${encodeURIComponent(ticketRes.data.ticket)}`;

        activeSocket = new WebSocket(wsUrl);
        socketRef.current = activeSocket;

        activeSocket.onopen = () => {
          if (cancelled) return;
          retryCountRef.current = 0;
          setState((prev) => ({
            ...prev,
            connected: true,
            connectionError: null,
            accessDenied: false,
          }));

          clearHeartbeats();
          pingTimerRef.current = setInterval(() => {
            if (!activeSocket || activeSocket.readyState !== WebSocket.OPEN) {
              return;
            }
            try {
              activeSocket.send(
                JSON.stringify({ type: "ping", payload: { ts: Date.now() } }),
              );
              if (pongTimeoutRef.current) clearTimeout(pongTimeoutRef.current);
              pongTimeoutRef.current = setTimeout(() => {
                if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
                  activeSocket.close();
                }
              }, 10_000);
            } catch {
              // Socket closing
            }
          }, 20_000);
        };

        activeSocket.onmessage = (evt) => {
          if (cancelled) return;
          try {
            const msg = JSON.parse(String(evt.data)) as WSServerMessage;
            switch (msg.type) {
              case "pong":
                if (pongTimeoutRef.current) {
                  clearTimeout(pongTimeoutRef.current);
                  pongTimeoutRef.current = undefined;
                }
                break;

              case "initial_state":
                setState((prev) => ({
                  ...prev,
                  playback: msg.payload.playback,
                  queue: msg.payload.queue,
                  history: msg.payload.history ?? [],
                  listeners: msg.payload.listeners,
                  blindTest: msg.payload.blindTest,
                  channels: msg.payload.channels ?? prev.channels,
                  library: msg.payload.library ?? prev.library,
                  playlists: msg.payload.playlists ?? prev.playlists,
                  access: msg.payload.access ?? prev.access,
                  permissionsConfig:
                    msg.payload.permissionsConfig ?? prev.permissionsConfig,
                }));
                break;

              case "channels_updated":
                setState((prev) => ({
                  ...prev,
                  channels: msg.payload.channels,
                }));
                break;

              case "playback_updated":
                setState((prev) => ({
                  ...prev,
                  playback: msg.payload.playback,
                }));
                break;

              case "queue_updated":
                setState((prev) => ({
                  ...prev,
                  queue: msg.payload.queue,
                  history: msg.payload.history ?? prev.history,
                  playback:
                    msg.payload.currentItem !== undefined
                      ? {
                          ...prev.playback,
                          currentItem: msg.payload.currentItem,
                        }
                      : prev.playback,
                }));
                break;

              case "update_vc":
                setState((prev) => ({
                  ...prev,
                  playback: {
                    ...prev.playback,
                    voiceChannelId: msg.payload.channelId,
                  },
                }));
                break;

              case "pause_state_updated":
                setState((prev) => ({
                  ...prev,
                  playback: { ...prev.playback, pause: msg.payload.pause },
                }));
                break;

              case "listeners_updated":
                setState((prev) => ({
                  ...prev,
                  listeners: msg.payload.listeners,
                }));
                break;

              case "music_added":
                setState((prev) => {
                  const exists = prev.library.some(
                    (m) => m.hash === msg.payload.music.hash,
                  );
                  if (exists) return prev;
                  return {
                    ...prev,
                    library: [msg.payload.music, ...prev.library],
                  };
                });
                break;

              case "music_updated":
                setState((prev) => ({
                  ...prev,
                  library: prev.library.map((m) =>
                    m.hash === msg.payload.music.hash ? msg.payload.music : m,
                  ),
                }));
                break;

              case "music_removed":
                setState((prev) => ({
                  ...prev,
                  library: prev.library.filter(
                    (m) => m.hash !== msg.payload.hash,
                  ),
                }));
                break;

              case "flames_updated":
                setState((prev) => ({
                  ...prev,
                  library: prev.library.map((m) =>
                    m.hash === msg.payload.hash
                      ? { ...m, flamesCount: msg.payload.flamesCount }
                      : m,
                  ),
                  playback:
                    prev.playback.currentItem?.music.hash === msg.payload.hash
                      ? {
                          ...prev.playback,
                          currentItem: {
                            ...prev.playback.currentItem,
                            music: {
                              ...prev.playback.currentItem.music,
                              flamesCount: msg.payload.flamesCount,
                            },
                          },
                        }
                      : prev.playback,
                }));
                break;

              case "playlists_updated":
                setState((prev) => ({
                  ...prev,
                  playlists: msg.payload.playlists,
                }));
                break;

              case "reaction_broadcast":
                setState((prev) => ({
                  ...prev,
                  reactions: [...prev.reactions.slice(-18), msg.payload],
                }));
                setTimeout(() => {
                  setState((prev) => ({
                    ...prev,
                    reactions: prev.reactions.filter(
                      (r) => r.id !== msg.payload.id,
                    ),
                  }));
                }, 2700);
                break;

              case "blindtest_updated":
                setState((prev) => ({
                  ...prev,
                  blindTest: msg.payload.blindTest,
                }));
                break;

              case "permissions_updated":
                setState((prev) => ({
                  ...prev,
                  permissionsConfig: msg.payload.config,
                }));
                void ApiService.getGuildAccess(guildId)
                  .then((res) => {
                    setState((prev) => ({
                      ...prev,
                      access: res.data.access,
                      permissionsConfig: res.data.config,
                    }));
                  })
                  .catch(() => undefined);
                break;

              case "toast_event": {
                const { level, title, description } = msg.payload;
                if (level === "success") toast.success(title, { description });
                else if (level === "warning")
                  toast.warning(title, { description });
                else if (level === "error") toast.error(title, { description });
                else toast.info(title, { description });
                break;
              }

              case "error":
                if (
                  msg.payload.code === "FORBIDDEN" ||
                  msg.payload.code === "UNAUTHORIZED"
                ) {
                  toast.error(msg.payload.message);
                  if (msg.payload.message.includes("JOIN_JAM")) {
                    setState((prev) => ({
                      ...prev,
                      accessDenied: true,
                      connectionError: msg.payload.message,
                    }));
                  }
                } else {
                  toast.error(msg.payload.message, {
                    description:
                      typeof msg.payload.details === "string"
                        ? msg.payload.details
                        : undefined,
                  });
                }
                break;
            }
          } catch (err) {
            console.error("WS message parse error:", err);
          }
        };

        activeSocket.onclose = () => {
          if (cancelled) return;
          clearHeartbeats();
          setState((prev) => ({ ...prev, connected: false }));
          scheduleReconnect();
        };

        activeSocket.onerror = () => {
          if (cancelled) return;
          clearHeartbeats();
          setState((prev) => ({
            ...prev,
            connected: false,
            connectionError: "Connexion temps réel interrompue.",
          }));
        };
      } catch {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          connected: false,
          connectionError: "Impossible de joindre le serveur Jukebot.",
        }));
        scheduleReconnect();
      }
    }

    const triggerImmediateReconnect = () => {
      if (cancelled) return;
      const sock = socketRef.current;
      if (!sock || sock.readyState === WebSocket.CLOSED) {
        if (reconnectTimerRef.current) {
          clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = undefined;
        }
        retryCountRef.current = 0;
        setReconnectTick((t) => t + 1);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerImmediateReconnect();
      }
    };

    window.addEventListener("online", triggerImmediateReconnect);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    void connect();

    return () => {
      cancelled = true;
      clearHeartbeats();
      window.removeEventListener("online", triggerImmediateReconnect);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = undefined;
      }
      activeSocket?.close();
      socketRef.current = null;
    };
  }, [guildId, enabled, reconnectTick]);

  const send = useCallback((msg: WSClientMessage) => {
    const sock = socketRef.current;
    if (!sock || sock.readyState !== WebSocket.OPEN) {
      toast.error("Connexion WebSocket en cours de reconnexion...");
      return;
    }

    // Optimistic local state updates for instant, snappy UI responsiveness
    switch (msg.type) {
      case "pause_state_updated":
        setState((prev) => ({
          ...prev,
          playback: {
            ...prev.playback,
            pause: msg.payload.pause,
            updatedAt: Date.now(),
          },
        }));
        break;
      case "update_vc":
        setState((prev) => ({
          ...prev,
          playback: {
            ...prev.playback,
            voiceChannelId: msg.payload.channelId ?? null,
          },
        }));
        break;
      case "reorder_queue":
        setState((prev) => {
          const map = new Map(prev.queue.map((item) => [item.id, item]));
          const nextQueue: QueueItem[] = [];
          for (const id of msg.payload.itemIds) {
            const found = map.get(id);
            if (found) {
              nextQueue.push(found);
              map.delete(id);
            }
          }
          for (const leftover of map.values()) {
            nextQueue.push(leftover);
          }
          return { ...prev, queue: nextQueue };
        });
        break;
      case "remove_from_queue":
        setState((prev) => ({
          ...prev,
          queue: prev.queue.filter((item) => item.id !== msg.payload.itemId),
        }));
        break;
      case "set_repeat_mode":
        setState((prev) => ({
          ...prev,
          playback: { ...prev.playback, repeatMode: msg.payload.repeatMode },
        }));
        break;
      case "set_mystery_mode":
        setState((prev) => ({
          ...prev,
          playback: { ...prev.playback, mysteryMode: msg.payload.enabled },
        }));
        break;
      case "set_audio_fx":
        setState((prev) => ({
          ...prev,
          playback: { ...prev.playback, activeFx: msg.payload.preset },
        }));
        break;
      case "seek_audio":
        setState((prev) => ({
          ...prev,
          playback: {
            ...prev.playback,
            positionMs: msg.payload.positionMs,
            updatedAt: Date.now(),
          },
        }));
        break;
    }

    sock.send(JSON.stringify(msg));
  }, []);

  const hasPermission = useCallback(
    (flag: PermissionFlag): boolean => {
      if (!state.access) return false;
      if (state.access.isOwner || state.access.isAdmin) return true;
      return state.access.permissions.includes(flag);
    },
    [state.access],
  );

  const reconnectNow = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = undefined;
    }
    retryCountRef.current = 0;
    setReconnectTick((t) => t + 1);
  }, []);

  return {
    ...state,
    send,
    hasPermission,
    reconnectNow,
  };
}
