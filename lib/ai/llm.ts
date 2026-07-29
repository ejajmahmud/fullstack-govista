import { env } from "@/lib/env";

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmGenerateOpts {
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface LlmClient {
  generateStream(messages: LlmMessage[], opts?: LlmGenerateOpts): AsyncIterable<string>;
}

export function extractDelta(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return "";
  try {
    const obj = JSON.parse(trimmed) as { message?: { content?: unknown } };
    const content = obj?.message?.content;
    return typeof content === "string" ? content : "";
  } catch {
    return "";
  }
}

export class OllamaClient implements LlmClient {
  async *generateStream(messages: LlmMessage[], opts?: LlmGenerateOpts): AsyncIterable<string> {
    const body: Record<string, unknown> = {
      model: env.OLLAMA_MODEL,
      messages,
      stream: true,
    };
    if (opts?.maxTokens) body.options = { num_predict: opts.maxTokens };

    const res = await fetch(`${env.OLLAMA_BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: opts?.signal,
    });
    if (!res.ok || !res.body) throw new Error(`ollama http ${res.status}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx = buffer.indexOf("\n");
      while (idx >= 0) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        const delta = extractDelta(line);
        if (delta) yield delta;
        idx = buffer.indexOf("\n");
      }
    }
    const tail = extractDelta(buffer);
    if (tail) yield tail;
  }
}

let client: LlmClient | null = null;

export function getLlm(): LlmClient {
  if (!client) client = new OllamaClient();
  return client;
}
