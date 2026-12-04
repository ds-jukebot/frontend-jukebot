import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "fs";
import path from "path";
import { DATA_PATH } from "@/config/constants";
import {
  initDatabaseSchema,
  runLegacyMigration,
} from "@/utils/legacy-migration";
import * as schema from "./schema";

fs.mkdirSync(DATA_PATH, { recursive: true });

const dbFilePath = path.join(DATA_PATH, "jukebot.db");
export const sqlite = new Database(dbFilePath);
initDatabaseSchema(sqlite);

export const db = drizzle(sqlite, { schema });

/**
 * Import legacy `<guildId>.json` music files into SQLite and back them up as `.json.bak`.
 */
export async function migrateLegacyJsonData(): Promise<void> {
  await runLegacyMigration({
    sourceDir: DATA_PATH,
    targetDir: DATA_PATH,
    dryRun: false,
    keepJson: false,
    sqliteDb: sqlite,
  });
}
