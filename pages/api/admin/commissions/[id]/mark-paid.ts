import path from "path";
import { promises as fs } from "fs";
import type { NextApiRequest, NextApiResponse } from "next";
import { Types } from "mongoose";
import formidable, { type File as FormidableFile } from "formidable";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { LocalStorage } from "@/lib/storage/local";
import { Commission } from "@/lib/db/models";
import { CommissionService } from "@/lib/services/CommissionService";

export const config = { api: { bodyParser: false } };

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "application/pdf"]);
const EXT_FOR_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/pdf": ".pdf",
};

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

async function parseForm(
  req: NextApiRequest
): Promise<{ paymentRef: string; proof?: FormidableFile }> {
  const form = formidable({
    multiples: false,
    maxFileSize: 5 * 1024 * 1024,
    maxTotalFileSize: 6 * 1024 * 1024,
    keepExtensions: true,
  });
  const [fields, files] = await form.parse(req);
  const proof = Array.isArray(files.proof)
    ? files.proof[0]
    : (files.proof as FormidableFile | undefined);
  return { paymentRef: first(fields.paymentRef).trim(), proof };
}

export default withMethod(
  "POST",
  AuthGuards.withPermission(
    "commissions.manage",
    async (req: NextApiRequest, res: NextApiResponse, session) => {
      const id = req.query.id;
      if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
        return ApiResponse.error(res, "INVALID_PARAM", "id tidak valid", 400);
      }

      let paymentRef: string;
      let proof: FormidableFile | undefined;
      try {
        ({ paymentRef, proof } = await parseForm(req));
      } catch (err) {
        return ApiResponse.error(res, "UPLOAD_FAILED", (err as Error).message, 400);
      }

      if (!paymentRef) {
        return ApiResponse.error(res, "PAYMENT_REF_REQUIRED", "Nomor resi/referensi wajib diisi", 400);
      }

      await Db.connect();

      // Pre-check payability so we never overwrite/orphan proof evidence for a
      // commission that is already paid, cancelled, or missing.
      const existing = await Commission.findById(id).select("status");
      if (!existing) return ApiResponse.error(res, "COMMISSION_NOT_FOUND", "Komisi tidak ditemukan", 404);
      if (existing.status === "paid") return ApiResponse.error(res, "ALREADY_PAID", "Komisi sudah dibayar", 409);
      if (existing.status === "cancelled") return ApiResponse.error(res, "STATUS_CANCELLED", "Komisi sudah dibatalkan", 409);

      let proofKey: string | undefined;
      if (proof) {
        const mime = proof.mimetype || "application/octet-stream";
        if (!ALLOWED_MIME.has(mime)) {
          return ApiResponse.error(res, "PROOF_MIME_NOT_ALLOWED", "Bukti hanya JPG/PNG/PDF", 415);
        }
        const ext = EXT_FOR_MIME[mime] || path.extname(proof.originalFilename || "") || "";
        proofKey = `commission_proof/${id}/${session.user.id}-bukti${ext}`;
        const buffer = await fs.readFile(proof.filepath);
        await LocalStorage.save(proofKey, buffer);
      }

      try {
        await CommissionService.markPaid(
          id,
          { id: session.user.id, email: session.user.email ?? "" },
          paymentRef,
          proofKey
        );
        ApiResponse.ok(res, { done: true });
      } catch (err) {
        // Transition lost a race after our pre-check — remove the just-saved proof.
        if (proofKey) await LocalStorage.delete(proofKey).catch(() => undefined);
        const code = (err as Error).message;
        if (code === "COMMISSION_NOT_FOUND") return ApiResponse.error(res, code, "Komisi tidak ditemukan", 404);
        if (code === "ALREADY_PAID") return ApiResponse.error(res, code, "Komisi sudah dibayar", 409);
        if (code === "STATUS_CANCELLED") return ApiResponse.error(res, code, "Komisi sudah dibatalkan", 409);
        if (code === "STATUS_NOT_PAYABLE") return ApiResponse.error(res, code, "Komisi tidak dapat dibayar", 409);
        throw err;
      }
    }
  )
);
