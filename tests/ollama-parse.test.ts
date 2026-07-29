import { describe, it, expect } from "vitest";
import { extractDelta } from "@/lib/ai/llm";

describe("extractDelta", () => {
  it("returns the message content of a streaming NDJSON line", () => {
    const line = JSON.stringify({ message: { role: "assistant", content: "Halo" }, done: false });
    expect(extractDelta(line)).toBe("Halo");
  });

  it("returns empty string for a done line without content", () => {
    const line = JSON.stringify({ message: { role: "assistant", content: "" }, done: true });
    expect(extractDelta(line)).toBe("");
  });

  it("returns empty string for a blank line", () => {
    expect(extractDelta("")).toBe("");
    expect(extractDelta("   ")).toBe("");
  });

  it("returns empty string for malformed JSON", () => {
    expect(extractDelta("{not json")).toBe("");
  });

  it("returns empty string when message.content is missing or not a string", () => {
    expect(extractDelta(JSON.stringify({ done: true }))).toBe("");
    expect(extractDelta(JSON.stringify({ message: { content: 5 } }))).toBe("");
  });
});
