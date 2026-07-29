import type { NextApiRequest } from "next";
import { promises as fs } from "fs";
import formidable, { type File as FormidableFile } from "formidable";
import { z } from "zod";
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

const ProfileSchema = z.object({
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
  address: z.object({
    line1: z.string().min(3).max(200),
    line2: z.string().max(200).optional(),
    city: z.string().min(2).max(80),
    province: z.string().min(2).max(80),
    postalCode: z.string().min(3).max(10),
  }),
  occupation: z.string().min(2).max(80),
  employerName: z.string().max(120).optional(),
  incomeRange: z.string().min(1).max(50),
  npwp: z
    .string()
    .regex(/^\d{15,16}$/, "NPWP harus 15 atau 16 digit angka")
    .optional()
    .or(z.literal("")),
});

async function parseMultipart(
  req: NextApiRequest
): Promise<{ profile: unknown; ktp?: FormidableFile; selfie?: FormidableFile }> {
  const form = formidable({
    multiples: false,
    maxFileSize: 5 * 1024 * 1024,
    maxTotalFileSize: 12 * 1024 * 1024,
    keepExtensions: true,
  });

  const [fields, files] = await form.parse(req);

  const profileRaw = Array.isArray(fields.profile) ? fields.profile[0] : fields.profile;
  if (!profileRaw) throw new Error("PROFILE_FIELD_MISSING");
  let profileJson: unknown;
  try {
    profileJson = JSON.parse(profileRaw);
  } catch {
    throw new Error("PROFILE_FIELD_INVALID_JSON");
  }

  const ktp = Array.isArray(files.ktp) ? files.ktp[0] : (files.ktp as FormidableFile | undefined);
  const selfie = Array.isArray(files.selfie)
    ? files.selfie[0]
    : (files.selfie as FormidableFile | undefined);

  return { profile: profileJson, ktp, selfie };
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

export default withMethod(
  "POST",
  AuthGuards.withStatus(["pending_onboarding", "kyc_rejected"], async (req, res, session) => {
    let parsed: { profile: unknown; ktp?: FormidableFile; selfie?: FormidableFile };
    try {
      parsed = await parseMultipart(req);
    } catch (err) {
      const code = (err as Error).message;
      return ApiResponse.error(res, code, code, 400);
    }

    const profileResult = ProfileSchema.safeParse(parsed.profile);
    if (!profileResult.success) {
      return ApiResponse.validationError(res, profileResult.error.flatten());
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

      const profile = profileResult.data;
      const result = await KycService.submit(
        session.user.id,
        {
          ...profile,
          npwp: profile.npwp === "" ? undefined : profile.npwp,
        },
        [ktpInput, selfieInput]
      );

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
