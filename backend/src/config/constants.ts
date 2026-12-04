import dotenv from "dotenv";
import path from "path";

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });

export const PORT = process.env.PORT || "3001";

export const DATA_PATH = process.env.DATA_PATH || "./data";

export const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";

export const DISCORD_TOKEN = process.env.DISCORD_TOKEN || "";
export const DISCORD_APP_ID = process.env.DISCORD_APP_ID || "";

export const DISCORD_CLIENT_ID =
  process.env.DISCORD_CLIENT_ID || process.env.DISCORD_APP_ID || "";
export const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || "";
export const DISCORD_REDIRECT_URI =
  process.env.DISCORD_REDIRECT_URI ||
  "http://localhost:3001/api/v1/auth/callback";

export const JWT_SECRET = process.env.JWT_SECRET || "";
export const COOKIE_NAME = process.env.COOKIE_NAME || "jukebot_session";
