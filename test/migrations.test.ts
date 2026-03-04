import { describe, test, expect } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync, unlinkSync, mkdirSync } from "fs";

describe("migrations", () => {
  const testDbPath = "./data/test_migration.db";

  test("migrations create all tables on clean database", async () => {
    // Clean up
    if (existsSync(testDbPath)) unlinkSync(testDbPath);
    mkdirSync("./data", { recursive: true });

    // Import and run migration
    const { runMigrations } = await import("../src/db/migrate.ts");
    runMigrations(testDbPath);

    const db = new Database(testDbPath);

    // Check all tables exist
    const tables = db.query(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    ).all() as { name: string }[];

    const tableNames = tables.map(t => t.name);
    expect(tableNames).toContain("users");
    expect(tableNames).toContain("sessions");
    expect(tableNames).toContain("conversations");
    expect(tableNames).toContain("messages");
    expect(tableNames).toContain("events");
    expect(tableNames).toContain("_migrations");

    // Check migration was recorded
    const migrations = db.query("SELECT * FROM _migrations").all() as any[];
    expect(migrations.length).toBe(1);
    expect(migrations[0].version).toBe(1);

    db.close();
    unlinkSync(testDbPath);
  });

  test("migrations are idempotent", async () => {
    if (existsSync(testDbPath)) unlinkSync(testDbPath);
    mkdirSync("./data", { recursive: true });

    const { runMigrations } = await import("../src/db/migrate.ts");
    runMigrations(testDbPath);
    runMigrations(testDbPath); // Run again

    const db = new Database(testDbPath);
    const migrations = db.query("SELECT * FROM _migrations").all() as any[];
    expect(migrations.length).toBe(1); // Still only 1

    db.close();
    unlinkSync(testDbPath);
  });
});
