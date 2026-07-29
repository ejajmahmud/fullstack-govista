import type { NextApiRequest } from "next";
import { promises as fs } from "fs";
import formidable, { type File as FormidableFile } from "formidable";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { KycService, type KycFileInput } from "@/lib/services/KycService";

export const config = {
  api: {
    bodyParser: false,
    sizeLimit: false,
  },
};

async function parseMultipart(
  req: NextApiRequest
): Promise<{ ktp?: FormidableFile; selfie?: FormidableFile }> {
  const form = formidable({
    multiples: false,
    maxFileSize: 5 * 1024 * 1024,
    maxTotalFileSize: 12 * 1024 * 1024,
    keepExtensions: true,
  });

  const [, files] = await form.parse(req);
  const ktp = Array.isArray(files.ktp) ? files.ktp[0] : (files.ktp as FormidableFile | undefined);
  const selfie = Array.isArray(files.selfie)
    ? files.selfie[0]
    : (files.selfie as FormidableFile | undefined);
  return { ktp, selfie };
}

async function fileToInput(
  file: FormidableFile,
  docType: "ktp" | "selfie"
): Promise<KycFileInput> {
  const buffer = await fs.readFile(file.filepath);
  return {
    docType,
    buffer,
    originalFilename: file.originalFilename || `${docType}-upload`,
    mimeType: file.mimetype || "application/octet-stream",
    sizeBytes: file.size,
  };
}

/**
 * Re-upload only — used from /kyc-status when admin has rejected a prior
 * submission. Reuses existing profile fields; only KTP + selfie are accepted.
 *
 * Uses `withAuth` rather than `withStatus(["kyc_rejected"])` because the JWT
 * session can carry a stale status (e.g. user signed in during onboarding,
 * session still says `pending_onboarding`, but DB has progressed through
 * pending_kyc_review → kyc_rejected). KycService.resubmitDocs reads the live
 * status from DB and rejects anything other than `kyc_rejected` with
 * STATUS_NOT_ALLOWED, which is the authoritative check.
 */
export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req, res, session) => {
    let parsed: { ktp?: FormidableFile; selfie?: FormidableFile };
    try {
      parsed = await parseMultipart(req);
    } catch (err) {
      const code = (err as Error).message;
      return ApiResponse.error(res, code, code, 400);
    }

    if (!parsed.ktp || !parsed.selfie) {
      return ApiResponse.error(
        res,
        "KYC_INCOMPLETE_DOCUMENTS",
        "KTP dan selfie wajib diunggah",
        400
      );
    }

    await Db.connect();

    try {
      const ktpInput = await fileToInput(parsed.ktp, "ktp");
      const selfieInput = await fileToInput(parsed.selfie, "selfie");
      const result = await KycService.resubmitDocs(session.user.id, [ktpInput, selfieInput]);

      ApiResponse.ok(res, {
        kycSubmittedAt: result.kycSubmittedAt,
        redirect: "/dashboard?just_submitted=1",
      });
    } catch (err) {
      const code = (err as Error).message;
      if (code.startsWith("KYC_FILE_TOO_LARGE")) {
        return ApiResponse.error(res, "KYC_FILE_TOO_LARGE", "Ukuran file maksimum 5MB", 400, { code });
      }
      if (code.startsWith("KYC_FILE_TYPE_INVALID")) {
        return ApiResponse.error(res, "KYC_FILE_TYPE_INVALID", "Tipe file tidak didukung", 400, { code });
      }
      if (code.startsWith("KYC_FILE_EMPTY")) {
        return ApiResponse.error(res, "KYC_FILE_EMPTY", "File kosong", 400, { code });
      }
      if (code === "KYC_INCOMPLETE_DOCUMENTS") {
        return ApiResponse.error(res, "KYC_INCOMPLETE_DOCUMENTS", "KTP dan selfie wajib", 400);
      }
      if (code.startsWith("STATUS_NOT_ALLOWED")) {
        return ApiResponse.error(res, "STATUS_NOT_ALLOWED", code, 409);
      }
      if (code === "USER_NOT_FOUND") {
        return ApiResponse.notFound(res, "User tidak ditemukan");
      }
      throw err;
    }
  })
);
