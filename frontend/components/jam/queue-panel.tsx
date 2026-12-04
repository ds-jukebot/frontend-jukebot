"use client";

import { useState } from "react";
import {
  closestCenter,
  DndContext,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Dices,
  Disc3,
  EyeOff,
  GripVertical,
  History,
  ListMusic,
  Shuffle,
  SkipForward,
  Trash2,
  X,
} from "lucide-react";
import {
  PlaybackState,
  QueueItem,
  REACTION_EMOJIS,
  ReactionEmoji,
} from "@jukebot/types";
import { formatDurationSeconds, getDisplayName } from "@/lib/discord";
import { DiscordAvatar } from "@/components/ui/discord-avatar";
import { SantaHatIcon } from "@/components/seasonal/christmas-decor";
import { Button } from "@/components/ui/button";

interface SortableQueueRowProps {
  item: QueueItem;
  index: number;
  canOrganize: boolean;
  onRemove: (itemId: string) => void;
}

function SortableQueueRow({
  item,
  index,
  canOrganize,
  onRemove,
}: SortableQueueRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: !canOrganize });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`animate-queue-in rounded-xl border border-white/10 bg-[#0e0e16] hover:border-violet-500/35 transition-colors p-2.5 flex items-center gap-2.5 ${
        isDragging ? "opacity-65 ring-2 ring-violet-500 z-10 bg-[#191927]" : ""
      }`}
    >
      {canOrganize ? (
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="text-muted-foreground hover:text-white cursor-grab active:cursor-grabbing shrink-0"
          aria-label="Réordonner"
        >
          <GripVertical className="size-4" />
        </button>
      ) : (
        <span className="text-xs text-muted-foreground w-4 text-center shrink-0">
          {index + 1}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">
          {item.masked ? "??? — Piste Mystère" : item.music.name}
        </p>
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="truncate">
            {item.masked ? "DJ Mystère" : item.music.author}
          </span>
          {!item.masked && item.addedBy && (
            <>
              <span>•</span>
              <span className="truncate">
                par {getDisplayName(item.addedBy)}
              </span>
            </>
          )}
        </div>
      </div>

      <span className="text-[11px] text-muted-foreground shrink-0">
        {item.masked ? "--:--" : formatDurationSeconds(item.music.duration)}
      </span>

      {canOrganize && (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={() => onRemove(item.id)}
          className="size-7 text-muted-foreground hover:text-destructive active:scale-90 transition-transform shrink-0"
        >
          <X className="size-3.5" />
        </Button>
      )}
    </div>
  );
}

interface QueuePanelProps {
  playback: PlaybackState;
  queue: QueueItem[];
  history: QueueItem[];
  currentUserId?: string;
  canOrganize: boolean;
  canAddQueue: boolean;
  christmasEnabled: boolean;
  onReorder: (itemIds: string[]) => void;
  onRemove: (itemId: string) => void;
  onShuffle: () => void;
  onClear: () => void;
  onToggleMystery: (enabled: boolean) => void;
  onTriggerChaos: () => void;
  onVoteSkip: () => void;
  onSendReaction: (emoji: ReactionEmoji) => void;
}

