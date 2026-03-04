import { describe, test, expect } from "bun:test";

describe("streaming", () => {
  test("SSE format parsing", () => {
    const sseData = `event: chunk\ndata: {"type":"chunk","content":"Hello"}\n\n`;

    const lines = sseData.split("\n");
    let event = "";
    let data = "";

    for (const line of lines) {
      if (line.startsWith("event: ")) event = line.slice(7);
      if (line.startsWith("data: ")) data = line.slice(6);
    }

    expect(event).toBe("chunk");
    const parsed = JSON.parse(data);
    expect(parsed.type).toBe("chunk");
    expect(parsed.content).toBe("Hello");
  });

  test("OpenRouter SSE chunk parsing", () => {
    const chunks = [
      'data: {"choices":[{"delta":{"content":"Hello"}}]}',
      'data: {"choices":[{"delta":{"content":" world"}}]}',
      "data: [DONE]",
    ];

    let result = "";
    for (const chunk of chunks) {
      const data = chunk.slice(6);
      if (data === "[DONE]") continue;
      try {
        const parsed = JSON.parse(data);
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) result += delta;
      } catch {}
    }

    expect(result).toBe("Hello world");
  });
});
