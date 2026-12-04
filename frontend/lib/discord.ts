import { DiscordUser, PermissionFlag } from "@jukebot/types";

export function getDiscordAvatarUrl(
  user: Pick<DiscordUser, "id" | "avatar"> | null | undefined,
): string | null {
  if (!user || !user.avatar) return null;
  const ext = user.avatar.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=128`;
}

export function getDiscordGuildIconUrl(
  guildId: string,
  icon: string | null | undefined,
): string | null {
  if (!icon) return null;
  const ext = icon.startsWith("a_") ? "gif" : "png";
  return `https://cdn.discordapp.com/icons/${guildId}/${icon}.${ext}?size=128`;
}

export function getDisplayName(
  user: DiscordUser | null | undefined,
  fallback = "Anonyme",
): string {
  if (!user) return fallback;
  return user.globalName || user.username || fallback;
}

export function formatDurationSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "0:00";
  const secs = Math.floor(totalSeconds);
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function formatDurationMs(ms: number): string {
  return formatDurationSeconds(Math.max(0, ms) / 1000);
}

export const PERMISSION_LABELS: Record<
  PermissionFlag,
  { label: string; description: string }
> = {
  JOIN_JAM: {
    label: "Rejoindre le Jam",
    description: "Voir la salle, écouter, réagir avec le Vibe Meter et voter pour skip",
  },
  ADD_TO_QUEUE: {
    label: "Ajouter à la file",
    description: "Ajouter des musiques existantes, lancer des Soundpads et mode Chaos",
  },
  UPLOAD_MUSIC: {
    label: "Importer des sons",
    description: "Uploader des fichiers audio, importer par URL et créer des playlists",
  },
  ORGANIZE_QUEUE: {
    label: "Organiser la file",
    description: "Réordonner par glisser-déposer, Lire ensuite, retirer/mélanger/vider",
  },
  PLAYBACK_CONTROL: {
    label: "Contrôle du lecteur",
    description: "Play/Pause, Slider, Skip, Précédent, Volume, FX, Vocal & Blind Test",
  },
  MANAGE_LIBRARY: {
    label: "Gérer la bibliothèque",
    description: "Renommer, éditer les tags, supprimer des sons et gérer les playlists",
  },
  MANAGE_PERMISSIONS: {
    label: "Gérer les rôles",
    description: "Configurer les accès Discord pour ce serveur",
  },
};
