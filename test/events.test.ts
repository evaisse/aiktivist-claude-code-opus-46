import { describe, test, expect, beforeEach } from "bun:test";
import { setupTestDb, createTestUser, createTestConversation } from "./setup.ts";
import { setDb } from "../src/db/index.ts";
import type { Database } from "bun:sqlite";

let db: Database;
let userId: string;

describe("events", () => {
  beforeEach(async () => {
    db = setupTestDb();
    setDb(db);
    const user = await createTestUser(db);
    userId = user.id;
  });

  test("log event to database", () => {
    const convId = createTestConversation(db, userId);

    db.query(
      "INSERT INTO events (conversation_id, type, data, created_at) VALUES (?, ?, ?, ?)"
    ).run(convId, "test_event", JSON.stringify({ key: "value" }), new Date().toISOString());

    const events = db.query("SELECT * FROM events WHERE conversation_id = ?").all(convId) as any[];
    expect(events.length).toBe(1);
    expect(events[0].type).toBe("test_event");

    const data = JSON.parse(events[0].data);
    expect(data.key).toBe("value");
  });

  test("events ordered by id", () => {
    const convId = createTestConversation(db, userId);

    db.query("INSERT INTO events (conversation_id, type, data) VALUES (?, ?, ?)").run(convId, "first", "{}");
    db.query("INSERT INTO events (conversation_id, type, data) VALUES (?, ?, ?)").run(convId, "second", "{}");
    db.query("INSERT INTO events (conversation_id, type, data) VALUES (?, ?, ?)").run(convId, "third", "{}");

    const events = db.query(
      "SELECT type FROM events WHERE conversation_id = ? ORDER BY id"
    ).all(convId) as any[];

    expect(events[0].type).toBe("first");
    expect(events[1].type).toBe("second");
    expect(events[2].type).toBe("third");
  });

  test("events cascade on conversation delete", () => {
    const convId = createTestConversation(db, userId);
    db.query("INSERT INTO events (conversation_id, type, data) VALUES (?, ?, ?)").run(convId, "test", "{}");

    db.query("DELETE FROM conversations WHERE id = ?").run(convId);

    const events = db.query("SELECT * FROM events WHERE conversation_id = ?").all(convId);
    expect(events.length).toBe(0);
  });
});
