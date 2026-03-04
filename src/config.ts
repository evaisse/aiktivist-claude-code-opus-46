export const config = {
  port: parseInt(process.env.PORT || "3000", 10),
  dbPath: process.env.DB_PATH || "./data/aiktivist.db",
  eventsDir: process.env.EVENTS_DIR || "./data",
  openrouter: {
    apiKey: process.env.OPENROUTER_API_KEY || "",
    baseUrl: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
    model: process.env.OPENROUTER_MODEL || "google/gemini-3-flash-preview",
  },
  admin: {
    username: process.env.ADMIN_USERNAME || "admin",
    password: process.env.ADMIN_PASSWORD || "admin",
  },
  sessionMaxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};
