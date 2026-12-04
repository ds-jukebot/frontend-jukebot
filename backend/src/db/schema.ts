import {
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const audioBlobs = sqliteTable("audio_blobs", {
  hash: text("hash").primaryKey(),
  duration: real("duration").notNull().default(0),
  refCount: integer("ref_count").notNull().default(1),
  createdAt: text("created_at").notNull(),
});

export const guildTracks = sqliteTable(
  "guild_tracks",
  {
    guildId: text("guild_id").notNull(),
    hash: text("hash").notNull(),
    name: text("name").notNull(),
    author: text("author").notNull(),
    duration: real("duration").notNull().default(0),
    uploadedByJson: text("uploaded_by_json"),
    tagsJson: text("tags_json").notNull().default("[]"),
    isSfx: integer("is_sfx").notNull().default(0),
    playCount: integer("play_count").notNull().default(0),
    flamesCount: integer("flames_count").notNull().default(0),
    coverGradient: text("cover_gradient"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.hash] })],
);

export const trackFlames = sqliteTable(
  "track_flames",
  {
    guildId: text("guild_id").notNull(),
    hash: text("hash").notNull(),
    userId: text("user_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.hash, table.userId] })],
);

export const playlists = sqliteTable("playlists", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  trackHashesJson: text("track_hashes_json").notNull().default("[]"),
  createdByJson: text("created_by_json"),
  createdAt: text("created_at").notNull(),
});

export const guildPermissions = sqliteTable("guild_permissions", {
  guildId: text("guild_id").primaryKey(),
  openJamMode: integer("open_jam_mode").notNull().default(0),
  rolePermissionsJson: text("role_permissions_json").notNull().default("{}"),
});

export const guildSettings = sqliteTable("guild_settings", {
  guildId: text("guild_id").primaryKey(),
  volume: integer("volume").notNull().default(100),
});

export const playHistory = sqliteTable("play_history", {
  id: text("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  hash: text("hash").notNull(),
  musicSnapshotJson: text("music_snapshot_json").notNull(),
  playedByJson: text("played_by_json"),
  listenSeconds: integer("listen_seconds").notNull().default(0),
  playedAt: text("played_at").notNull(),
});