export function QueuePanel({
  playback,
  queue,
  history,
  currentUserId,
  canOrganize,
  canAddQueue,
  christmasEnabled,
  onReorder,
  onRemove,
  onShuffle,
  onClear,
  onToggleMystery,
  onTriggerChaos,
  onVoteSkip,
  onSendReaction,
}: QueuePanelProps) {
  const [tab, setTab] = useState<"queue" | "history">("queue");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = queue.findIndex((i) => i.id === active.id);
    const newIndex = queue.findIndex((i) => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const next = arrayMove(queue, oldIndex, newIndex);
    onReorder(next.map((i) => i.id));
  };

  const currentItem = playback.currentItem;
  const hasVotedSkip = currentUserId
    ? playback.skipVoterIds.includes(currentUserId)
    : false;

  return (
    <aside className="w-full lg:w-96 shrink-0 flex flex-col rounded-2xl border border-white/10 bg-[#13131d] overflow-hidden">
      {/* Now Playing Showcase */}
      <div
        className={`p-4 border-b border-white/10 bg-[#171725] space-y-3 transition-colors ${
          currentItem && !playback.pause ? "animate-playing-glow" : ""
        }`}
      >
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="uppercase tracking-wider font-semibold text-violet-400">
            En cours dans le Jam
          </span>
          {currentItem && !playback.pause && (
            <div className="flex items-end gap-0.5 h-3.5">
              <span className="w-1 bg-violet-400 rounded-full h-full eq-bar-1 origin-bottom" />
              <span className="w-1 bg-violet-400 rounded-full h-full eq-bar-2 origin-bottom" />
              <span className="w-1 bg-violet-400 rounded-full h-full eq-bar-3 origin-bottom" />
              <span className="w-1 bg-violet-400 rounded-full h-full eq-bar-4 origin-bottom" />
            </div>
          )}
        </div>

        {currentItem ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="relative size-14 rounded-xl shrink-0 bg-violet-600/20 border border-violet-500/35 text-violet-300 flex items-center justify-center">
                <Disc3
                  className={`size-7 ${!playback.pause ? "animate-spin [animation-duration:4s]" : ""}`}
                />
                {christmasEnabled && (
                  <SantaHatIcon className="absolute -top-3 -right-2 w-7 h-5 pointer-events-none" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold truncate">{currentItem.music.name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {currentItem.music.author}
                </p>
                {currentItem.addedBy && (
                  <div className="flex items-center gap-1.5 mt-1 text-[11px] text-white/75">
                    <DiscordAvatar user={currentItem.addedBy} size={16} />
                    <span className="truncate">
                      Ajouté par {getDisplayName(currentItem.addedBy)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Vibe Meter + Vote Skip */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1">
                {REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onSendReaction(emoji)}
                    className="size-7 rounded-full bg-white/5 hover:bg-violet-600/25 hover:scale-125 active:scale-90 transition-all duration-150 flex items-center justify-center text-sm"
                    title={`Réagir ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <Button
                type="button"
                size="sm"
                variant={hasVotedSkip ? "secondary" : "outline"}
                disabled={hasVotedSkip}
                onClick={onVoteSkip}
                className="h-8 gap-1.5 text-xs border-white/15 active:scale-95 transition-transform"
                title="Voter pour passer ce morceau"
              >
                <SkipForward className="size-3.5" />
                Skip {playback.skipVoterIds.length}/{playback.requiredSkipVotes}
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-muted-foreground">
            Aucune piste en lecture. Cliquez sur un titre à gauche pour lancer le
            Jam !
          </div>
        )}
      </div>

      {/* Queue Controls & Tabs */}
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={tab === "queue" ? "secondary" : "ghost"}
            onClick={() => setTab("queue")}
            className="h-7 px-2.5 text-xs gap-1 active:scale-95 transition-transform"
          >
            <ListMusic className="size-3.5" />
            File ({queue.length})
          </Button>
          <Button
            size="sm"
            variant={tab === "history" ? "secondary" : "ghost"}
            onClick={() => setTab("history")}
            className="h-7 px-2.5 text-xs gap-1 active:scale-95 transition-transform"
          >
            <History className="size-3.5" />
            Historique
          </Button>
        </div>

        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant={playback.mysteryMode ? "default" : "ghost"}
            disabled={!canOrganize}
            onClick={() => onToggleMystery(!playback.mysteryMode)}
            title="Mode Queue Mystère (masquer les prochains titres)"
            className="size-7 active:scale-90 transition-transform"
          >
            <EyeOff className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={!canAddQueue}
            onClick={onTriggerChaos}
            title="Mode Chaos (injecter 5 sons oubliés)"
            className="size-7 text-violet-400 active:scale-90 transition-transform"
          >
            <Dices className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={!canOrganize || queue.length < 2}
            onClick={onShuffle}
            title="Mélanger la file"
            className="size-7 active:scale-90 transition-transform"
          >
            <Shuffle className="size-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={!canOrganize || (queue.length === 0 && !currentItem)}
            onClick={onClear}
            title="Vider la file"
            className="size-7 text-destructive active:scale-90 transition-transform"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Queue / History List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tab === "queue" ? (
          queue.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-8">
              La file d’attente est vide.
            </p>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={queue.map((i) => i.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2">
                  {queue.map((item, idx) => (
                    <SortableQueueRow
                      key={item.id}
                      item={item}
                      index={idx}
                      canOrganize={canOrganize}
                      onRemove={onRemove}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )
        ) : history.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-8">
            Aucun historique dans cette session.
          </p>
        ) : (
          history.map((item, idx) => (
            <div
              key={`${item.id}-${idx}`}
              className="rounded-xl border border-white/10 bg-[#0e0e16] p-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{item.music.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {item.music.author}
                </p>
              </div>
              <span className="text-[11px] text-muted-foreground shrink-0">
                {formatDurationSeconds(item.music.duration)}
              </span>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
