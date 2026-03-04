import type { Context, Next } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { getDb, generateId } from "./db/index.ts";
import { config } from "./config.ts";

export interface AuthUser {
  id: string;
  username: string;
}

export async function login(username: string, password: string): Promise<AuthUser | null> {
  const db = getDb();
  const user = db
    .query("SELECT id, username, password_hash FROM users WHERE username = ?")
    .get(username) as { id: string; username: string; password_hash: string } | null;

  if (!user) return null;

  const valid = await Bun.password.verify(password, user.password_hash);
  if (!valid) return null;

  return { id: user.id, username: user.username };
}

export function createSession(userId: string): string {
  const db = getDb();
  const sessionId = generateId();
  const expiresAt = new Date(Date.now() + config.sessionMaxAge).toISOString().replace("T", " ").replace("Z", "");

  db.query("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").run(
    sessionId,
    userId,
    expiresAt
  );

  return sessionId;
}

export function deleteSession(sessionId: string) {
  const db = getDb();
  db.query("DELETE FROM sessions WHERE id = ?").run(sessionId);
}

export function getUserFromSession(sessionId: string): AuthUser | null {
  const db = getDb();
  const row = db
    .query(
      `SELECT u.id, u.username FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > datetime('now')`
    )
    .get(sessionId) as { id: string; username: string } | null;

  return row;
}

export function cleanExpiredSessions() {
  const db = getDb();
  db.query("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
}

export async function authMiddleware(c: Context, next: Next) {
  const sessionId = getCookie(c, "sid");

  if (!sessionId) {
    return redirectToLogin(c);
  }

  const user = getUserFromSession(sessionId);
  if (!user) {
    deleteCookie(c, "sid");
    return redirectToLogin(c);
  }

  c.set("user", user);
  await next();
}

function redirectToLogin(c: Context) {
  const accept = c.req.header("Accept") || "";
  if (accept.includes("application/json")) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return c.redirect("/login");
}

export function setSessionCookie(c: Context, sessionId: string) {
  setCookie(c, "sid", sessionId, {
    httpOnly: true,
    sameSite: "Lax",
    maxAge: config.sessionMaxAge / 1000,
    path: "/",
  });
}
