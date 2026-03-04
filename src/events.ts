import { appendFileSync, mkdirSync } from "fs";
import { join } from "path";
import { getDb } from "./db/index.ts";
import { config } from "./config.ts";

export interface AppEvent {
  type: string;
  conversationId?: string;
  data: Record<string, unknown>;
  timestamp: string;
}

export function logEvent(
  type: string,
  data: Record<string, unknown>,
  conversationId?: string
): AppEvent {
  const event: AppEvent = {
    type,
    conversationId,
    data,
    timestamp: new Date().toISOString(),
  };

  // Persist to SQLite
  const db = getDb();
  db.query(
    "INSERT INTO events (conversation_id, type, data, created_at) VALUES (?, ?, ?, ?)"
  ).run(conversationId || null, type, JSON.stringify(data), event.timestamp);

  // Append to JSONL file
  mkdirSync(config.eventsDir, { recursive: true });
  const jsonlPath = join(config.eventsDir, "events.jsonl");
  appendFileSync(jsonlPath, JSON.stringify(event) + "\n");

  return event;
}

export function getEventsByConversation(conversationId: string) {
  const db = getDb();
  return db
    .query(
      "SELECT id, type, data, created_at FROM events WHERE conversation_id = ? ORDER BY id"
    )
    .all(conversationId) as {
    id: number;
    type: string;
    data: string;
    created_at: string;
  }[];
}
