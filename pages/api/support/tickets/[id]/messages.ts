import type { NextApiRequest } from "next";
import { Types } from "mongoose";
import { promises as fs } from "fs";
import path from "path";
import formidable, { type File as FormidableFile } from "formidable";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PermissionMatrix } from "@/lib/auth/permissions";
import { LocalStorage } from "@/lib/storage/local";
import { SupportTicketService } from "@/lib/services/SupportTicketService";
import { SupportTicket } from "@/lib/db/models";

export const config = { api: { bodyParser: false, sizeLimit: false } };

const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "application/pdf"]);
const MAX_FILE_BYTES = 5 * 1024 * 1024;

type ParsedInput = { body: string; files: FormidableFile[] };

async function readJson(req: NextApiRequest): Promise<ParsedInput> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return { body: "", files: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("INVALID_JSON");
  }
  const body = parsed && typeof (parsed as { body?: unknown }).body === "string"
    ? (parsed as { body: string }).body
    : "";
  return { body, files: [] };
}

async function readMultipart(req: NextApiRequest): Promise<ParsedInput> {
  const form = formidable({
    multiples: true,
    maxFileSize: MAX_FILE_BYTES,
    maxTotalFileSize: MAX_FILE_BYTES * 3,
    keepExtensions: true,
  });
  const [fields, files] = await form.parse(req);
  const bodyField = Array.isArray(fields.body) ? fields.body[0] : fields.body;
  const raw = files.attachments;
  const list: FormidableFile[] = Array.isArray(raw)
    ? raw
    : raw
    ? [raw as FormidableFile]
    : [];
  return { body: typeof bodyField === "string" ? bodyField : "", files: list };
}

function sanitizeName(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120) || "file";
}

export default withMethod(
  ["GET", "POST"],
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    if (!Types.ObjectId.isValid(id)) {
      return ApiResponse.notFound(res);
    }

    await Db.connect();

    if (req.method === "GET") {
      const ticket = await SupportTicket.findById(id).select("userId").lean();
      if (!ticket) return ApiResponse.notFound(res);
      if (
        !SupportTicketService.canViewTicket(ticket, {
          id: session.user.id,
          role: session.user.role,
        })
      ) {
        return ApiResponse.notFound(res);
      }
      const after = typeof req.query.after === "string" ? req.query.after : undefined;
      const messages = await SupportTicketService.messagesSince(id, after);
      return ApiResponse.ok(res, { messages });
    }

    const role = session.user.role;
    const senderRole: "user" | "staff" = role === "user" ? "user" : "staff";
    if (role !== "user" && !PermissionMatrix.can(role, "tickets.handle")) {
      return ApiResponse.forbidden(res);
    }

    const ticket = await SupportTicket.findById(id).select("userId").lean();
    if (!ticket) return ApiResponse.notFound(res);
    if (
      !SupportTicketService.canViewTicket(ticket, {
        id: session.user.id,
        role: session.user.role,
      })
    ) {
      return ApiResponse.notFound(res);
    }

    const contentType = req.headers["content-type"] ?? "";
    let input: ParsedInput;
    try {
      input = contentType.includes("multipart/form-data")
        ? await readMultipart(req)
        : await readJson(req);
    } catch (err) {
      const code = (err as Error).message;
      if (code === "INVALID_JSON") {
        return ApiResponse.error(res, code, "Format permintaan tidak valid", 400);
      }
      if (code.includes("maxFileSize") || code.includes("maxTotalFileSize")) {
        return ApiResponse.error(res, "FILE_TOO_LARGE", "Ukuran file maksimal 5MB", 413);
      }
      return ApiResponse.error(res, "UPLOAD_FAILED", code, 400);
    }

    for (const file of input.files) {
      const mime = file.mimetype || "application/octet-stream";
      if (!ALLOWED_MIME.has(mime)) {
        return ApiResponse.error(
          res,
          "MIME_NOT_ALLOWED",
          "Hanya gambar (JPG/PNG) atau PDF",
          415
        );
      }
      if (file.size > MAX_FILE_BYTES) {
        return ApiResponse.error(res, "FILE_TOO_LARGE", "Ukuran file maksimal 5MB", 413);
      }
    }

    const body = input.body.trim();
    if (!body && input.files.length === 0) {
      return ApiResponse.error(res, "EMPTY_MESSAGE", "Pesan atau lampiran wajib diisi", 400);
    }

    const attachments: { fileKey: string; mime: string; name: string; size: number }[] = [];
    for (const file of input.files) {
      const buffer = await fs.readFile(file.filepath);
      const original = sanitizeName(file.originalFilename || "file");
      const fileKey = path.posix.join("support", id, `${Date.now()}-${original}`);
      await LocalStorage.save(fileKey, buffer);
      attachments.push({
        fileKey,
        mime: file.mimetype || "application/octet-stream",
        name: original,
        size: file.size,
      });
    }

    try {
      const message = await SupportTicketService.postMessage(
        id,
        { id: session.user.id, role: senderRole },
        { body, attachments }
      );
      return ApiResponse.ok(res, { message }, 201);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        TICKET_NOT_FOUND: [404, "Tiket tidak ditemukan"],
        FORBIDDEN: [403, "Bukan tiket Anda"],
      };
      const [status, message] = map[code] ?? [500, "Gagal mengirim pesan"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
