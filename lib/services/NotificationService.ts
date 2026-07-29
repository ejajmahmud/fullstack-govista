import type { Types } from "mongoose";
import { NotificationLog, UserNotification, type NotifType, type NotifTone } from "@/lib/db/models";
import { Mailer } from "@/lib/email/Mailer";
import { WhatsApp } from "@/lib/whatsapp";

type EmailNotifInput = {
  userId?: Types.ObjectId | string;
  topic: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
};

type WhatsAppNotifInput = {
  userId?: Types.ObjectId | string;
  topic: string;
  to: string;
  message: string;
};

type InAppNotifInput = {
  userId: Types.ObjectId | string;
  type: NotifType;
  tone?: NotifTone;
  title: string;
  body: string;
  /** Optional path to navigate when user clicks notification */
  link?: string;
};

export class NotificationService {
  static async sendEmail(input: EmailNotifInput): Promise<void> {
    const log = await NotificationLog.create({
      userId: input.userId,
      channel: "email",
      topic: input.topic,
      to: input.to,
      subject: input.subject,
      body: input.html,
      status: "queued",
    });

    try {
      await Mailer.send({
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
      });
      log.status = "sent";
      log.sentAt = new Date();
      await log.save();
    } catch (err) {
      log.status = "failed";
      log.error = (err as Error).message;
      await log.save();
      // re-throw so caller can decide; for activation email we DO want to know
      throw err;
    }
  }

  /**
   * Send a WhatsApp message via the configured provider (fonnte | twilio).
   * Failures are logged but never thrown — WA is supplementary; user-facing
   * flows should not break if delivery fails. If provider is not configured
   * the call is skipped silently.
   */
  static async sendWhatsApp(input: WhatsAppNotifInput): Promise<void> {
    const wa = WhatsApp.client();
    if (!wa.isConfigured) {
      return;
    }

    const log = await NotificationLog.create({
      userId: input.userId,
      channel: "whatsapp",
      topic: input.topic,
      to: input.to,
      body: input.message,
      status: "queued",
    });

    try {
      await wa.send(input.to, input.message);
      log.status = "sent";
      log.sentAt = new Date();
      await log.save();
    } catch (err) {
      log.status = "failed";
      log.error = `[${wa.provider}] ${(err as Error).message}`;
      await log.save();
      // Swallow — WA is best-effort.
      console.error(`[wa:${wa.provider}] send failed:`, (err as Error).message);
    }
  }

  /**
   * Re-send a previously-failed (or queued) notification by log id. Creates a
   * NEW log entry on retry — original failed log stays untouched for audit.
   */
  static async retryFromLog(
    logId: Types.ObjectId | string
  ): Promise<{ ok: boolean; newLogId: string; error?: string }> {
    const orig = await NotificationLog.findById(logId);
    if (!orig) throw new Error("LOG_NOT_FOUND");

    const retryTopic = orig.topic.endsWith(".retry") ? orig.topic : `${orig.topic}.retry`;

    if (orig.channel === "email") {
      const log = await NotificationLog.create({
        userId: orig.userId,
        channel: "email",
        topic: retryTopic,
        to: orig.to,
        subject: orig.subject,
        body: orig.body,
        status: "queued",
      });
      try {
        await Mailer.send({
          to: orig.to,
          subject: orig.subject ?? "(retry)",
          html: orig.body,
        });
        log.status = "sent";
        log.sentAt = new Date();
        await log.save();
        return { ok: true, newLogId: String(log._id) };
      } catch (err) {
        const msg = (err as Error).message;
        log.status = "failed";
        log.error = msg;
        await log.save();
        return { ok: false, newLogId: String(log._id), error: msg };
      }
    }

    // WhatsApp — via configured provider
    const wa = WhatsApp.client();
    if (!wa.isConfigured) {
      throw new Error("WA_NOT_CONFIGURED");
    }
    const log = await NotificationLog.create({
      userId: orig.userId,
      channel: "whatsapp",
      topic: retryTopic,
      to: orig.to,
      body: orig.body,
      status: "queued",
    });
    try {
      await wa.send(orig.to, orig.body);
      log.status = "sent";
      log.sentAt = new Date();
      await log.save();
      return { ok: true, newLogId: String(log._id) };
    } catch (err) {
      const msg = `[${wa.provider}] ${(err as Error).message}`;
      log.status = "failed";
      log.error = msg;
      await log.save();
      return { ok: false, newLogId: String(log._id), error: msg };
    }
  }

  /**
   * Create an in-app notification. Best-effort — failures are logged but don't
   * propagate to caller (notifications shouldn't block business flows).
   */
  static async sendInApp(input: InAppNotifInput): Promise<void> {
    try {
      await UserNotification.create({
        userId: input.userId,
        type: input.type,
        tone: input.tone ?? "info",
        title: input.title,
        body: input.body,
        link: input.link,
      });
    } catch (err) {
      console.error("[in-app notif] failed:", (err as Error).message);
    }
  }
}
