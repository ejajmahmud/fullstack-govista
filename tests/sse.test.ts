import { describe, it, expect } from "vitest";
import { initSse } from "@/lib/sse";

function fakeReqRes() {
  const writes: string[] = [];
  const closers: Array<() => void> = [];
  const req = {
    on: (ev: string, cb: () => void) => {
      if (ev === "close") closers.push(cb);
    },
  };
  const res = {
    writeHead: () => res,
    write: (s: string) => {
      writes.push(s);
      return true;
    },
    flush: () => {},
    end: () => {},
  };
  return { req, res, writes, closers };
}

describe("initSse", () => {
  it("send writes an SSE data frame with JSON + double newline", () => {
    const { req, res, writes } = fakeReqRes();
    const sse = initSse(req as never, res as never);
    sse.send({ a: 1 });
    expect(writes[writes.length - 1]).toBe('data: {"a":1}\n\n');
  });

  it("comment writes a colon-prefixed frame", () => {
    const { req, res, writes } = fakeReqRes();
    const sse = initSse(req as never, res as never);
    sse.comment("ping");
    expect(writes[writes.length - 1]).toBe(":ping\n\n");
  });

  it("onClose registers a close handler that fires on req close", () => {
    const { req, res, closers } = fakeReqRes();
    const sse = initSse(req as never, res as never);
    let hit = false;
    sse.onClose(() => {
      hit = true;
    });
    closers.forEach((c) => c());
    expect(hit).toBe(true);
  });
});
