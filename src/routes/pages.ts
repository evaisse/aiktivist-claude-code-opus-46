import { Hono } from "hono";
import type { AuthUser } from "../auth.ts";

const pages = new Hono();

pages.get("/", (c) => {
  const user = c.get("user") as AuthUser;
  return c.html(appShell(user));
});

pages.get("/c/:id", (c) => {
  const user = c.get("user") as AuthUser;
  return c.html(appShell(user, c.req.param("id")));
});

function appShell(user: AuthUser, conversationId?: string) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>aiktivist</title>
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
    html, body { height: 100%; }
    body {
      background: var(--bg-main);
      color: var(--fg-main);
      font-family: 'JetBrains Mono', 'IBM Plex Mono', 'Fira Code', monospace;
      font-size: 14px;
      line-height: 1.5;
      display: flex;
      overflow: hidden;
    }

    /* Sidebar */
    .sidebar {
      width: 260px;
      min-width: 260px;
      background: var(--bg-panel);
      border-right: 1px solid var(--border-subtle);
      display: flex;
      flex-direction: column;
      height: 100vh;
    }
    .sidebar-header {
      padding: 1rem;
      border-bottom: 1px solid var(--border-subtle);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .sidebar-header h1 {
      font-size: 15px;
      font-weight: 600;
      color: var(--accent-user);
    }
    .btn-new {
      background: none;
      border: 1px solid var(--border-subtle);
      color: var(--fg-muted);
      font-family: inherit;
      font-size: 12px;
      padding: 4px 10px;
      cursor: pointer;
    }
    .btn-new:hover { color: var(--accent-user); border-color: var(--accent-user); }

    .conv-list {
      flex: 1;
      overflow-y: auto;
      padding: 0.5rem 0;
    }
    .conv-item {
      padding: 0.5rem 1rem;
      cursor: pointer;
      font-size: 13px;
      color: var(--fg-muted);
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-left: 2px solid transparent;
    }
    .conv-item:hover { background: rgba(255,255,255,0.03); color: var(--fg-main); }
    .conv-item.active { border-left-color: var(--accent-user); color: var(--fg-main); background: rgba(140,207,47,0.05); }
    .conv-item .title { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .conv-actions {
      display: none;
      gap: 4px;
      margin-left: 8px;
    }
    .conv-item:hover .conv-actions { display: flex; }
    .conv-action {
      background: none;
      border: none;
      color: var(--fg-muted);
      cursor: pointer;
      font-size: 11px;
      padding: 2px;
    }
    .conv-action:hover { color: #ef4444; }

    .sidebar-footer {
      padding: 0.75rem 1rem;
      border-top: 1px solid var(--border-subtle);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: var(--fg-muted);
    }
    .btn-logout {
      background: none;
      border: none;
      color: var(--fg-muted);
      cursor: pointer;
      font-family: inherit;
      font-size: 12px;
    }
    .btn-logout:hover { color: #ef4444; }

    /* Main area */
    .main {
      flex: 1;
      display: flex;
      flex-direction: column;
      height: 100vh;
      min-width: 0;
    }
    .main-header {
      padding: 0.75rem 1.5rem;
      border-bottom: 1px solid var(--border-subtle);
      font-size: 13px;
      color: var(--fg-muted);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .conv-title-display {
      color: var(--fg-main);
      font-weight: 500;
    }

    .messages {
      flex: 1;
      overflow-y: auto;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .empty-state {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--fg-muted);
      font-size: 13px;
      font-style: italic;
    }

    .msg {
      max-width: 85%;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .msg-user {
      color: var(--accent-user);
    }
    .msg-user::before {
      content: "> ";
      color: var(--fg-muted);
    }
    .msg-assistant {
      color: var(--fg-main);
      padding-left: 0.5rem;
      border-left: 2px solid var(--border-subtle);
    }
    .msg-status {
      color: var(--fg-muted);
      font-style: italic;
      font-size: 12px;
    }
    .msg-error {
      color: #ef4444;
      font-size: 12px;
    }

    /* Input area */
    .input-area {
      padding: 1rem 1.5rem;
      border-top: 1px solid var(--border-subtle);
      display: flex;
      gap: 0.5rem;
    }
    .input-area textarea {
      flex: 1;
      background: var(--bg-panel);
      border: 1px solid var(--border-subtle);
      color: var(--accent-user);
      padding: 0.5rem;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.5;
      resize: none;
      outline: none;
      min-height: 40px;
      max-height: 200px;
    }
    .input-area textarea:focus { border-color: var(--accent-user); }
    .input-area textarea::placeholder { color: var(--fg-muted); }
    .btn-send {
      background: var(--accent-user);
      color: var(--bg-main);
      border: none;
      padding: 0 1rem;
      font-family: inherit;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
      align-self: flex-end;
      height: 40px;
    }
    .btn-send:hover { opacity: 0.9; }
    .btn-send:disabled { opacity: 0.4; cursor: default; }

    /* Events panel toggle */
    .events-toggle {
      background: none;
      border: 1px solid var(--border-subtle);
      color: var(--fg-muted);
      font-family: inherit;
      font-size: 11px;
      padding: 2px 8px;
      cursor: pointer;
    }
    .events-toggle:hover { color: var(--accent-link); border-color: var(--accent-link); }

    .events-panel {
      display: none;
      width: 320px;
      min-width: 320px;
      background: var(--bg-panel);
      border-left: 1px solid var(--border-subtle);
      height: 100vh;
      overflow-y: auto;
      font-size: 11px;
      padding: 0.75rem;
      color: var(--fg-muted);
    }
    .events-panel.open { display: block; }
    .events-panel h3 {
      font-size: 12px;
      font-weight: 500;
      color: var(--accent-keyword);
      margin-bottom: 0.5rem;
    }
    .event-entry {
      padding: 4px 0;
      border-bottom: 1px solid var(--border-subtle);
    }
    .event-type { color: var(--accent-keyword); }
    .event-time { color: var(--fg-muted); font-size: 10px; }

    /* Mobile */
    @media (max-width: 768px) {
      .sidebar { position: fixed; left: -260px; z-index: 100; transition: left 0.2s; }
      .sidebar.open { left: 0; }
      .events-panel { display: none !important; }
      .mobile-menu {
        display: block;
        background: none;
        border: none;
        color: var(--fg-muted);
        font-size: 18px;
        cursor: pointer;
        padding: 0;
      }
    }
    @media (min-width: 769px) {
      .mobile-menu { display: none; }
    }

    /* Scrollbar styling */
    ::-webkit-scrollbar { width: 6px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: var(--border-subtle); border-radius: 3px; }
    ::-webkit-scrollbar-thumb:hover { background: var(--fg-muted); }
  </style>
</head>
<body>
  <aside class="sidebar" id="sidebar">
    <div class="sidebar-header">
      <h1>aiktivist</h1>
      <button class="btn-new" onclick="newConversation()">+ new</button>
    </div>
    <div class="conv-list" id="convList"></div>
    <div class="sidebar-footer">
      <span>${user.username}</span>
      <form method="POST" action="/logout" style="display:inline">
        <button class="btn-logout" type="submit">logout</button>
      </form>
    </div>
  </aside>

  <main class="main" id="mainArea">
    <div class="main-header">
      <div>
        <button class="mobile-menu" onclick="toggleSidebar()">&#9776;</button>
        <span class="conv-title-display" id="convTitle">aiktivist</span>
      </div>
      <button class="events-toggle" id="eventsToggle" onclick="toggleEvents()" style="display:none">events</button>
    </div>
    <div class="messages" id="messages">
      <div class="empty-state" id="emptyState">select or create a conversation to begin</div>
    </div>
    <div class="input-area" id="inputArea" style="display:none">
      <textarea id="msgInput" placeholder="type a message..." rows="1"
        onkeydown="handleInputKey(event)"></textarea>
      <button class="btn-send" id="btnSend" onclick="sendMessage()">send</button>
    </div>
  </main>

  <aside class="events-panel" id="eventsPanel">
    <h3>events log</h3>
    <div id="eventsList"></div>
  </aside>

  <script>
    let currentConvId = ${conversationId ? `"${conversationId}"` : "null"};
    let sending = false;

    // Auto-resize textarea
    const msgInput = document.getElementById("msgInput");
    msgInput.addEventListener("input", () => {
      msgInput.style.height = "auto";
      msgInput.style.height = Math.min(msgInput.scrollHeight, 200) + "px";
    });

    function handleInputKey(e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    }

    async function loadConversations() {
      const res = await fetch("/api/conversations");
      if (res.status === 401) { window.location = "/login"; return; }
      const convs = await res.json();
      const list = document.getElementById("convList");
      list.innerHTML = convs.map(c => \`
        <div class="conv-item \${c.id === currentConvId ? 'active' : ''}"
             onclick="openConversation('\${c.id}')">
          <span class="title">\${escapeHtml(c.title)}</span>
          <span class="conv-actions">
            <button class="conv-action" onclick="event.stopPropagation();archiveConv('\${c.id}')" title="archive">&#128451;</button>
            <button class="conv-action" onclick="event.stopPropagation();deleteConv('\${c.id}')" title="delete">&#10005;</button>
          </span>
        </div>
      \`).join("");
    }

    async function newConversation() {
      const res = await fetch("/api/conversations", { method: "POST" });
      const data = await res.json();
      currentConvId = data.id;
      history.pushState(null, "", "/c/" + data.id);
      await loadConversations();
      openConversation(data.id);
    }

    async function openConversation(id) {
      currentConvId = id;
      history.pushState(null, "", "/c/" + id);

      document.getElementById("emptyState").style.display = "none";
      document.getElementById("inputArea").style.display = "flex";
      document.getElementById("eventsToggle").style.display = "inline";

      // Highlight active
      document.querySelectorAll(".conv-item").forEach(el => {
        el.classList.toggle("active", el.onclick.toString().includes(id));
      });
      await loadConversations();

      // Load messages
      const res = await fetch("/api/conversations/" + id + "/messages");
      const msgs = await res.json();
      const container = document.getElementById("messages");
      container.innerHTML = "";
      msgs.forEach(m => appendMessage(m.role, m.content));
      scrollToBottom();

      // Load conversation title
      const convRes = await fetch("/api/conversations/" + id);
      const conv = await convRes.json();
      document.getElementById("convTitle").textContent = conv.title || "conversation";

      msgInput.focus();
    }

    async function sendMessage() {
      if (sending) return;
      const content = msgInput.value.trim();
      if (!content || !currentConvId) return;

      sending = true;
      document.getElementById("btnSend").disabled = true;
      msgInput.value = "";
      msgInput.style.height = "auto";

      appendMessage("user", content);
      const statusEl = appendStatus("thinking...");
      scrollToBottom();

      try {
        const res = await fetch("/api/conversations/" + currentConvId + "/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        });

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let assistantEl = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6);
            try {
              const evt = JSON.parse(raw);

              if (evt.type === "status") {
                statusEl.textContent = evt.status + "...";
              } else if (evt.type === "chunk") {
                if (!assistantEl) {
                  statusEl.remove();
                  assistantEl = appendMessage("assistant", "");
                }
                assistantEl.textContent += evt.content;
                scrollToBottom();
              } else if (evt.type === "done") {
                if (!assistantEl) {
                  statusEl.remove();
                  assistantEl = appendMessage("assistant", evt.content);
                }
              } else if (evt.type === "title_update") {
                document.getElementById("convTitle").textContent = evt.title;
                loadConversations();
              } else if (evt.type === "error") {
                statusEl.remove();
                appendError(evt.error);
              }
            } catch {}
          }
        }
        if (statusEl.parentNode) statusEl.remove();
      } catch (err) {
        statusEl.remove();
        appendError(err.message);
      }

      sending = false;
      document.getElementById("btnSend").disabled = false;
      msgInput.focus();
    }

    function appendMessage(role, content) {
      const container = document.getElementById("messages");
      const div = document.createElement("div");
      div.className = "msg msg-" + role;
      div.textContent = content;
      container.appendChild(div);
      return div;
    }

    function appendStatus(text) {
      const container = document.getElementById("messages");
      const div = document.createElement("div");
      div.className = "msg-status";
      div.textContent = text;
      container.appendChild(div);
      return div;
    }

    function appendError(text) {
      const container = document.getElementById("messages");
      const div = document.createElement("div");
      div.className = "msg-error";
      div.textContent = "error: " + text;
      container.appendChild(div);
    }

    function scrollToBottom() {
      const c = document.getElementById("messages");
      c.scrollTop = c.scrollHeight;
    }

    async function archiveConv(id) {
      await fetch("/api/conversations/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: true }),
      });
      if (currentConvId === id) {
        currentConvId = null;
        document.getElementById("messages").innerHTML = '<div class="empty-state">select or create a conversation</div>';
        document.getElementById("inputArea").style.display = "none";
        history.pushState(null, "", "/");
      }
      loadConversations();
    }

    async function deleteConv(id) {
      if (!confirm("Delete this conversation?")) return;
      await fetch("/api/conversations/" + id, { method: "DELETE" });
      if (currentConvId === id) {
        currentConvId = null;
        document.getElementById("messages").innerHTML = '<div class="empty-state">select or create a conversation</div>';
        document.getElementById("inputArea").style.display = "none";
        history.pushState(null, "", "/");
      }
      loadConversations();
    }

    async function toggleEvents() {
      const panel = document.getElementById("eventsPanel");
      panel.classList.toggle("open");
      if (panel.classList.contains("open") && currentConvId) {
        const res = await fetch("/api/conversations/" + currentConvId + "/events");
        const events = await res.json();
        document.getElementById("eventsList").innerHTML = events.map(e => {
          const data = JSON.parse(e.data);
          return \`<div class="event-entry">
            <span class="event-type">\${escapeHtml(e.type)}</span>
            <span class="event-time">\${e.created_at}</span>
            <div>\${escapeHtml(JSON.stringify(data).slice(0, 120))}</div>
          </div>\`;
        }).join("");
      }
    }

    function toggleSidebar() {
      document.getElementById("sidebar").classList.toggle("open");
    }

    function escapeHtml(str) {
      const d = document.createElement("div");
      d.textContent = str;
      return d.innerHTML;
    }

    // Handle browser back/forward
    window.addEventListener("popstate", () => {
      const match = location.pathname.match(/^\\/c\\/(.+)$/);
      if (match) {
        openConversation(match[1]);
      } else {
        currentConvId = null;
        document.getElementById("messages").innerHTML = '<div class="empty-state">select or create a conversation</div>';
        document.getElementById("inputArea").style.display = "none";
        document.getElementById("convTitle").textContent = "aiktivist";
      }
    });

    // Init
    loadConversations();
    if (currentConvId) {
      openConversation(currentConvId);
    }
  </script>
</body>
</html>`;
}

export default pages;
