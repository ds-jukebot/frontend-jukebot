"use client";

import { useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  Check,
  Flame,
  Headphones,
  ListMusic,
  ListPlus,
  Loader2,
  MoreVertical,
  Music2,
  Pause,
  Pen,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import ApiService from "@/services/api.service";
import { formatDurationSeconds, getDisplayName } from "@/lib/discord";
import { DiscordAvatar } from "@/components/ui/discord-avatar";
import { AddMusicModal } from "@/components/jam/add-music-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Music, Playlist } from "@jukebot/types";

const AUDIO_EXT_REGEX = /\.(mp3|wav|ogg|opus|flac|m4a|aac|webm)$/i;

interface LibraryPanelProps {
  guildId: string;
  library: Music[];
  playlists: Playlist[];
  canAddQueue: boolean;
  canUpload: boolean;
  canOrganizeQueue: boolean;
  canPlaybackControl: boolean;
  canManageLibrary: boolean;
  previewHash: string | null;
  onTogglePreview: (hash: string) => void;
  onAddToQueue: (hash: string) => void;
  onPlayNext: (hash: string) => void;
  onPlayImmediately: (hash: string) => void;
}

export function LibraryPanel({
  guildId,
  library,
  playlists,
  canAddQueue,
  canUpload,
  canOrganizeQueue,
  canPlaybackControl,
  canManageLibrary,
  previewHash,
  onTogglePreview,
  onAddToQueue,
  onPlayNext,
  onPlayImmediately,
}: LibraryPanelProps) {
  const [activeTab, setActiveTab] = useState<"tracks" | "playlists">("tracks");
  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"recent" | "plays" | "flames" | "alpha">(
    "recent",
  );
  const [uploadOpen, setUploadOpen] = useState(false);

  // Direct drag & drop upload state
  const dragCounterRef = useRef(0);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [quickUploadStatus, setQuickUploadStatus] = useState<{
    currentName: string;
    currentIdx: number;
    total: number;
    progress: number;
  } | null>(null);

  // Micro-interaction animation states
  const [justAddedHash, setJustAddedHash] = useState<string | null>(null);
  const [poppingFlameHash, setPoppingFlameHash] = useState<string | null>(null);

  const [editingTrack, setEditingTrack] = useState<Music | null>(null);
  const [editName, setEditName] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editIsSfx, setEditIsSfx] = useState(false);

  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState("");
  const [selectedHashesForPlaylist, setSelectedHashesForPlaylist] = useState<
    string[]
  >([]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const m of library) {
      for (const t of m.tags ?? []) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [library]);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = library.filter((m) => {
      if (selectedTag !== "all" && !(m.tags ?? []).includes(selectedTag)) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.author.toLowerCase().includes(q) ||
        (m.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "plays") return b.playCount - a.playCount;
      if (sortBy === "flames") return b.flamesCount - a.flamesCount;
      if (sortBy === "alpha") return a.name.localeCompare(b.name);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [library, search, selectedTag, sortBy]);

  const handleQuickAdd = (hash: string) => {
    onAddToQueue(hash);
    setJustAddedHash(hash);
    setTimeout(() => {
      setJustAddedHash((prev) => (prev === hash ? null : prev));
    }, 900);
  };

  const handleDirectFileDrop = async (fileList: FileList) => {
    if (!canUpload) {
      toast.error("Permission UPLOAD_MUSIC requise pour importer.");
      return;
    }

    const audioFiles = Array.from(fileList).filter(
      (f) => f.type.startsWith("audio") || AUDIO_EXT_REGEX.test(f.name),
    );
    if (audioFiles.length === 0) {
      toast.error("Aucun fichier audio valide détecté.");
      return;
    }

    let uploadedCount = 0;
    for (let i = 0; i < audioFiles.length; i++) {
      const file = audioFiles[i];
      setQuickUploadStatus({
        currentName: file.name,
        currentIdx: i + 1,
        total: audioFiles.length,
        progress: 5,
      });

      try {
        const buffer = await file.arrayBuffer();
        await ApiService.uploadMusic(
          guildId,
          file.name,
          file.type || "audio/mpeg",
          buffer,
          {
            onProgress: (percent) => {
              setQuickUploadStatus((prev) =>
                prev ? { ...prev, progress: percent } : null,
              );
            },
          },
        );
        uploadedCount += 1;
      } catch (err) {
        const msg = axios.isAxiosError(err)
          ? err.response?.data?.err_message || err.message
          : "Erreur inconnue";
        toast.error(`Échec import : ${file.name}`, { description: msg });
      }
    }

    setQuickUploadStatus(null);
    if (uploadedCount > 0) {
      toast.success(
        `${uploadedCount} fichier${uploadedCount > 1 ? "s" : ""} ajouté${uploadedCount > 1 ? "s" : ""} à la bibliothèque !`,
      );
    }
  };

  const openEdit = (track: Music) => {
    setEditingTrack(track);
    setEditName(track.name);
    setEditAuthor(track.author);
    setEditTags((track.tags ?? []).join(", "));
    setEditIsSfx(track.isSfx);
  };

  const handleSaveTrackEdit = async () => {
    if (!editingTrack) return;
    try {
      await ApiService.updateMusic(guildId, editingTrack.hash, {
        name: editName.trim() || editingTrack.name,
        author: editAuthor.trim() || editingTrack.author,
        tags: editTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        isSfx: editIsSfx,
      });
      toast.success("Piste mise à jour");
      setEditingTrack(null);
    } catch {
      toast.error("Impossible de mettre à jour la piste");
    }
  };

  const handleDeleteTrack = async (track: Music) => {
    try {
      await ApiService.deleteMusic(guildId, track.hash);
      toast.success("Piste supprimée");
    } catch {
      toast.error("Impossible de supprimer la piste");
    }
  };

  const handleToggleFlame = async (hash: string) => {
    setPoppingFlameHash(hash);
    setTimeout(() => {
      setPoppingFlameHash((prev) => (prev === hash ? null : prev));
    }, 350);
    try {
      await ApiService.toggleFlame(guildId, hash);
    } catch {
      toast.error("Impossible d'envoyer une flamme");
    }
  };

  const handleCreatePlaylist = async () => {
    if (!newPlaylistName.trim()) return;
    try {
      await ApiService.createPlaylist(guildId, {
        name: newPlaylistName.trim(),
        description: newPlaylistDesc.trim(),
        trackHashes: selectedHashesForPlaylist,
      });
      toast.success("Playlist créée !");
      setPlaylistModalOpen(false);
      setNewPlaylistName("");
      setNewPlaylistDesc("");
      setSelectedHashesForPlaylist([]);
    } catch {
      toast.error("Impossible de créer la playlist");
    }
  };

  const handleEnqueuePlaylist = async (playlist: Playlist) => {
    try {
      const res = await ApiService.enqueuePlaylist(guildId, playlist.id);
      toast.success(`${res.data.added} titres ajoutés à la file`);
    } catch {
      toast.error("Impossible d'ajouter la playlist");
    }
  };

  const handleDeletePlaylist = async (playlistId: string) => {
    try {
      await ApiService.deletePlaylist(guildId, playlistId);
      toast.success("Playlist supprimée");
    } catch {
      toast.error("Impossible de supprimer la playlist");
    }
  };

  const isAnyModalOpen = uploadOpen || Boolean(editingTrack) || playlistModalOpen;

  return (
    <>
    <section
      onDragEnter={(e) => {
        if (!canUpload || isAnyModalOpen || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        dragCounterRef.current += 1;
        setIsDraggingOver(true);
      }}
      onDragOver={(e) => {
        if (!canUpload || isAnyModalOpen || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!canUpload || isAnyModalOpen) return;
        e.preventDefault();
        dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
        if (dragCounterRef.current === 0) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={(e) => {
        if (!canUpload || isAnyModalOpen) return;
        e.preventDefault();
        dragCounterRef.current = 0;
        setIsDraggingOver(false);
        if (e.dataTransfer.files.length > 0) {
          void handleDirectFileDrop(e.dataTransfer.files);
        }
      }}
      className="relative flex-1 min-w-0 flex flex-col rounded-2xl border border-white/10 bg-[#13131d] overflow-hidden"
    >
      {/* Direct Drag & Drop Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-0 z-30 bg-[#0c0c12]/90 border-2 border-dashed border-primary rounded-2xl flex flex-col items-center justify-center gap-3 pointer-events-none animate-pop">
          <div className="size-16 rounded-2xl bg-primary/20 border border-primary/40 flex items-center justify-center text-primary-soft">
            <Upload className="size-8" />
          </div>
          <p className="text-lg font-bold text-white">
            Déposez vos fichiers audio ici
          </p>
          <p className="text-sm text-primary-soft">
            Importation rapide directe dans la bibliothèque
          </p>
        </div>
      )}

      <div className="p-4 border-b border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={activeTab === "tracks" ? "default" : "ghost"}
              onClick={() => setActiveTab("tracks")}
              className="gap-1.5 active:scale-95 transition-transform"
            >
              <Music2 className="size-3.5" />
              Bibliothèque ({library.length})
            </Button>
            <Button
              size="sm"
              variant={activeTab === "playlists" ? "default" : "ghost"}
              onClick={() => setActiveTab("playlists")}
              className="gap-1.5 active:scale-95 transition-transform"
            >
              <ListMusic className="size-3.5" />
              Playlists ({playlists.length})
            </Button>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === "playlists" ? (
              <Button
                size="sm"
                disabled={!canUpload}
                onClick={() => setPlaylistModalOpen(true)}
                className="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground active:scale-95 transition-transform"
              >
                <Plus className="size-4" />
                Nouvelle playlist
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={!canUpload}
                onClick={() => {
                  dragCounterRef.current = 0;
                  setIsDraggingOver(false);
                  setUploadOpen(true);
                }}
                className="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground active:scale-95 transition-transform"
              >
                <Upload className="size-3.5" />
                Importer
              </Button>
            )}
          </div>
        </div>

        {/* Inline Direct Drop Upload Banner */}
        {quickUploadStatus && (
          <div className="rounded-xl border border-primary/35 bg-primary/15 px-3.5 py-2.5 space-y-1.5 animate-queue-in">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-medium text-primary-soft truncate">
                <Loader2 className="size-3.5 animate-spin shrink-0" />
                Import ({quickUploadStatus.currentIdx}/{quickUploadStatus.total}
                ) : {quickUploadStatus.currentName}
              </span>
              <span className="text-primary-soft tabular-nums shrink-0">
                {quickUploadStatus.progress}%
              </span>
            </div>
            <Progress value={quickUploadStatus.progress} className="h-1.5" />
          </div>
        )}

        {activeTab === "tracks" && (
          <>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un titre, artiste, tag..."
                  className="pl-9 bg-[#0e0e16] border-white/10"
                />
              </div>
              <Select
                value={sortBy}
                onValueChange={(v) =>
                  setSortBy(v as "recent" | "plays" | "flames" | "alpha")
                }
              >
                <SelectTrigger className="w-full sm:w-44 bg-[#0e0e16] border-white/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Plus récents</SelectItem>
                  <SelectItem value="plays">Plus écoutés</SelectItem>
                  <SelectItem value="flames">Plus enflammés</SelectItem>
                  <SelectItem value="alpha">Alphabétique</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {allTags.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedTag("all")}
                  className={`px-2.5 py-1 rounded-full text-xs shrink-0 transition-all active:scale-95 ${
                    selectedTag === "all"
                      ? "bg-primary text-primary-foreground"
                      : "bg-white/5 text-muted-foreground hover:bg-white/10"
                  }`}
                >
                  Tous
                </button>
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`px-2.5 py-1 rounded-full text-xs shrink-0 transition-all active:scale-95 ${
                      selectedTag === tag
                        ? "bg-primary text-primary-foreground"
                        : "bg-white/5 text-muted-foreground hover:bg-white/10"
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "tracks" ? (
          filteredTracks.length === 0 ? (
            <div className="h-full min-h-48 flex flex-col items-center justify-center text-center text-muted-foreground gap-2">
              <p className="text-sm">
                {library.length === 0
                  ? "Aucune musique dans ce serveur. Glissez vos fichiers ici pour commencer !"
                  : "Aucune piste ne correspond à votre filtre."}
              </p>
              {canUpload && library.length === 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setUploadOpen(true)}
                >
                  Importer la première musique
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
              {filteredTracks.map((track) => {
                const isPreviewing = previewHash === track.hash;
                const isJustAdded = justAddedHash === track.hash;
                const isPoppingFlame = poppingFlameHash === track.hash;
                return (
                  <div
                    key={track.hash}
                    className={`group rounded-xl border bg-[#0e0e16] hover:bg-[#191927] hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-150 p-3 flex items-center gap-3 ${
                      isJustAdded
                        ? "border-primary ring-1 ring-primary/40"
                        : "border-white/10 hover:border-primary/40"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!canAddQueue}
                      onClick={() => handleQuickAdd(track.hash)}
                      title={
                        canAddQueue
                          ? "Ajouter à la file"
                          : "Permission ADD_TO_QUEUE requise"
                      }
                      className={`size-12 rounded-lg shrink-0 flex items-center justify-center border transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-90 ${
                        isJustAdded
                          ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 animate-pop"
                          : "bg-primary/20 border-primary/30 text-primary-soft group-hover:bg-primary group-hover:text-primary-foreground"
                      }`}
                    >
                      {isJustAdded ? (
                        <Check className="size-5" />
                      ) : (
                        <Plus className="size-5 group-hover:scale-110 transition-transform" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold truncate">
                          {track.name}
                        </p>
                        {track.isSfx && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/20 text-primary-soft border border-primary/30 shrink-0">
                            SFX
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                        <span className="truncate">{track.author}</span>
                        <span>•</span>
                        <span className="shrink-0">
                          {formatDurationSeconds(track.duration)}
                        </span>
                        {track.uploadedBy && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 truncate">
                              <DiscordAvatar
                                user={track.uploadedBy}
                                size={14}
                              />
                              <span className="truncate">
                                {getDisplayName(track.uploadedBy)}
                              </span>
                            </span>
                          </>
                        )}
                      </div>
                      {(track.tags ?? []).length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {track.tags.slice(0, 4).map((t) => (
                            <span
                              key={t}
                              className="text-[10px] px-1.5 py-0.2 rounded bg-white/5 text-white/70"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => onTogglePreview(track.hash)}
                        title="Pré-écouter dans le navigateur"
                        className={`size-8 active:scale-90 transition-transform ${isPreviewing ? "text-emerald-400 bg-emerald-500/15" : "text-muted-foreground"}`}
                      >
                        {isPreviewing ? (
                          <Pause className="size-3.5" />
                        ) : (
                          <Headphones className="size-3.5" />
                        )}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleToggleFlame(track.hash)}
                        title="Envoyer une flamme"
                        className={`h-8 px-2 gap-1 text-xs text-orange-300 hover:bg-orange-500/15 active:scale-90 transition-transform ${
                          isPoppingFlame ? "animate-pop" : ""
                        }`}
                      >
                        <Flame className="size-3.5" />
                        {track.flamesCount}
                      </Button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 text-muted-foreground"
                          >
                            <MoreVertical className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            disabled={!canAddQueue}
                            onClick={() => handleQuickAdd(track.hash)}
                          >
                            <Plus className="size-4 mr-2" />
                            Ajouter à la file
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={!canOrganizeQueue}
                            onClick={() => onPlayNext(track.hash)}
                          >
                            <ListPlus className="size-4 mr-2" />
                            Lire ensuite
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            disabled={!canPlaybackControl}
                            onClick={() => onPlayImmediately(track.hash)}
                          >
                            <Play className="size-4 mr-2" />
                            Jouer maintenant
                          </DropdownMenuItem>
                          {canManageLibrary && (
                            <>
                              <DropdownMenuItem onClick={() => openEdit(track)}>
                                <Pen className="size-4 mr-2" />
                                Modifier
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => void handleDeleteTrack(track)}
                              >
                                <Trash2 className="size-4 mr-2" />
                                Supprimer
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : playlists.length === 0 ? (
          <div className="h-full min-h-48 flex flex-col items-center justify-center text-center text-muted-foreground gap-2">
            <p className="text-sm">Aucune playlist enregistrée sur ce serveur.</p>
            {canUpload && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPlaylistModalOpen(true)}
              >
                Créer une playlist
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className="rounded-xl border border-white/10 bg-[#0e0e16] hover:border-primary/40 transition-colors p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-semibold">{pl.name}</h4>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {pl.trackHashes.length} titres
                    </span>
                  </div>
                  {pl.description && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {pl.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <Button
                    size="sm"
                    disabled={!canAddQueue || pl.trackHashes.length === 0}
                    onClick={() => void handleEnqueuePlaylist(pl)}
                    className="gap-1.5 active:scale-95 transition-transform"
                  >
                    <Play className="size-3.5" />
                    Ajouter au Jam
                  </Button>
                  {canManageLibrary && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => void handleDeletePlaylist(pl.id)}
                      className="size-8 text-destructive hover:bg-destructive/15"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>

      <AddMusicModal
        open={uploadOpen}
        onOpenChange={(next) => {
          dragCounterRef.current = 0;
          setIsDraggingOver(false);
          setUploadOpen(next);
        }}
        guildId={guildId}
      />

      <Dialog
        open={Boolean(editingTrack)}
        onOpenChange={(open) => !open && setEditingTrack(null)}
      >
        <DialogContent className="bg-[#12121d] border-white/10">
          <DialogHeader>
            <DialogTitle>Modifier la piste</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Titre"
            />
            <Input
              value={editAuthor}
              onChange={(e) => setEditAuthor(e.target.value)}
              placeholder="Artiste"
            />
            <Input
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              placeholder="Tags séparés par virgule"
            />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={editIsSfx}
                onChange={(e) => setEditIsSfx(e.target.checked)}
                className="size-4 accent-primary"
              />
              <span>Son Soundpad (SFX)</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditingTrack(null)}>
              Annuler
            </Button>
            <Button onClick={() => void handleSaveTrackEdit()}>
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={playlistModalOpen} onOpenChange={setPlaylistModalOpen}>
        <DialogContent className="bg-[#12121d] border-white/10 max-w-lg">
          <DialogHeader>
            <DialogTitle>Créer une playlist serveur</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Nom de la playlist"
            />
            <Input
              value={newPlaylistDesc}
              onChange={(e) => setNewPlaylistDesc(e.target.value)}
              placeholder="Description (optionnelle)"
            />
            <div className="max-h-48 overflow-y-auto space-y-1 border border-white/10 rounded-xl p-2">
              {library.map((track) => {
                const checked = selectedHashesForPlaylist.includes(track.hash);
                return (
                  <label
                    key={track.hash}
                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/5 text-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedHashesForPlaylist((prev) =>
                          checked
                            ? prev.filter((h) => h !== track.hash)
                            : [...prev, track.hash],
                        )
                      }
                      className="size-4 accent-primary"
                    />
                    <span className="truncate">{track.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setPlaylistModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              disabled={!newPlaylistName.trim()}
              onClick={() => void handleCreatePlaylist()}
            >
              Créer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
