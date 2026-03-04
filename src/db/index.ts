import { Database } from "bun:sqlite";
import { config } from "../config.ts";
import { runMigrations } from "./migrate.ts";
import { mkdirSync } from "fs";
import { dirname } from "path";

let _db: Database | null = null;

export function getDb(dbPath?: string): Database {
  if (_db) return _db;
  const path = dbPath || config.dbPath;
  mkdirSync(dirname(path), { recursive: true });
  runMigrations(path);
  _db = new Database(path);
  _db.exec("PRAGMA journal_mode=WAL");
  _db.exec("PRAGMA foreign_keys=ON");
  return _db;
}

export function closeDb() {
  if (_db) {
    _db.close();
    _db = null;
  }
}

export function setDb(db: Database) {
  _db = db;
}

export function resetDb() {
  _db = null;
}

export function generateId(): string {
  return crypto.randomUUID();
}
