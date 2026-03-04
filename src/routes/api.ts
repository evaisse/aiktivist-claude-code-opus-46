import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { getDb, generateId } from "../db/index.ts";
import { logEvent, getEventsByConversation } from "../events.ts";
import { streamChatCompletion } from "../openrouter.ts";
import type { AuthUser } from "../auth.ts";

const api = new Hono();

// List conversations
api.get("/conversations", (c) => {
  const user = c.get("user") as AuthUser;
  const db = getDb();
  const conversations = db
    .query(
      `SELECT c.id, c.title, c.archived, c.created_at, c.updated_at,
              (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) as message_count
       FROM conversations c
       WHERE c.user_id = ? AND c.archived = 0
       ORDER BY c.updated_at DESC`
    )
    .all(user.id);
  return c.json(conversations);
});

// Create conversation
api.post("/conversations", (c) => {
  const user = c.get("user") as AuthUser;
  const db = getDb();
  const id = generateId();
  db.query(
    "INSERT INTO conversations (id, user_id, title) VALUES (?, ?, ?)"
  ).run(id, user.id, "New conversation");

  logEvent("conversation_created", { conversationId: id }, id);
  return c.json({ id, title: "New conversation" }, 201);
});

// Get single conversation
api.get("/conversations/:id", (c) => {
  const user = c.get("user") as AuthUser;
  const db = getDb();
  const conv = db
    .query("SELECT * FROM conversations WHERE id = ? AND user_id = ?")
    .get(c.req.param("id"), user.id);

  if (!conv) return c.json({ error: "Not found" }, 404);
  return c.json(conv);
});

// Update conversation (title, archive)
api.patch("/conversations/:id", async (c) => {
  const user = c.get("user") as AuthUser;
  const db = getDb();
  const id = c.req.param("id");

  const conv = db
    .query("SELECT id FROM conversations WHERE id = ? AND user_id = ?")
    .get(id, user.id);
  if (!conv) return c.json({ error: "Not found" }, 404);

  const body = await c.req.json();

  if (body.title !== undefined) {
    db.query(
      "UPDATE conversations SET title = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(body.title, id);
  }
  if (body.archived !== undefined) {
    db.query(
      "UPDATE conversations SET archived = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(body.archived ? 1 : 0, id);
    logEvent("conversation_archived", { conversationId: id, archived: body.archived }, id);
  }

  return c.json({ ok: true });
});

// Delete conversation
api.delete("/conversations/:id", (c) => {
  const user = c.get("user") as AuthUser;
  const db = getDb();
  const id = c.req.param("id");

  const conv = db
    .query("SELECT id FROM conversations WHERE id = ? AND user_id = ?")
    .get(id, user.id);
  if (!conv) return c.json({ error: "Not found" }, 404);

  db.query("DELETE FROM conversations WHERE id = ?").run(id);
  logEvent("conversation_deleted", { conversationId: id });
  return c.json({ ok: true });
});

// Get messages
api.get("/conversations/:id/messages", (c) => {
  const user = c.get("user") as AuthUser;
  const db = getDb();
  const id = c.req.param("id");

  const conv = db
    .query("SELECT id FROM conversations WHERE id = ? AND user_id = ?")
    .get(id, user.id);
  if (!conv) return c.json({ error: "Not found" }, 404);

  const messages = db
    .query(
      "SELECT id, role, content, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at"
    )
    .all(id);
  return c.json(messages);
});

// Send message + stream AI response
api.post("/conversations/:id/messages", (c) => {
  const user = c.get("user") as AuthUser;
  const db = getDb();
  const convId = c.req.param("id");

  const conv = db
    .query("SELECT id, title FROM conversations WHERE id = ? AND user_id = ?")
    .get(convId, user.id) as { id: string; title: string } | null;
  if (!conv) return c.json({ error: "Not found" }, 404);

  return streamSSE(c, async (stream) => {
    try {
      const body = await c.req.json();
      const content = String(body.content || "").trim();
      if (!content) {
        await stream.writeSSE({ data: JSON.stringify({ type: "error", error: "Empty message" }), event: "error" });
        return;
      }

      // Save user message
      const userMsgId = generateId();
      db.query(
        "INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, 'user', ?)"
      ).run(userMsgId, convId, content);
      db.query("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(convId);

      logEvent("message_user", { messageId: userMsgId, contentPreview: content.slice(0, 200) }, convId);

      await stream.writeSSE({
        data: JSON.stringify({ type: "user_message", id: userMsgId, content }),
        event: "message",
      });

      // Auto-title on first message
      const msgCount = (db.query("SELECT COUNT(*) as c FROM messages WHERE conversation_id = ?").get(convId) as any).c;
      if (msgCount === 1 && conv.title === "New conversation") {
        const autoTitle = content.slice(0, 60) + (content.length > 60 ? "..." : "");
        db.query("UPDATE conversations SET title = ? WHERE id = ?").run(autoTitle, convId);
        await stream.writeSSE({
          data: JSON.stringify({ type: "title_update", title: autoTitle }),
          event: "meta",
        });
      }

      // Build message history for AI
      const history = db
        .query(
          "SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at"
        )
        .all(convId) as { role: "user" | "assistant"; content: string }[];

      // Stream AI response
      await stream.writeSSE({
        data: JSON.stringify({ type: "status", status: "thinking" }),
        event: "status",
      });

      let fullResponse = "";
      const assistantMsgId = generateId();

      try {
        for await (const chunk of streamChatCompletion(history, convId)) {
          fullResponse += chunk;
          await stream.writeSSE({
            data: JSON.stringify({ type: "chunk", content: chunk }),
            event: "chunk",
          });
        }

        // Save assistant message
        db.query(
          "INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, 'assistant', ?)"
        ).run(assistantMsgId, convId, fullResponse);
        db.query("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(convId);

        logEvent("message_assistant", {
          messageId: assistantMsgId,
          contentLength: fullResponse.length,
        }, convId);

        await stream.writeSSE({
          data: JSON.stringify({ type: "done", id: assistantMsgId, content: fullResponse }),
          event: "done",
        });
      } catch (err: any) {
        logEvent("ai_stream_error", { error: err.message }, convId);
        await stream.writeSSE({
          data: JSON.stringify({ type: "error", error: err.message }),
          event: "error",
        });
      }
    } catch (err: any) {
      await stream.writeSSE({
        data: JSON.stringify({ type: "error", error: err.message }),
        event: "error",
      });
    }
  });
});

// Get events for a conversation
api.get("/conversations/:id/events", (c) => {
  const user = c.get("user") as AuthUser;
  const db = getDb();
  const id = c.req.param("id");

  const conv = db
    .query("SELECT id FROM conversations WHERE id = ? AND user_id = ?")
    .get(id, user.id);
  if (!conv) return c.json({ error: "Not found" }, 404);

  const events = getEventsByConversation(id);
  return c.json(events);
});

export default api;
