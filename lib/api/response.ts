import type { NextApiResponse } from "next";

export type ApiSuccess<T> = { ok: true; data: T };
export type ApiError = { ok: false; error: { code: string; message: string; details?: unknown } };

export class ApiResponse {
  static ok<T>(res: NextApiResponse, data: T, status = 200) {
    res.status(status).json({ ok: true, data } as ApiSuccess<T>);
  }

  static error(
    res: NextApiResponse,
    code: string,
    message: string,
    status = 400,
    details?: unknown
  ) {
    res.status(status).json({ ok: false, error: { code, message, details } } as ApiError);
  }

  static unauthorized(res: NextApiResponse, message = "Sign in required") {
    this.error(res, "UNAUTHENTICATED", message, 401);
  }

  static forbidden(res: NextApiResponse, message = "Insufficient permissions") {
    this.error(res, "FORBIDDEN", message, 403);
  }

  static notFound(res: NextApiResponse, message = "Not found") {
    this.error(res, "NOT_FOUND", message, 404);
  }

  static methodNotAllowed(res: NextApiResponse, allowed: string[]) {
    res.setHeader("Allow", allowed.join(", "));
    this.error(res, "METHOD_NOT_ALLOWED", `Use ${allowed.join(" or ")}`, 405);
  }

  static serverError(res: NextApiResponse, message = "Internal server error", details?: unknown) {
    this.error(res, "INTERNAL", message, 500, details);
  }

  static validationError(res: NextApiResponse, details: unknown) {
    this.error(res, "VALIDATION_ERROR", "Input validation failed", 422, details);
  }
}
