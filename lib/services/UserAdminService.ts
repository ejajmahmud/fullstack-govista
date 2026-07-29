import crypto from "crypto";
import bcrypt from "bcryptjs";
import type { Types } from "mongoose";
import { AuditLog, User } from "@/lib/db/models";
import { env } from "@/lib/env";
import { NotificationService } from "./NotificationService";
import { ActivationService } from "./ActivationService";
import { ReferralService } from "./ReferralService";
import { EmailTemplates, WhatsAppTemplates } from "@/lib/email/templates";
import type { UserRole } from "@/lib/db/types";

type Actor = { adminId: Types.ObjectId | string; adminEmail: string };

const RESET_PASSWORD_LENGTH = 12;
// Avoid look-alikes (0/O, l/1, I) for clarity in WA/email
const RESET_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomPassword(): string {
  const bytes = crypto.randomBytes(RESET_PASSWORD_LENGTH);
  let out = "";
  for (let i = 0; i < RESET_PASSWORD_LENGTH; i++) {
    out += RESET_ALPHABET[bytes[i] % RESET_ALPHABET.length];
  }
  return out;
}

export class UserAdminService {
  static async suspend(
    actor: Actor,
    targetUserId: Types.ObjectId | string,
    reason?: string
  ): Promise<void> {
    const user = await User.findById(targetUserId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.role === "super_admin") throw new Error("CANNOT_SUSPEND_ADMIN");
    if (user.status === "suspended") throw new Error("ALREADY_SUSPENDED");

    const previousStatus = user.status;
    user.status = "suspended";
    await user.save();

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "user.suspend",
      targetUserId: user._id,
      metadata: { reason: reason ?? null, previousStatus },
    });

    const tpl = EmailTemplates.accountSuspended({ fullName: user.fullName, reason });
    await NotificationService.sendEmail({
      userId: user._id,
      topic: "account_suspended",
      to: user.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "account_suspended",
      to: user.phone,
      message: WhatsAppTemplates.accountSuspended(user.fullName, reason),
    });
    await NotificationService.sendInApp({
      userId: user._id,
      type: "account_suspended",
      tone: "error",
      title: "Akun Anda ditangguhkan",
      body: reason ?? "Hubungi support untuk informasi lebih lanjut.",
    });
  }

  static async reinstate(
    actor: Actor,
    targetUserId: Types.ObjectId | string
  ): Promise<void> {
    const user = await User.findById(targetUserId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status !== "suspended") throw new Error("NOT_SUSPENDED");

    user.status = "active";
    await user.save();

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "user.reinstate",
      targetUserId: user._id,
    });

    const loginUrl = `${env.NEXTAUTH_URL}/login`;
    const tpl = EmailTemplates.accountReinstated({ fullName: user.fullName, loginUrl });
    await NotificationService.sendEmail({
      userId: user._id,
      topic: "account_reinstated",
      to: user.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "account_reinstated",
      to: user.phone,
      message: WhatsAppTemplates.accountReinstated(user.fullName, loginUrl),
    });
    await NotificationService.sendInApp({
      userId: user._id,
      type: "account_reinstated",
      tone: "success",
      title: "Akun diaktifkan kembali",
      body: "Anda dapat login dan menggunakan layanan kembali.",
      link: "/dashboard",
    });
  }

  static async resetPassword(
    actor: Actor,
    targetUserId: Types.ObjectId | string
  ): Promise<void> {
    const user = await User.findById(targetUserId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.role === "super_admin") throw new Error("CANNOT_RESET_ADMIN");

    const tempPassword = randomPassword();
    user.passwordHash = await bcrypt.hash(tempPassword, 12);
    await user.save();

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "user.reset_password",
      targetUserId: user._id,
    });

    const loginUrl = `${env.NEXTAUTH_URL}/login`;
    const tpl = EmailTemplates.passwordReset({
      fullName: user.fullName,
      tempPassword,
      loginUrl,
    });
    await NotificationService.sendEmail({
      userId: user._id,
      topic: "password_reset",
      to: user.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });
    await NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "password_reset",
      to: user.phone,
      message: WhatsAppTemplates.passwordReset(user.fullName, tempPassword, loginUrl),
    });
    await NotificationService.sendInApp({
      userId: user._id,
      type: "password_reset",
      tone: "warning",
      title: "Password direset oleh admin",
      body: "Cek email atau WhatsApp untuk password sementara.",
    });
  }

  static async resendActivation(
    actor: Actor,
    targetUserId: Types.ObjectId | string
  ): Promise<void> {
    const user = await User.findById(targetUserId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.status !== "pending_activation") throw new Error("NOT_PENDING_ACTIVATION");

    await ActivationService.resend(user._id);

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "user.resend_activation",
      targetUserId: user._id,
    });
  }

  static async createStaff(
    actor: Actor,
    input: { fullName: string; email: string; phone: string; role: "customer_service" | "head_coordinator" }
  ): Promise<{ userId: string }> {
    const email = input.email.trim().toLowerCase();
    const existing = await User.findOne({ email }).lean();
    if (existing) throw new Error("EMAIL_TAKEN");

    const tempPassword = randomPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 12);

    const user = await User.create({
      email,
      passwordHash,
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      role: input.role,
      status: "active",
      agreementAcceptedAt: new Date(),
      agreementVersion: "staff",
    });

    if (input.role === "head_coordinator") {
      await ReferralService.ensureCode(user._id);
    }

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "user.staff_create",
      targetUserId: user._id,
      metadata: { role: input.role },
    });

    const loginUrl = `${env.NEXTAUTH_URL}/login`;
    await NotificationService.sendEmail({
      userId: user._id,
      topic: "staff_invite",
      to: user.email,
      subject: "Akun staf govista Anda",
      html: `<p>Halo ${user.fullName},</p><p>Akun staf Anda telah dibuat.</p><p>Email: <b>${user.email}</b><br/>Password sementara: <b>${tempPassword}</b></p><p>Silakan masuk dan segera ganti password Anda: <a href="${loginUrl}">${loginUrl}</a></p>`,
      text: `Halo ${user.fullName}, akun staf Anda telah dibuat. Email: ${user.email}, password sementara: ${tempPassword}. Masuk: ${loginUrl}`,
    });

    return { userId: String(user._id) };
  }

  static async changeRole(
    actor: Actor,
    targetUserId: Types.ObjectId | string,
    role: UserRole,
    opts?: { headCoordinatorId?: string }
  ): Promise<void> {
    const user = await User.findById(targetUserId);
    if (!user) throw new Error("USER_NOT_FOUND");

    if (user.role === "super_admin" && role !== "super_admin") {
      const supers = await User.countDocuments({ role: "super_admin" });
      if (supers <= 1) throw new Error("LAST_SUPER_ADMIN");
    }

    if (role === "agent") {
      if (!opts?.headCoordinatorId) throw new Error("HEAD_COORDINATOR_REQUIRED");
      const hc = await User.findOne({
        _id: opts.headCoordinatorId,
        role: "head_coordinator",
        status: "active",
      }).lean();
      if (!hc) throw new Error("HEAD_COORDINATOR_INVALID");
      user.headCoordinatorId = hc._id;
    } else {
      user.headCoordinatorId = undefined;
    }

    if ((role === "agent" || role === "head_coordinator") && !user.referralCode) {
      user.referralCode = ReferralService.generateCode();
    }

    const from = user.role;
    user.role = role;
    await user.save();

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "role.change",
      targetUserId: user._id,
      metadata: { from, to: role },
    });
  }

  static async transferAgent(
    actor: Actor,
    targetUserId: Types.ObjectId | string,
    headCoordinatorId: string
  ): Promise<void> {
    const agent = await User.findOne({ _id: targetUserId, role: "agent" });
    if (!agent) throw new Error("AGENT_NOT_FOUND");
    const hc = await User.findOne({
      _id: headCoordinatorId,
      role: "head_coordinator",
      status: "active",
    }).lean();
    if (!hc) throw new Error("HEAD_COORDINATOR_INVALID");

    const fromId = agent.headCoordinatorId;
    agent.headCoordinatorId = hc._id;
    await agent.save();

    await AuditLog.create({
      actorId: actor.adminId,
      actorEmail: actor.adminEmail,
      action: "agent.transfer",
      targetUserId: agent._id,
      metadata: { from: fromId ? String(fromId) : null, to: headCoordinatorId },
    });
  }
}
