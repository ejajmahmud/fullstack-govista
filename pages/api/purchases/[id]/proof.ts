import type { NextApiRequest } from "next";
import { promises as fs } from "fs";
import formidable, { type File as FormidableFile } from "formidable";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { PurchaseService } from "@/lib/services/PurchaseService";

export const config = {
  api: {
    bodyParser: false,
    sizeLimit: false,
  },
};

async function parseSingleFile(req: NextApiRequest): Promise<FormidableFile> {
  const form = formidable({
    multiples: false,
    maxFileSize: 5 * 1024 * 1024,
    maxTotalFileSize: 6 * 1024 * 1024,
    keepExtensions: true,
  });
  const [, files] = await form.parse(req);
  const proof = Array.isArray(files.proof)
    ? files.proof[0]
    : (files.proof as FormidableFile | undefined);
  if (!proof) throw new Error("PROOF_FIELD_MISSING");
  return proof;
}

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    const id = req.query.id;
    if (typeof id !== "string") {
      return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);
    }
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya user yang dapat upload bukti");
    }

    let file: FormidableFile;
    try {
      file = await parseSingleFile(req);
    } catch (err) {
      const code = (err as Error).message;
      if (code === "PROOF_FIELD_MISSING") {
        return ApiResponse.error(res, code, "File bukti harus disertakan", 400);
      }
      return ApiResponse.error(res, "UPLOAD_FAILED", code, 400);
    }

    await Db.connect();

    try {
      const buffer = await fs.readFile(file.filepath);
      const result = await PurchaseService.submitProof(session.user.id, id, {
        buffer,
        mimeType: file.mimetype || "application/octet-stream",
        sizeBytes: file.size,
        originalFilename: file.originalFilename || "proof",
      });
      ApiResponse.ok(res, result, 201);
    } catch (err) {
      const code = (err as Error).message;
      const map: Record<string, [number, string]> = {
        PURCHASE_NOT_FOUND: [404, "Pembelian tidak ditemukan"],
        FORBIDDEN: [403, "Bukan pembelian Anda"],
        NOT_MANUAL_TRANSFER: [409, "Metode pembayaran bukan manual transfer"],
        PURCHASE_NOT_PENDING: [409, "Pembelian sudah tidak menunggu pembayaran"],
        PROOF_TOO_LARGE: [413, "Ukuran file maksimal 5MB"],
        PROOF_MIME_NOT_ALLOWED: [415, "Hanya gambar (JPG/PNG) atau PDF"],
      };
      const [status, message] = map[code] ?? [500, "Upload bukti gagal"];
      return ApiResponse.error(res, code, message, status);
    }
  })
);
