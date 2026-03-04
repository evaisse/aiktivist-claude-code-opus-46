import { config } from "./config.ts";
import { logEvent } from "./events.ts";

interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export async function* streamChatCompletion(
  messages: ChatMessage[],
  conversationId: string
): AsyncGenerator<string> {
  const url = `${config.openrouter.baseUrl}/chat/completions`;

  const body = {
    model: config.openrouter.model,
    messages,
    stream: true,
  };

  logEvent("ai_request", {
    model: config.openrouter.model,
    messageCount: messages.length,
    lastMessage: messages[messages.length - 1]?.content.slice(0, 200),
  }, conversationId);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.openrouter.apiKey}`,
      "HTTP-Referer": "https://aiktivist.fly.dev",
      "X-Title": "aiktivist",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    logEvent("ai_error", {
      status: response.status,
      error: errorText,
    }, conversationId);
    throw new Error(`OpenRouter error ${response.status}: ${errorText}`);
  }

  if (!response.body) {
    throw new Error("No response body from OpenRouter");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullContent = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("data: ")) continue;
        const data = trimmed.slice(6);
        if (data === "[DONE]") continue;

        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullContent += delta;
            yield delta;
          }
        } catch {
          // skip malformed chunks
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  logEvent("ai_response", {
    model: config.openrouter.model,
    contentLength: fullContent.length,
    contentPreview: fullContent.slice(0, 200),
  }, conversationId);
}
