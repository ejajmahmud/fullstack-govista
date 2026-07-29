import bcrypt from "bcryptjs";
import { Agreement, User } from "@/lib/db/models";
import { env } from "@/lib/env";
import { ActivationService } from "./ActivationService";
import { NotificationService } from "./NotificationService";
import { ReferralService } from "./ReferralService";
import { WhatsAppTemplates } from "@/lib/email/templates";

type RegisterInput = {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  /**
   * Composite version `tos:vX|privacy:vY` sejak 2026-05-23.
   * Legacy single-string `vX` masih diterima untuk backward-compat (audit
   * user yg sudah daftar sebelum split).
   */
  agreementVersion: string;
  referralCode: string;
};

type RegisterAgentInput = {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  agreementVersion: string;
  referralCode: string;
};

const COMPOSITE_PATTERN = /^tos:([^|]+)\|privacy:(.+)$/;

export class RegistrationService {
  static async register(input: RegisterInput): Promise<{ userId: string }> {
    const email = input.email.trim().toLowerCase();

    // 1. Validate agreement version(s). Composite form requires BOTH the
    //    referenced T&C and Privacy doc to exist AND be active. Legacy form
    //    falls back to the old purpose=registration check.
    await this.assertAgreementVersionValid(input.agreementVersion);

    // 2. Email uniqueness
    const existing = await User.findOne({ email }).lean();
    if (existing) throw new Error("EMAIL_TAKEN");

    // 3. Hash password
    const passwordHash = await bcrypt.hash(input.password, 12);

    // 4. Resolve referrer — mandatory active agent OR head coordinator.
    const referrer = await ReferralService.resolveActiveByRoles(input.referralCode, [
      "agent",
      "head_coordinator",
    ]);
    if (!referrer) throw new Error("REFERRAL_INVALID");

    // 5. Create user
    const user = await User.create({
      email,
      passwordHash,
      fullName: input.fullName.trim(),
      phone: this.normalizePhone(input.phone),
      role: "user",
      status: "pending_questionnaire",
      agreementAcceptedAt: new Date(),
      agreementVersion: input.agreementVersion,
      referredBy: referrer.userId,
    });

    void NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "registration_welcome",
      to: user.phone,
      message: WhatsAppTemplates.welcome(user.fullName, `${env.NEXTAUTH_URL}/login`),
    }).catch(() => {});

    return { userId: String(user._id) };
  }

  static async registerAgent(input: RegisterAgentInput): Promise<{ userId: string }> {
    const email = input.email.trim().toLowerCase();

    await this.assertAgreementVersionValid(input.agreementVersion);

    const existing = await User.findOne({ email }).lean();
    if (existing) throw new Error("EMAIL_TAKEN");

    const coordinator = await ReferralService.resolveActiveByRole(
      input.referralCode,
      "head_coordinator"
    );
    if (!coordinator) throw new Error("REFERRAL_INVALID");

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await User.create({
      email,
      passwordHash,
      fullName: input.fullName.trim(),
      phone: this.normalizePhone(input.phone),
      role: "agent",
      status: "pending_activation",
      agreementAcceptedAt: new Date(),
      agreementVersion: input.agreementVersion,
      headCoordinatorId: coordinator.userId,
    });

    await ReferralService.ensureCode(user._id);
    await ActivationService.issueAndSend(user._id);

    void NotificationService.sendWhatsApp({
      userId: user._id,
      topic: "agent_registration_welcome",
      to: user.phone,
      message: WhatsAppTemplates.agentWelcome(user.fullName, `${env.NEXTAUTH_URL}/login`),
    }).catch(() => {});

    await NotificationService.sendInApp({
      userId: coordinator.userId,
      type: "agent_registered",
      tone: "info",
      title: "Agent baru bergabung",
      body: `${user.fullName} mendaftar sebagai agent di bawah koordinasi Anda dan sedang menunggu aktivasi email.`,
      link: "/team",
    });

    return { userId: String(user._id) };
  }

  private static async assertAgreementVersionValid(version: string): Promise<void> {
    const composite = version.match(COMPOSITE_PATTERN);
    if (composite) {
      const [, tosVersion, privacyVersion] = composite;
      const [tos, privacy] = await Promise.all([
        Agreement.findOne({ version: tosVersion, kind: "tos", isActive: true }).lean(),
        Agreement.findOne({ version: privacyVersion, kind: "privacy", isActive: true }).lean(),
      ]);
      if (!tos || !privacy) throw new Error("AGREEMENT_VERSION_INVALID");
      return;
    }

    // Legacy single-version (pre-2026-05-23 users only — kept for completeness).
    const legacy = await Agreement.findOne({
      version,
      isActive: true,
      $or: [{ purpose: "registration" }, { purpose: { $exists: false } }],
    }).lean();
    if (!legacy) throw new Error("AGREEMENT_VERSION_INVALID");
  }

  /**
   * Normalize Indonesian phone numbers to E.164-ish (62xxx).
   * Accepts: 08xxx, +628xxx, 628xxx → returns 628xxx.
   */
  private static normalizePhone(input: string): string {
    const digits = input.replace(/\D/g, "");
    if (digits.startsWith("62")) return digits;
    if (digits.startsWith("0")) return "62" + digits.substring(1);
    if (digits.startsWith("8")) return "62" + digits;
    return digits;
  }
}
