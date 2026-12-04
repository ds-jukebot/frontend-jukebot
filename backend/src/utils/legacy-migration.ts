import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import AudioUtils from "@/utils/audio";
import Logger from "@/utils/logger";

export function initDatabaseSchema(sqliteDb: Database.Database): void {
  sqliteDb.pragma("journal_mode = WAL");
  sqliteDb.pragma("foreign_keys = ON");

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS audio_blobs (
      hash TEXT PRIMARY KEY,
      duration REAL NOT NULL DEFAULT 0,
      ref_count INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS guild_tracks (
      guild_id TEXT NOT NULL,
      hash TEXT NOT NULL,
      name TEXT NOT NULL,
      author TEXT NOT NULL,
      duration REAL NOT NULL DEFAULT 0,
      uploaded_by_json TEXT,
      tags_json TEXT NOT NULL DEFAULT '[]',
      is_sfx INTEGER NOT NULL DEFAULT 0,
      play_count INTEGER NOT NULL DEFAULT 0,
      flames_count INTEGER NOT NULL DEFAULT 0,
      cover_gradient TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (guild_id, hash)
    );
    CREATE INDEX IF NOT EXISTS idx_guild_tracks_guild ON guild_tracks (guild_id);

    CREATE TABLE IF NOT EXISTS track_flames (
      guild_id TEXT NOT NULL,
      hash TEXT NOT NULL,
      user_id TEXT NOT NULL,
      PRIMARY KEY (guild_id, hash, user_id)
    );

    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      track_hashes_json TEXT NOT NULL DEFAULT '[]',
      created_by_json TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_playlists_guild ON playlists (guild_id);

    CREATE TABLE IF NOT EXISTS guild_permissions (
      guild_id TEXT PRIMARY KEY,
      open_jam_mode INTEGER NOT NULL DEFAULT 0,
      role_permissions_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS guild_settings (
      guild_id TEXT PRIMARY KEY,
      volume INTEGER NOT NULL DEFAULT 100
    );

    CREATE TABLE IF NOT EXISTS play_history (
      id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      hash TEXT NOT NULL,
      music_snapshot_json TEXT NOT NULL,
      played_by_json TEXT,
      listen_seconds INTEGER NOT NULL DEFAULT 0,
      played_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_play_history_guild_played_at ON play_history (guild_id, played_at DESC);
  `);
}

interface LegacyTrack {
  hash?: string;
  name?: string;
  author?: string;
}

export interface LegacyMigrationOptions {
  sourceDir: string;
  targetDir: string;
  dryRun?: boolean;
  keepJson?: boolean;
  sqliteDb?: Database.Database;
}

export interface LegacyMigrationReport {
  guildsScanned: number;
  tracksImported: number;
  tracksSkipped: number;
  opusCopied: number;
  opusMissing: number;
  renamedBackups: number;
}

function decodeLegacyName(rawName: string | undefined): string {
  const value = (rawName || "Sans titre").trim();
  try {
    return decodeURI(value).replace(/\.[^/.]+$/, "").trim() || "Sans titre";
  } catch {
    return value.replace(/\.[^/.]+$/, "").trim() || "Sans titre";
  }
}

export async function runLegacyMigration(
  options: LegacyMigrationOptions,
): Promise<LegacyMigrationReport> {
  const sourceDir = path.resolve(options.sourceDir);
  const targetDir = path.resolve(options.targetDir);
  const dryRun = Boolean(options.dryRun);
  const keepJson = Boolean(options.keepJson);

  const report: LegacyMigrationReport = {
    guildsScanned: 0,
    tracksImported: 0,
    tracksSkipped: 0,
    opusCopied: 0,
    opusMissing: 0,
    renamedBackups: 0,
  };

  if (!fs.existsSync(sourceDir)) {
    return report;
  }

  const entries = await fs.promises.readdir(sourceDir, { withFileTypes: true });
  const jsonFiles = entries.filter(
    (entry) =>
      entry.isFile() &&
      entry.name.endsWith(".json") &&
      entry.name !== "stored.json",
  );

  if (jsonFiles.length === 0) {
    return report;
  }

  let ownDb: Database.Database | undefined;
  let sqliteDb = options.sqliteDb;
  if (!sqliteDb && !dryRun) {
    await fs.promises.mkdir(targetDir, { recursive: true });
    ownDb = new Database(path.join(targetDir, "jukebot.db"));
    initDatabaseSchema(ownDb);
    sqliteDb = ownDb;
  }

  try {
    if (!dryRun && sourceDir !== targetDir) {
      await fs.promises.mkdir(targetDir, { recursive: true });
    }

    const now = new Date().toISOString();

    for (const file of jsonFiles) {
      report.guildsScanned += 1;
      const guildId = file.name.replace(/\.json$/, "");
      const fullPath = path.join(sourceDir, file.name);

      try {
        const raw = await fs.promises.readFile(fullPath, "utf-8");
        const parsed = JSON.parse(raw) as Record<string, LegacyTrack>;
        const tracks = Object.entries(parsed);

        const durations = new Map<string, number>();
        for (const [keyHash, track] of tracks) {
          const hash = track.hash || keyHash;
          if (!hash) continue;

          const srcOpus = path.join(sourceDir, `${hash}.opus`);
          const dstOpus = path.join(targetDir, `${hash}.opus`);

          let probePath: string | null = null;
          if (fs.existsSync(srcOpus)) {
            if (sourceDir !== targetDir && !fs.existsSync(dstOpus)) {
              if (!dryRun) {
                await fs.promises.copyFile(srcOpus, dstOpus);
              }
              report.opusCopied += 1;
            }
            probePath = fs.existsSync(dstOpus) ? dstOpus : srcOpus;
          } else if (fs.existsSync(dstOpus)) {
            probePath = dstOpus;
          } else {
            report.opusMissing += 1;
          }

          if (probePath) {
            const probe = await AudioUtils.probeAudio(probePath);
            durations.set(hash, probe.duration);
          } else {
            durations.set(hash, 0);
          }
        }

        if (dryRun || !sqliteDb) {
          report.tracksImported += tracks.length;
        } else {
          const checkTrackStmt = sqliteDb.prepare(
            "SELECT 1 FROM guild_tracks WHERE guild_id = ? AND hash = ?",
          );
          const insertTrackStmt = sqliteDb.prepare(`
            INSERT OR IGNORE INTO guild_tracks (
              guild_id, hash, name, author, duration, uploaded_by_json,
              tags_json, is_sfx, play_count, flames_count, cover_gradient, created_at
            ) VALUES (
              @guildId, @hash, @name, @author, @duration, NULL,
              '[]', @isSfx, 0, 0, @coverGradient, @createdAt
            )
          `);
          const upsertBlobStmt = sqliteDb.prepare(`
            INSERT INTO audio_blobs (hash, duration, ref_count, created_at)
            VALUES (@hash, @duration, 1, @createdAt)
            ON CONFLICT(hash) DO UPDATE SET
              duration = CASE WHEN duration = 0 THEN @duration ELSE duration END
          `);

          const tx = sqliteDb.transaction(() => {
            for (const [keyHash, track] of tracks) {
              const hash = track.hash || keyHash;
              if (!hash) continue;
              const duration = durations.get(hash) ?? 0;
              const isSfx = duration > 0 && duration <= 10 ? 1 : 0;

              upsertBlobStmt.run({ hash, duration, createdAt: now });

              const exists = checkTrackStmt.get(guildId, hash);
              if (exists) {
                report.tracksSkipped += 1;
                continue;
              }

              const res = insertTrackStmt.run({
                guildId,
                hash,
                name: decodeLegacyName(track.name),
                author: (track.author || "Inconnu").trim() || "Inconnu",
                duration,
                isSfx,
                coverGradient: AudioUtils.coverGradientFromHash(hash),
                createdAt: now,
              });
              if (res.changes > 0) {
                report.tracksImported += 1;
              } else {
                report.tracksSkipped += 1;
              }
            }
          });

          tx();
        }

        if (!dryRun && !keepJson) {
          await fs.promises.rename(fullPath, `${fullPath}.bak`);
          report.renamedBackups += 1;
        }
        Logger.info(`Migrated legacy JSON library for guild ${guildId}`);
      } catch (err) {
        Logger.warn(
          `Failed migrating legacy JSON ${file.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (!dryRun && sqliteDb) {
      // Recompute exact ref_count idempotently across all guild tracks
      sqliteDb.exec(`
        UPDATE audio_blobs
        SET ref_count = COALESCE(
          (SELECT COUNT(*) FROM guild_tracks WHERE guild_tracks.hash = audio_blobs.hash),
          0
        )
      `);

      const storedJson = path.join(sourceDir, "stored.json");
      if (!keepJson && fs.existsSync(storedJson)) {
        await fs.promises.rename(storedJson, `${storedJson}.bak`);
        report.renamedBackups += 1;
      }
    }

    return report;
  } finally {
    if (ownDb) {
      ownDb.close();
    }
  }
}
