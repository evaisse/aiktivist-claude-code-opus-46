import { getDb, generateId } from "./index.ts";
import { config } from "../config.ts";

async function seed() {
  const db = getDb();

  const existing = db
    .query("SELECT id FROM users WHERE username = ?")
    .get(config.admin.username);

  if (existing) {
    console.log(`User '${config.admin.username}' already exists, skipping`);
    return;
  }

  const hash = await Bun.password.hash(config.admin.password, {
    algorithm: "bcrypt",
    cost: 10,
  });

  const userId = generateId();
  db.query("INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)").run(
    userId,
    config.admin.username,
    hash
  );

  console.log(`Created admin user '${config.admin.username}'`);
}

seed().catch(console.error);
