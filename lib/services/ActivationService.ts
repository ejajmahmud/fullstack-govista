import crypto from "crypto";
import type { Types } from "mongoose";
import { ActivationToken, User } from "@/lib/db/models";
import { env } from "@/lib/env";
import { NotificationService } from "./NotificationService";
import { EmailTemplates } from "@/lib/email/templates";

export class ActivationService {
  /**
   * Generate a fresh token for a user, persist hash, send activation email.
   * Returns the raw token (never persisted; only the hash is stored).
   */
  static async issueAndSend(userId: Types.ObjectId | string): Promise<{ token: string }> {
    const user = await User.findById(userId);
    if (!user) throw new Error("User not found");
    if (user.status !== "pending_activation") {
      throw new Error(`Cannot issue activation for status=${user.status}`);
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + env.ACTIVATION_TOKEN_TTL_HOURS * 3600 * 1000);

    await ActivationToken.create({ userId: user._id, tokenHash, expiresAt });

    const activationUrl = `${env.NEXTAUTH_URL}/activate/${rawToken}`;
    const tpl = EmailTemplates.activation({
      fullName: user.fullName,
      activationUrl,
      expiresInHours: env.ACTIVATION_TOKEN_TTL_HOURS,
    });

    await NotificationService.sendEmail({
      userId: user._id,
      topic: "activation",
      to: user.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });

    return { token: rawToken };
  }

  /**
   * Verify and consume a token. On success, transition the user to pending_onboarding.
   * Returns the user id transitioned, or throws on invalid/expired/consumed.
   */
  static async consume(rawToken: string): Promise<{ userId: string }> {
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const tokenDoc = await ActivationToken.findOne({ tokenHash });

    if (!tokenDoc) throw new Error("INVALID_TOKEN");
    if (tokenDoc.consumedAt) throw new Error("TOKEN_ALREADY_USED");
    if (tokenDoc.expiresAt.getTime() < Date.now()) throw new Error("TOKEN_EXPIRED");

    const user = await User.findById(tokenDoc.userId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status !== "pending_activation") {
      // Race: already activated or moved beyond. Be tolerant — consume token anyway.
      tokenDoc.consumedAt = new Date();
      await tokenDoc.save();
      return { userId: String(user._id) };
    }

    const isAgent = user.role === "agent";
    user.status = isAgent ? "active" : "pending_onboarding";
    await user.save();

    tokenDoc.consumedAt = new Date();
    await tokenDoc.save();

    await NotificationService.sendInApp({
      userId: user._id,
      type: "account_activated",
      tone: "success",
      title: isAgent ? "Akun agent aktif" : "Akun teraktivasi",
      body: isAgent
        ? "Akun Anda sudah aktif. Masuk untuk melihat link referral dan rekap penjualan Anda."
        : "Lanjutkan dengan KYC: upload KTP + selfie untuk mulai berlangganan.",
      link: isAgent ? "/sales" : "/onboarding",
    });

    return { userId: String(user._id) };
  }

  static async resend(userId: Types.ObjectId | string) {
    return this.issueAndSend(userId);
  }
}
