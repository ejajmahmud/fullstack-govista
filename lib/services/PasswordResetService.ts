import crypto from "crypto";
import bcrypt from "bcryptjs";
import { AuditLog, PasswordResetToken, User } from "@/lib/db/models";
import { env } from "@/lib/env";
import { NotificationService } from "./NotificationService";
import { EmailTemplates, WhatsAppTemplates } from "@/lib/email/templates";

const RESET_TOKEN_TTL_MINUTES = 60;

export class PasswordResetService {
  static get ttlMinutes(): number {
    return RESET_TOKEN_TTL_MINUTES;
  }

  /**
   * Issue a password reset token for the given email and send email + WA.
   * Always silent on miss / wrong status — caller MUST treat as ok regardless
   * to avoid email enumeration. Returns whether a token was actually issued.
   */
  static async request(email: string, requestedFromIp?: string): Promise<{ issued: boolean }> {
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) return { issued: false };

    // Block flows where reset doesn't make sense:
    // - pending_activation: user should use "resend activation", not reset
    // - suspended: don't allow self-recovery on a suspended account
    if (user.status === "pending_activation" || user.status === "suspended") {
      return { issued: false };
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

    await PasswordResetToken.create({
      userId: user._id,
      tokenHash,
      expiresAt,
      requestedFromIp,
    });

    await AuditLog.create({
      actorId: user._id,
      actorEmail: user.email,
      action: "user.password_reset_request",
      targetUserId: user._id,
      metadata: { requestedFromIp: requestedFromIp ?? null },
    });

    const resetUrl = `${env.NEXTAUTH_URL}/reset-password/${rawToken}`;
    const tpl = EmailTemplates.passwordResetRequest({
      fullName: user.fullName,
      resetUrl,
      expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
    });

    await NotificationService.sendEmail({
      userId: user._id,
      topic: "password_reset_request",
      to: user.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "password_reset_request",
      to: user.phone,
      message: WhatsAppTemplates.passwordResetRequest(
        user.fullName,
        resetUrl,
        RESET_TOKEN_TTL_MINUTES
      ),
    });

    return { issued: true };
  }

  /**
   * Validate a raw token and (if a new password is supplied) consume it,
   * setting the user's password. Pass `validateOnly=true` to peek without
   * consuming — used by the SSR reset page to render form vs error.
   */
  static async validate(rawToken: string): Promise<{ userId: string }> {
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const tokenDoc = await PasswordResetToken.findOne({ tokenHash });
    if (!tokenDoc) throw new Error("INVALID_TOKEN");
    if (tokenDoc.consumedAt) throw new Error("TOKEN_ALREADY_USED");
    if (tokenDoc.expiresAt.getTime() < Date.now()) throw new Error("TOKEN_EXPIRED");

    const user = await User.findById(tokenDoc.userId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status === "suspended" || user.status === "pending_activation") {
      throw new Error("USER_NOT_ELIGIBLE");
    }
    return { userId: String(user._id) };
  }

  static async consume(rawToken: string, newPassword: string): Promise<{ userId: string }> {
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const tokenDoc = await PasswordResetToken.findOne({ tokenHash });
    if (!tokenDoc) throw new Error("INVALID_TOKEN");
    if (tokenDoc.consumedAt) throw new Error("TOKEN_ALREADY_USED");
    if (tokenDoc.expiresAt.getTime() < Date.now()) throw new Error("TOKEN_EXPIRED");

    const user = await User.findById(tokenDoc.userId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status === "suspended" || user.status === "pending_activation") {
      throw new Error("USER_NOT_ELIGIBLE");
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();

    tokenDoc.consumedAt = new Date();
    await tokenDoc.save();

    // Invalidate any other still-valid tokens for this user
    await PasswordResetToken.updateMany(
      { userId: user._id, consumedAt: { $exists: false }, _id: { $ne: tokenDoc._id } },
      { $set: { consumedAt: new Date() } }
    );

    await AuditLog.create({
      actorId: user._id,
      actorEmail: user.email,
      action: "user.password_reset_self",
      targetUserId: user._id,
    });

    await NotificationService.sendInApp({
      userId: user._id,
      type: "password_reset",
      tone: "warning",
      title: "Password berhasil direset",
      body: "Password akun Anda baru saja diubah lewat link reset. Jika bukan Anda, segera hubungi support.",
    });

    return { userId: String(user._id) };
  }
}
