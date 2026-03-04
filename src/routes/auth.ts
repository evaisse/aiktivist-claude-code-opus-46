import { Hono } from "hono";
import { login, createSession, deleteSession, setSessionCookie, getUserFromSession } from "../auth.ts";
import { getCookie, deleteCookie } from "hono/cookie";
import { logEvent } from "../events.ts";

const authRoutes = new Hono();

// Login page
authRoutes.get("/login", (c) => {
  const sessionId = getCookie(c, "sid");
  if (sessionId) {
    if (getUserFromSession(sessionId)) {
      return c.redirect("/");
    }
  }
  return c.html(loginPage());
});

// Login handler
authRoutes.post("/login", async (c) => {
  const body = await c.req.parseBody();
  const username = String(body.username || "");
  const password = String(body.password || "");

  const user = await login(username, password);

  if (!user) {
    logEvent("auth_failed", { username });
    return c.html(loginPage("Invalid username or password"), 401);
  }

  const sessionId = createSession(user.id);
  setSessionCookie(c, sessionId);
  logEvent("auth_login", { userId: user.id, username: user.username });

  return c.redirect("/");
});

// Logout handler
authRoutes.post("/logout", (c) => {
  const sessionId = getCookie(c, "sid");
  if (sessionId) {
    deleteSession(sessionId);
    deleteCookie(c, "sid");
    logEvent("auth_logout", { sessionId: sessionId.slice(0, 8) + "..." });
  }
  return c.redirect("/login");
});

function loginPage(error?: string) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>aiktivist - login</title>
  <style>
    :root {
      --bg-main: #151816;
      --bg-panel: #1b1f1d;
      --fg-main: #f1f3ee;
      --fg-muted: #8a9188;
      --accent-user: #8ccf2f;
      --accent-keyword: #f0d44a;
      --accent-link: #4aa3ff;
      --border-subtle: #2c3230;
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: var(--bg-main);
      color: var(--fg-main);
      font-family: 'JetBrains Mono', 'IBM Plex Mono', 'Fira Code', monospace;
      font-size: 14px;
      line-height: 1.5;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
    }
    .login-box {
      background: var(--bg-panel);
      border: 1px solid var(--border-subtle);
      padding: 2rem;
      width: 100%;
      max-width: 360px;
    }
    h1 {
      font-size: 16px;
      font-weight: 400;
      color: var(--accent-user);
      margin-bottom: 1.5rem;
    }
    h1 span { color: var(--fg-muted); }
    label {
      display: block;
      color: var(--fg-muted);
      font-size: 12px;
      margin-bottom: 0.25rem;
      margin-top: 1rem;
    }
    input {
      width: 100%;
      background: var(--bg-main);
      border: 1px solid var(--border-subtle);
      color: var(--fg-main);
      padding: 0.5rem;
      font-family: inherit;
      font-size: 14px;
      outline: none;
    }
    input:focus { border-color: var(--accent-user); }
    button {
      width: 100%;
      margin-top: 1.5rem;
      background: var(--accent-user);
      color: var(--bg-main);
      border: none;
      padding: 0.5rem;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { opacity: 0.9; }
    .error {
      color: #ef4444;
      font-size: 12px;
      margin-top: 0.75rem;
    }
  </style>
</head>
<body>
  <div class="login-box">
    <h1>aiktivist <span>// login</span></h1>
    <form method="POST" action="/login">
      <label>username</label>
      <input type="text" name="username" autocomplete="username" autofocus required>
      <label>password</label>
      <input type="password" name="password" autocomplete="current-password" required>
      ${error ? `<div class="error">${error}</div>` : ""}
      <button type="submit">authenticate</button>
    </form>
  </div>
</body>
</html>`;
}

export default authRoutes;
