import type { NextApiRequest, NextApiResponse } from "next";
import { ApiResponse } from "./response";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export function withMethod(
  methods: Method | Method[],
  handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void> | void
) {
  const allowed = Array.isArray(methods) ? methods : [methods];
  return async (req: NextApiRequest, res: NextApiResponse) => {
    if (!allowed.includes(req.method as Method)) {
      return ApiResponse.methodNotAllowed(res, allowed);
    }
    try {
      await handler(req, res);
    } catch (err) {
      console.error("[api] unhandled error:", err);
      ApiResponse.serverError(res, (err as Error).message);
    }
  };
}
