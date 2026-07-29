import path from "path";
import crypto from "crypto";
import type { Types } from "mongoose";
import { KycDocument, User, type KycDocType } from "@/lib/db/models";
import { LocalStorage } from "@/lib/storage/local";
import { NotificationService } from "./NotificationService";
import { WhatsAppTemplates } from "@/lib/email/templates";
import { env } from "@/lib/env";

export type KycProfileInput = {
  dateOfBirth: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    province: string;
    postalCode: string;
  };
  occupation: string;
  employerName?: string;
  incomeRange: string;
  npwp?: string;
};

export type KycFileInput = {
  docType: KycDocType;
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
};

const ALLOWED_MIME: Record<KycDocType, readonly string[]> = {
  ktp: ["image/jpeg", "image/png", "image/jpg", "application/pdf"],
  selfie: ["image/jpeg", "image/png", "image/jpg"],
};

const MAX_BYTES = 5 * 1024 * 1024;

export class KycService {
  static async submit(
    userId: Types.ObjectId | string,
    profile: KycProfileInput,
    files: KycFileInput[]
  ): Promise<{ kycSubmittedAt: Date }> {
    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");

    if (!["pending_onboarding", "kyc_rejected"].includes(user.status)) {
      throw new Error(`STATUS_NOT_ALLOWED:${user.status}`);
    }

    // Required: both ktp + selfie at least once for first submission.
    const docTypes = new Set(files.map((f) => f.docType));
    if (!docTypes.has("ktp") || !docTypes.has("selfie")) {
      throw new Error("KYC_INCOMPLETE_DOCUMENTS");
    }

    for (const f of files) {
      if (f.sizeBytes <= 0) throw new Error(`KYC_FILE_EMPTY:${f.docType}`);
      if (f.sizeBytes > MAX_BYTES) throw new Error(`KYC_FILE_TOO_LARGE:${f.docType}`);
      if (!ALLOWED_MIME[f.docType].includes(f.mimeType)) {
        throw new Error(`KYC_FILE_TYPE_INVALID:${f.docType}:${f.mimeType}`);
      }
    }

    // 1. Save files to disk + collect doc rows
    const now = new Date();
    const docRows: Array<{
      userId: Types.ObjectId;
      docType: KycDocType;
      fileKey: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      status: "pending_review";
      uploadedAt: Date;
    }> = [];

    for (const f of files) {
      const ext = this.extFor(f.originalFilename, f.mimeType);
      const fileKey = path.posix.join(
        "kyc",
        String(user._id),
        `${f.docType}-${crypto.randomUUID()}${ext}`
      );
      await LocalStorage.save(fileKey, f.buffer);
      docRows.push({
        userId: user._id as Types.ObjectId,
        docType: f.docType,
        fileKey,
        originalFilename: f.originalFilename,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        status: "pending_review",
        uploadedAt: now,
      });
    }

    // 2. Supersede prior pending docs of same types for this user
    const incomingTypes = Array.from(docTypes);
    await KycDocument.updateMany(
      {
        userId: user._id,
        docType: { $in: incomingTypes },
        status: "pending_review",
      },
      { $set: { status: "superseded" } }
    );

    // 3. Insert new docs
    await KycDocument.insertMany(docRows);

    // 4. Update profile fields + transition status
    user.dateOfBirth = new Date(profile.dateOfBirth);
    user.address = {
      line1: profile.address.line1,
      line2: profile.address.line2,
      city: profile.address.city,
      province: profile.address.province,
      postalCode: profile.address.postalCode,
    };
    user.occupation = profile.occupation;
    user.employerName = profile.employerName;
    user.incomeRange = profile.incomeRange;
    user.npwp = profile.npwp;
    user.status = "pending_kyc_review";
    user.kycSubmittedAt = now;
    user.kycRejectionReason = undefined;
    await user.save();

    // 5. WA notif (best-effort; never blocks)
    const statusUrl = `${env.NEXTAUTH_URL}/kyc-status`;
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "kyc_submitted",
      to: user.phone,
      message: WhatsAppTemplates.kycSubmitted(user.fullName, statusUrl),
    });
    await NotificationService.sendInApp({
      userId: user._id,
      type: "kyc_submitted",
      tone: "info",
      title: "Dokumen KYC dikirim",
      body: "Dokumen Anda sedang direview admin. Estimasi 1-2 hari kerja.",
      link: "/kyc-status",
    });

    return { kycSubmittedAt: now };
  }

  /**
   * Re-upload only — used from /kyc-status page when admin has rejected a prior
   * submission. Reuses existing profile fields (no re-collection of address,
   * occupation, etc). Allowed only when status is `kyc_rejected`.
   */
  static async resubmitDocs(
    userId: Types.ObjectId | string,
    files: KycFileInput[]
  ): Promise<{ kycSubmittedAt: Date }> {
    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status !== "kyc_rejected") {
      throw new Error(`STATUS_NOT_ALLOWED:${user.status}`);
    }

    const docTypes = new Set(files.map((f) => f.docType));
    if (!docTypes.has("ktp") || !docTypes.has("selfie")) {
      throw new Error("KYC_INCOMPLETE_DOCUMENTS");
    }
    for (const f of files) {
      if (f.sizeBytes <= 0) throw new Error(`KYC_FILE_EMPTY:${f.docType}`);
      if (f.sizeBytes > MAX_BYTES) throw new Error(`KYC_FILE_TOO_LARGE:${f.docType}`);
      if (!ALLOWED_MIME[f.docType].includes(f.mimeType)) {
        throw new Error(`KYC_FILE_TYPE_INVALID:${f.docType}:${f.mimeType}`);
      }
    }

    const now = new Date();
    const docRows: Array<{
      userId: Types.ObjectId;
      docType: KycDocType;
      fileKey: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      status: "pending_review";
      uploadedAt: Date;
    }> = [];

    for (const f of files) {
      const ext = this.extFor(f.originalFilename, f.mimeType);
      const fileKey = path.posix.join(
        "kyc",
        String(user._id),
        `${f.docType}-${crypto.randomUUID()}${ext}`
      );
      await LocalStorage.save(fileKey, f.buffer);
      docRows.push({
        userId: user._id as Types.ObjectId,
        docType: f.docType,
        fileKey,
        originalFilename: f.originalFilename,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        status: "pending_review",
        uploadedAt: now,
      });
    }

    // Mark prior rejected docs (and any leftover pending) as superseded so the
    // admin review screen + the user's status page show only the latest set.
    const incomingTypes = Array.from(docTypes);
    await KycDocument.updateMany(
      {
        userId: user._id,
        docType: { $in: incomingTypes },
        status: { $in: ["rejected", "pending_review"] },
      },
      { $set: { status: "superseded" } }
    );

    await KycDocument.insertMany(docRows);

    user.status = "pending_kyc_review";
    user.kycSubmittedAt = now;
    user.kycRejectionReason = undefined;
    await user.save();

    const statusUrl = `${env.NEXTAUTH_URL}/kyc-status`;
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "kyc_submitted",
      to: user.phone,
      message: WhatsAppTemplates.kycSubmitted(user.fullName, statusUrl),
    });
    await NotificationService.sendInApp({
      userId: user._id,
      type: "kyc_submitted",
      tone: "info",
      title: "Dokumen KYC dikirim ulang",
      body: "Dokumen baru sedang direview admin. Estimasi 1-2 hari kerja.",
      link: "/kyc-status",
    });

    return { kycSubmittedAt: now };
  }

  static async listForUser(userId: Types.ObjectId | string) {
    return KycDocument.find({ userId }).sort({ uploadedAt: -1 }).lean();
  }

  private static extFor(filename: string, mimeType: string): string {
    const fromName = path.extname(filename).toLowerCase();
    if (fromName) return fromName;
    if (mimeType === "application/pdf") return ".pdf";
    if (mimeType === "image/png") return ".png";
    if (mimeType === "image/jpeg" || mimeType === "image/jpg") return ".jpg";
    return "";
  }
}
