import fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import formBody from "@fastify/formbody";
import websocket from "@fastify/websocket";
import { FRONTEND_URL, PORT } from "@/config/constants";
import { migrateLegacyJsonData } from "@/db";
import { Jukebot } from "@/bot/jukebot";
import authRoutes from "@/routes/auth.routes";
import guildsRoutes from "@/routes/guilds.routes";
import libraryRoutes from "@/routes/library.routes";
import wsRoutes from "@/routes/ws.routes";

const app = fastify({
  logger: true,
});

const jukebot = new Jukebot();
app.decorate("jukebot", jukebot);

app.register(cors, {
  origin: [FRONTEND_URL],
  methods: ["GET", "POST", "DELETE", "OPTIONS", "PUT", "PATCH"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-File-Name",
    "X-Author",
    "X-Tags",
    "X-Is-Sfx",
    "Range",
  ],
  credentials: true,
  maxAge: 86400,
});
app.register(cookie);
app.register(formBody);
app.register(websocket);

// Accept audio file <= 200mb
app.addContentTypeParser(
  /^audio\/.*/,
  { parseAs: "buffer", bodyLimit: 200 * 1024 * 1024 },
  (_, body, done) => {
    done(null, body);
  },
);

app.register(authRoutes, { prefix: "api/v1/auth" });
app.register(guildsRoutes, { prefix: "api/v1/guilds" });
app.register(libraryRoutes, { prefix: "api/v1/library" });
app.register(wsRoutes, { prefix: "api/v1/ws" });

async function start() {
  await migrateLegacyJsonData();
  await app.listen({ port: Number.parseInt(PORT, 10), host: "0.0.0.0" });
}

void start();
