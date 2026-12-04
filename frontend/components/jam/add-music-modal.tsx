"use client";

import { useRef, useState } from "react";
import { Link2, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import axios from "axios";
import ApiService from "@/services/api.service";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

interface AddMusicModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guildId: string;
}

interface UploadItemState {
  file: File;
  progress: number;
  status: "pending" | "uploading" | "done" | "error";
  error?: string;
}

export function AddMusicModal({
  open,
  onOpenChange,
  guildId,
}: AddMusicModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<"file" | "url">("file");
  const [dragging, setDragging] = useState(false);

  const [author, setAuthor] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [isSfx, setIsSfx] = useState(false);
  const [uploads, setUploads] = useState<UploadItemState[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const [remoteUrl, setRemoteUrl] = useState("");
  const [remoteName, setRemoteName] = useState("");
  const [importingUrl, setImportingUrl] = useState(false);

  const parsedTags = tagsText
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const queueFiles = (files: FileList | File[]) => {
    const audioExtRegex = /\.(mp3|wav|ogg|opus|flac|m4a|aac|webm)$/i;
    const valid = Array.from(files).filter(
      (f) => f.type.startsWith("audio") || audioExtRegex.test(f.name),
    );
    if (valid.length === 0) {
      toast.error("Aucun fichier audio valide détecté.");
      return;
    }
    setUploads((prev) => [
      ...prev,
      ...valid.map((file) => ({
        file,
        progress: 0,
        status: "pending" as const,
      })),
    ]);
  };

  const handleUploadAll = async () => {
    const pending = uploads.filter((u) => u.status === "pending");
    if (pending.length === 0) return;

    setIsUploading(true);
    for (let i = 0; i < uploads.length; i++) {
      if (uploads[i].status !== "pending") continue;
      const target = uploads[i];

      setUploads((prev) =>
        prev.map((u, idx) =>
          idx === i ? { ...u, status: "uploading", progress: 5 } : u,
        ),
      );

      try {
        const buffer = await target.file.arrayBuffer();
        await ApiService.uploadMusic(
          guildId,
          target.file.name,
          target.file.type,
          buffer,
          {
            author: author.trim() || undefined,
            tags: parsedTags,
            isSfx,
            onProgress: (percent) => {
              setUploads((prev) =>
                prev.map((u, idx) =>
                  idx === i ? { ...u, progress: percent } : u,
                ),
              );
            },
          },
        );
        setUploads((prev) =>
          prev.map((u, idx) =>
            idx === i ? { ...u, status: "done", progress: 100 } : u,
          ),
        );
      } catch (err) {
        const msg = axios.isAxiosError(err)
          ? err.response?.data?.err_message || err.message
          : "Erreur inconnue";
        setUploads((prev) =>
          prev.map((u, idx) =>
            idx === i ? { ...u, status: "error", error: msg } : u,
          ),
        );
        toast.error(`Échec upload : ${target.file.name}`, { description: msg });
      }
    }
    setIsUploading(false);
    toast.success("Importation terminée !");
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remoteUrl.trim()) return;
    setImportingUrl(true);
    try {
      await ApiService.uploadFromUrl(guildId, {
        url: remoteUrl.trim(),
        name: remoteName.trim() || undefined,
        author: author.trim() || undefined,
        tags: parsedTags,
        isSfx,
      });
      toast.success("Audio importé depuis l'URL !");
      setRemoteUrl("");
      setRemoteName("");
      onOpenChange(false);
    } catch (err) {
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.err_message || err.message
        : "Impossible d'importer cette URL.";
      toast.error("Import URL échoué", { description: msg });
    } finally {
      setImportingUrl(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isUploading && !importingUrl) onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg bg-[#12121d] border-white/10">
        <DialogHeader>
          <DialogTitle>Ajouter de la musique au serveur</DialogTitle>
          <DialogDescription>
            Glissez vos fichiers audio ou importez un lien audio direct.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2 border-b border-white/10 pb-3">
          <Button
            type="button"
            size="sm"
            variant={tab === "file" ? "default" : "ghost"}
            onClick={() => setTab("file")}
            className="gap-1.5"
          >
            <Upload className="size-3.5" />
            Fichiers locaux
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === "url" ? "default" : "ghost"}
            onClick={() => setTab("url")}
            className="gap-1.5"
          >
            <Link2 className="size-3.5" />
            Lien direct (URL)
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Artiste (optionnel)"
          />
          <Input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Tags : chill, meme, electro"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={isSfx}
            onChange={(e) => setIsSfx(e.target.checked)}
            className="size-4 accent-fuchsia-500"
          />
          <span>Classer comme jingle Soundpad (effet court)</span>
        </label>

        {tab === "file" ? (
          <div className="space-y-3">
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragging(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragging(false);
                if (e.dataTransfer.files.length > 0) {
                  queueFiles(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-2xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors ${
                dragging
                  ? "border-violet-400 bg-violet-500/10"
                  : "border-white/15 hover:border-white/30 bg-white/[0.02]"
              }`}
            >
              <Upload className="size-7 mx-auto mb-2 text-violet-400" />
              <p className="text-sm font-medium">
                Glissez vos MP3, WAV, OGG, FLAC ici
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                ou cliquez pour parcourir (multi-fichiers supporté)
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) queueFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {uploads.length > 0 && (
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {uploads.map((item, idx) => (
                  <div
                    key={`${item.file.name}-${idx}`}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium">
                        {item.file.name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-muted-foreground">
                          {item.status === "done"
                            ? "OK"
                            : item.status === "error"
                              ? "Erreur"
                              : `${item.progress}%`}
                        </span>
                        {!isUploading && item.status === "pending" && (
                          <button
                            type="button"
                            onClick={() =>
                              setUploads((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="text-muted-foreground hover:text-white"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <Progress value={item.progress} className="h-1.5" />
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              {uploads.some((u) => u.status === "done") && !isUploading && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setUploads([]);
                    onOpenChange(false);
                  }}
                >
                  Fermer
                </Button>
              )}
              <Button
                type="button"
                disabled={
                  isUploading || !uploads.some((u) => u.status === "pending")
                }
                onClick={() => void handleUploadAll()}
                className="gap-2"
              >
                {isUploading && <Loader2 className="size-4 animate-spin" />}
                Importer ({uploads.filter((u) => u.status === "pending").length})
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleImportUrl} className="space-y-3">
            <Input
              type="url"
              required
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
              placeholder="https://exemple.com/mon-son.mp3"
            />
            <Input
              value={remoteName}
              onChange={(e) => setRemoteName(e.target.value)}
              placeholder="Nom du titre (optionnel)"
            />
            <Button
              type="submit"
              disabled={importingUrl || !remoteUrl.trim()}
              className="w-full gap-2"
            >
              {importingUrl && <Loader2 className="size-4 animate-spin" />}
              Télécharger et ajouter
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
