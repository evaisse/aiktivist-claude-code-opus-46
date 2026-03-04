import { Hono } from "hono";
import { logger } from "hono/logger";
import { authMiddleware } from "./auth.ts";
import { config } from "./config.ts";
import { getDb } from "./db/index.ts";
import authRoutes from "./routes/auth.ts";
import api from "./routes/api.ts";
import pages from "./routes/pages.ts";

const app = new Hono();

// Request logging
app.use("*", logger());

// Public routes (auth)
app.route("/", authRoutes);

// Protected API routes
app.use("/api/*", authMiddleware);
app.route("/api", api);

// Protected page routes
app.use("/", authMiddleware);
app.use("/c/*", authMiddleware);
app.route("/", pages);

// Ensure admin user exists on start
async function ensureAdminUser() {
  const db = getDb();
  const existing = db
    .query("SELECT id FROM users WHERE username = ?")
    .get(config.admin.username);

  if (!existing) {
    const { generateId } = await import("./db/index.ts");
    const hash = await Bun.password.hash(config.admin.password, {
      algorithm: "bcrypt",
      cost: 10,
    });
    db.query("INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)").run(
      generateId(),
      config.admin.username,
      hash
    );
    console.log(`Created admin user '${config.admin.username}'`);
  }
}

await ensureAdminUser();

console.log(`aiktivist running on http://localhost:${config.port}`);

export default {
  port: config.port,
  fetch: app.fetch,
};
