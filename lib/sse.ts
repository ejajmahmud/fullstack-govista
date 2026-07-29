import type { NextApiRequest, NextApiResponse } from "next";

export type SseChannel = {
  send: (event: object) => void;
  comment: (text: string) => void;
  onClose: (cb: () => void) => void;
};

export function initSse(req: NextApiRequest, res: NextApiResponse): SseChannel {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  const flush = () => {
    const f = (res as unknown as { flush?: () => void }).flush;
    if (typeof f === "function") f.call(res);
  };

  const send = (event: object) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
    flush();
  };

  const comment = (text: string) => {
    res.write(`:${text}\n\n`);
    flush();
  };

  const onClose = (cb: () => void) => {
    req.on("close", cb);
  };

  return { send, comment, onClose };
}
