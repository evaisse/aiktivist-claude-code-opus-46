import { describe, test, expect, beforeEach } from "bun:test";
import { Hono } from "hono";
import { setupTestDb, createTestUser, createTestSession } from "./setup.ts";
import { setDb } from "../src/db/index.ts";
import type { Database } from "bun:sqlite";

let db: Database;

// We test auth logic directly rather than through server routes to avoid
// circular dependency with ensureAdminUser
describe("auth", () => {
  beforeEach(async () => {
    db = setupTestDb();
    setDb(db);
  });

  test("password hashing and verification", async () => {
    const password = "securePass123!";
    const hash = await Bun.password.hash(password, { algorithm: "bcrypt", cost: 4 });

    expect(hash).not.toBe(password);
    expect(await Bun.password.verify(password, hash)).toBe(true);
    expect(await Bun.password.verify("wrongpass", hash)).toBe(false);
  });

  test("user creation stores hashed password", async () => {
    const user = await createTestUser(db);
    const row = db.query("SELECT password_hash FROM users WHERE id = ?").get(user.id) as any;

    expect(row.password_hash).not.toBe(user.password);
    expect(row.password_hash.startsWith("$2")).toBe(true); // bcrypt prefix
  });

  test("session creation and lookup", async () => {
    const user = await createTestUser(db);
    const sessionId = createTestSession(db, user.id);

    const session = db.query(
      "SELECT s.*, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?"
    ).get(sessionId) as any;

    expect(session).not.toBeNull();
    expect(session.user_id).toBe(user.id);
    expect(session.username).toBe(user.username);
  });

  test("expired session is not valid", async () => {
    const user = await createTestUser(db);
    const sessionId = crypto.randomUUID();
    // Use SQLite-compatible datetime format (space separator, no Z)
    const past = new Date(Date.now() - 60000);
    const pastDate = past.toISOString().replace("T", " ").replace("Z", "");

    db.query("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").run(
      sessionId, user.id, pastDate
    );

    const result = db.query(
      "SELECT * FROM sessions WHERE id = ? AND expires_at > datetime('now')"
    ).get(sessionId);

    expect(result).toBeNull();
  });

  test("session deletion", async () => {
    const user = await createTestUser(db);
    const sessionId = createTestSession(db, user.id);

    db.query("DELETE FROM sessions WHERE id = ?").run(sessionId);
    const result = db.query("SELECT * FROM sessions WHERE id = ?").get(sessionId);
    expect(result).toBeNull();
  });
});
