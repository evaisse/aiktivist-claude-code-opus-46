import { describe, test, expect, beforeEach } from "bun:test";
import { Hono } from "hono";
import { setupTestDb, createTestUser, createTestSession, createTestConversation, createTestMessage } from "./setup.ts";
import { setDb } from "../src/db/index.ts";
import api from "../src/routes/api.ts";
import type { Database } from "bun:sqlite";

let db: Database;
let userId: string;
let sessionId: string;

// Create a test app that injects user context (simulating auth middleware)
function createTestApp(userId: string, username: string) {
  const app = new Hono();
  app.use("*", async (c, next) => {
    c.set("user", { id: userId, username });
    await next();
  });
  app.route("/", api);
  return app;
}

describe("API", () => {
  let app: Hono;

  beforeEach(async () => {
    db = setupTestDb();
    setDb(db);
    const user = await createTestUser(db);
    userId = user.id;
    sessionId = createTestSession(db, userId);
    app = createTestApp(userId, user.username);
  });

  describe("GET /conversations", () => {
    test("returns empty list initially", async () => {
      const res = await app.request("/conversations");
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data).toEqual([]);
    });

    test("returns user conversations", async () => {
      createTestConversation(db, userId, "Chat 1");
      createTestConversation(db, userId, "Chat 2");

      const res = await app.request("/conversations");
      const data = await res.json();
      expect(data.length).toBe(2);
    });

    test("excludes archived conversations", async () => {
      const convId = createTestConversation(db, userId, "Archived");
      db.query("UPDATE conversations SET archived = 1 WHERE id = ?").run(convId);
      createTestConversation(db, userId, "Active");

      const res = await app.request("/conversations");
      const data = await res.json();
      expect(data.length).toBe(1);
      expect(data[0].title).toBe("Active");
    });
  });

  describe("POST /conversations", () => {
    test("creates a new conversation", async () => {
      const res = await app.request("/conversations", { method: "POST" });
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.id).toBeDefined();
      expect(data.title).toBe("New conversation");
    });
  });

  describe("GET /conversations/:id", () => {
    test("returns conversation", async () => {
      const convId = createTestConversation(db, userId, "Test");
      const res = await app.request("/conversations/" + convId);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.title).toBe("Test");
    });

    test("returns 404 for non-existent", async () => {
      const res = await app.request("/conversations/nonexistent");
      expect(res.status).toBe(404);
    });

    test("returns 404 for other user's conversation", async () => {
      const user2 = await createTestUser(db, "other", "pass");
      const convId = createTestConversation(db, user2.id, "Secret");

      const res = await app.request("/conversations/" + convId);
      expect(res.status).toBe(404);
    });
  });

  describe("PATCH /conversations/:id", () => {
    test("update title", async () => {
      const convId = createTestConversation(db, userId);
      const res = await app.request("/conversations/" + convId, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Renamed" }),
      });
      expect(res.status).toBe(200);

      const conv = db.query("SELECT title FROM conversations WHERE id = ?").get(convId) as any;
      expect(conv.title).toBe("Renamed");
    });

    test("archive conversation", async () => {
      const convId = createTestConversation(db, userId);
      const res = await app.request("/conversations/" + convId, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: true }),
      });
      expect(res.status).toBe(200);

      const conv = db.query("SELECT archived FROM conversations WHERE id = ?").get(convId) as any;
      expect(conv.archived).toBe(1);
    });
  });

  describe("DELETE /conversations/:id", () => {
    test("deletes conversation", async () => {
      const convId = createTestConversation(db, userId);
      const res = await app.request("/conversations/" + convId, { method: "DELETE" });
      expect(res.status).toBe(200);

      const conv = db.query("SELECT * FROM conversations WHERE id = ?").get(convId);
      expect(conv).toBeNull();
    });
  });

  describe("GET /conversations/:id/messages", () => {
    test("returns messages in order", async () => {
      const convId = createTestConversation(db, userId);
      createTestMessage(db, convId, "user", "Hello");
      createTestMessage(db, convId, "assistant", "Hi!");

      const res = await app.request("/conversations/" + convId + "/messages");
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.length).toBe(2);
      expect(data[0].role).toBe("user");
      expect(data[1].role).toBe("assistant");
    });
  });

  describe("GET /conversations/:id/events", () => {
    test("returns events for conversation", async () => {
      const convId = createTestConversation(db, userId);
      db.query("INSERT INTO events (conversation_id, type, data) VALUES (?, ?, ?)").run(
        convId, "test", JSON.stringify({ foo: "bar" })
      );

      const res = await app.request("/conversations/" + convId + "/events");
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.length).toBe(1);
      expect(data[0].type).toBe("test");
    });
  });
});
