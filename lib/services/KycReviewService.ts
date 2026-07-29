import type { Types } from "mongoose";
import { AuditLog, KycDocument, User, type KycDocType } from "@/lib/db/models";
import { env } from "@/lib/env";
import { NotificationService } from "./NotificationService";
import { EmailTemplates, WhatsAppTemplates } from "@/lib/email/templates";

type ApproveInput = {
  adminId: Types.ObjectId | string;
  adminEmail: string;
  targetUserId: Types.ObjectId | string;
};

type RejectInput = {
  adminId: Types.ObjectId | string;
  adminEmail: string;
  targetUserId: Types.ObjectId | string;
  rejectedDocTypes: KycDocType[];
  reason: string;
};

const DOC_LABEL: Record<KycDocType, string> = {
  ktp: "KTP",
  selfie: "Selfie dengan KTP",
};

export class KycReviewService {
  static async approve(input: ApproveInput): Promise<void> {
    const user = await User.findById(input.targetUserId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status !== "pending_kyc_review") {
      throw new Error(`STATUS_NOT_REVIEWABLE:${user.status}`);
    }

    const now = new Date();

    // 1. Approve all current pending docs
    await KycDocument.updateMany(
      { userId: user._id, status: "pending_review" },
      {
        $set: {
          status: "approved",
          reviewedBy: input.adminId,
          reviewedAt: now,
        },
      }
    );

    // 2. Transition user
    user.status = "active";
    user.kycReviewedAt = now;
    user.kycReviewedBy = input.adminId as Types.ObjectId;
    user.kycRejectionReason = undefined;
    await user.save();

    // 3. Audit log
    await AuditLog.create({
      actorId: input.adminId,
      actorEmail: input.adminEmail,
      action: "kyc.approve",
      targetUserId: user._id,
      metadata: { kycSubmittedAt: user.kycSubmittedAt },
    });

    // 4. Notify (email mandatory, WA best-effort)
    const dashboardUrl = `${env.NEXTAUTH_URL}/dashboard`;
    const tpl = EmailTemplates.kycApproved({ fullName: user.fullName, dashboardUrl });
    await NotificationService.sendEmail({
      userId: user._id,
      topic: "kyc_approved",
      to: user.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "kyc_approved",
      to: user.phone,
      message: WhatsAppTemplates.kycApproved(user.fullName, dashboardUrl),
    });
    await NotificationService.sendInApp({
      userId: user._id,
      type: "kyc_approved",
      tone: "success",
      title: "KYC disetujui",
      body: "Akun Anda sekarang aktif. Anda dapat berlangganan paket layanan.",
      link: "/dashboard",
    });
  }

  static async reject(input: RejectInput): Promise<void> {
    const user = await User.findById(input.targetUserId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status !== "pending_kyc_review") {
      throw new Error(`STATUS_NOT_REVIEWABLE:${user.status}`);
    }

    if (input.rejectedDocTypes.length === 0) {
      throw new Error("NO_DOCS_REJECTED");
    }
    if (!input.reason.trim()) {
      throw new Error("REASON_REQUIRED");
    }

    const now = new Date();

    // 1. Mark rejected docs as rejected; non-rejected pending ones become approved
    await KycDocument.updateMany(
      {
        userId: user._id,
        status: "pending_review",
        docType: { $in: input.rejectedDocTypes },
      },
      {
        $set: {
          status: "rejected",
          reviewedBy: input.adminId,
          reviewedAt: now,
          rejectionReason: input.reason,
        },
      }
    );
    await KycDocument.updateMany(
      {
        userId: user._id,
        status: "pending_review",
        docType: { $nin: input.rejectedDocTypes },
      },
      {
        $set: {
          status: "approved",
          reviewedBy: input.adminId,
          reviewedAt: now,
        },
      }
    );

    // 2. Transition user
    user.status = "kyc_rejected";
    user.kycReviewedAt = now;
    user.kycReviewedBy = input.adminId as Types.ObjectId;
    user.kycRejectionReason = input.reason;
    await user.save();

    // 3. Audit log
    await AuditLog.create({
      actorId: input.adminId,
      actorEmail: input.adminEmail,
      action: "kyc.reject",
      targetUserId: user._id,
      metadata: {
        rejectedDocTypes: input.rejectedDocTypes,
        reason: input.reason,
      },
    });

    // 4. Notify
    const retryUrl = `${env.NEXTAUTH_URL}/onboarding`;
    const rejectedDocsLabel = input.rejectedDocTypes.map((d) => DOC_LABEL[d]).join(", ");
    const tpl = EmailTemplates.kycRejected({
      fullName: user.fullName,
      rejectionReason: input.reason,
      rejectedDocs: rejectedDocsLabel,
      retryUrl,
    });
    await NotificationService.sendEmail({
      userId: user._id,
      topic: "kyc_rejected",
      to: user.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "kyc_rejected",
      to: user.phone,
      message: WhatsAppTemplates.kycRejected(user.fullName, input.reason, rejectedDocsLabel, retryUrl),
    });
    await NotificationService.sendInApp({
      userId: user._id,
      type: "kyc_rejected",
      tone: "warning",
      title: "KYC perlu diperbaiki",
      body: `${rejectedDocsLabel} ditolak: ${input.reason}`,
      link: "/onboarding",
    });
  }
}
