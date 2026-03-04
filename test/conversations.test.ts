import { describe, test, expect, beforeEach } from "bun:test";
import { setupTestDb, createTestUser, createTestSession, createTestConversation, createTestMessage } from "./setup.ts";
import { setDb } from "../src/db/index.ts";
import type { Database } from "bun:sqlite";

let db: Database;
let userId: string;

describe("conversations", () => {
  beforeEach(async () => {
    db = setupTestDb();
    setDb(db);
    const user = await createTestUser(db);
    userId = user.id;
  });

  test("create conversation", () => {
    const convId = createTestConversation(db, userId, "My chat");
    const conv = db.query("SELECT * FROM conversations WHERE id = ?").get(convId) as any;

    expect(conv).not.toBeNull();
    expect(conv.title).toBe("My chat");
    expect(conv.user_id).toBe(userId);
    expect(conv.archived).toBe(0);
  });

  test("list conversations for user", () => {
    createTestConversation(db, userId, "Chat 1");
    createTestConversation(db, userId, "Chat 2");

    const convs = db.query(
      "SELECT * FROM conversations WHERE user_id = ? AND archived = 0 ORDER BY updated_at DESC"
    ).all(userId);

    expect(convs.length).toBe(2);
  });

  test("conversations are isolated per user", async () => {
    const user2 = await createTestUser(db, "otheruser", "pass123");
    createTestConversation(db, userId, "User1 chat");
    createTestConversation(db, user2.id, "User2 chat");

    const user1Convs = db.query("SELECT * FROM conversations WHERE user_id = ?").all(userId);
    const user2Convs = db.query("SELECT * FROM conversations WHERE user_id = ?").all(user2.id);

    expect(user1Convs.length).toBe(1);
    expect(user2Convs.length).toBe(1);
  });

  test("archive conversation", () => {
    const convId = createTestConversation(db, userId);
    db.query("UPDATE conversations SET archived = 1 WHERE id = ?").run(convId);

    const active = db.query("SELECT * FROM conversations WHERE user_id = ? AND archived = 0").all(userId);
    expect(active.length).toBe(0);

    const all = db.query("SELECT * FROM conversations WHERE user_id = ?").all(userId);
    expect(all.length).toBe(1);
  });

  test("delete conversation cascades messages", () => {
    const convId = createTestConversation(db, userId);
    createTestMessage(db, convId, "user", "Hello");
    createTestMessage(db, convId, "assistant", "Hi there!");

    const msgsBefore = db.query("SELECT * FROM messages WHERE conversation_id = ?").all(convId);
    expect(msgsBefore.length).toBe(2);

    db.query("DELETE FROM conversations WHERE id = ?").run(convId);

    const msgsAfter = db.query("SELECT * FROM messages WHERE conversation_id = ?").all(convId);
    expect(msgsAfter.length).toBe(0);
  });
});

describe("messages", () => {
  beforeEach(async () => {
    db = setupTestDb();
    setDb(db);
    const user = await createTestUser(db);
    userId = user.id;
  });

  test("create and retrieve messages in order", () => {
    const convId = createTestConversation(db, userId);
    createTestMessage(db, convId, "user", "First");
    createTestMessage(db, convId, "assistant", "Second");
    createTestMessage(db, convId, "user", "Third");

    const msgs = db.query(
      "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at"
    ).all(convId) as any[];

    expect(msgs.length).toBe(3);
    expect(msgs[0].role).toBe("user");
    expect(msgs[0].content).toBe("First");
    expect(msgs[1].role).toBe("assistant");
    expect(msgs[2].content).toBe("Third");
  });

  test("message role constraint", () => {
    const convId = createTestConversation(db, userId);

    expect(() => {
      createTestMessage(db, convId, "invalid_role", "test");
    }).toThrow();
  });
});
