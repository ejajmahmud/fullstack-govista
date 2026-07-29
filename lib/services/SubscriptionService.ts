import type { Types } from "mongoose";
import { Subscription, ServicePackage, User, NotificationLog } from "@/lib/db/models";
import { NotificationService } from "./NotificationService";
import { EmailTemplates, WhatsAppTemplates } from "@/lib/email/templates";
import { env } from "@/lib/env";

const MONTHS_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const fmtDate = (d: Date) => `${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
const DAY_MS = 86400_000;

export class SubscriptionService {
  /**
   * User cancels their own active subscription. Sets status=cancelled +
   * cancelledAt=now. Access to package content is revoked immediately
   * (PackageContentService.hasAccess checks status=active).
   */
  static async cancelByUser(
    userId: Types.ObjectId | string,
    subscriptionId: Types.ObjectId | string
  ): Promise<{ subscriptionId: string }> {
    const sub = await Subscription.findById(subscriptionId);
    if (!sub) throw new Error("SUBSCRIPTION_NOT_FOUND");
    if (String(sub.userId) !== String(userId)) throw new Error("FORBIDDEN");
    if (sub.status !== "active") throw new Error("NOT_ACTIVE");

    sub.status = "cancelled";
    sub.cancelledAt = new Date();
    await sub.save();

    const pkg = await ServicePackage.findById(sub.packageId).select("name").lean();
    const pkgName = pkg?.name ?? "(paket dihapus)";
    await NotificationService.sendInApp({
      userId: sub.userId,
      type: "subscription_expired",
      tone: "warning",
      title: "Langganan dibatalkan",
      body: `Langganan ${pkgName} telah dibatalkan atas permintaan Anda. Akses ke konten paket dihentikan.`,
      link: "/dashboard/products",
    }).catch(() => undefined);

    return { subscriptionId: String(sub._id) };
  }

  /**
   * Sweep active subscriptions whose endDate has passed → set status='expired'.
   * Also fires in-app notification per affected user.
   * Idempotent. Returns number of rows flipped.
   */
  static async sweepExpired(): Promise<number> {
    const now = new Date();

    const aboutToExpire = await Subscription.find({
      status: "active",
      endDate: { $lt: now },
    }).lean();

    if (aboutToExpire.length === 0) return 0;

    const result = await Subscription.updateMany(
      { status: "active", endDate: { $lt: now } },
      { $set: { status: "expired" } }
    );

    const pkgIds = Array.from(new Set(aboutToExpire.map((s) => String(s.packageId))));
    const pkgs = await ServicePackage.find({ _id: { $in: pkgIds } })
      .select("name")
      .lean();
    const pkgMap = new Map(pkgs.map((p) => [String(p._id), p.name]));

    for (const sub of aboutToExpire) {
      const pkgName = pkgMap.get(String(sub.packageId)) ?? "(paket dihapus)";
      await NotificationService.sendInApp({
        userId: sub.userId,
        type: "subscription_expired",
        tone: "warning",
        title: "Langganan berakhir",
        body: `Langganan ${pkgName} telah berakhir. Perpanjang via katalog.`,
        link: "/dashboard/products",
      });
    }

    return result.modifiedCount;
  }

  /**
   * Send pre-expiry reminders (email + WhatsApp + in-app) at H-7 and H-1.
   * Idempotent per subscription per milestone via notification_log topic —
   * safe to run on any cron cadence (hourly/daily) without double-sending.
   */
  static async sweepExpiringReminders(): Promise<{ sent: number }> {
    const now = Date.now();
    const milestones = [
      { key: "h7", daysLeft: 7, lo: now + 6 * DAY_MS, hi: now + 7 * DAY_MS },
      { key: "h1", daysLeft: 1, lo: now, hi: now + 1 * DAY_MS },
    ];

    let sent = 0;
    for (const m of milestones) {
      const subs = await Subscription.find({
        status: "active",
        endDate: { $gt: new Date(m.lo), $lte: new Date(m.hi) },
      }).lean();
      if (subs.length === 0) continue;

      const userIds = Array.from(new Set(subs.map((s) => String(s.userId))));
      const pkgIds = Array.from(new Set(subs.map((s) => String(s.packageId))));
      const [users, pkgs] = await Promise.all([
        User.find({ _id: { $in: userIds } }).select("fullName email phone").lean(),
        ServicePackage.find({ _id: { $in: pkgIds } }).select("name").lean(),
      ]);
      const userMap = new Map(users.map((u) => [String(u._id), u]));
      const pkgMap = new Map(pkgs.map((p) => [String(p._id), p.name]));

      for (const sub of subs) {
        const topic = `subscription_expiry.${m.key}.${String(sub._id)}`;
        // Any prior email attempt for this milestone (queued/sent/failed) means
        // WA + in-app already fired on that run too — never re-send / re-blast.
        const already = await NotificationLog.findOne({ topic, channel: "email" })
          .select("_id")
          .lean();
        if (already) continue;

        const user = userMap.get(String(sub.userId));
        if (!user) continue;
        const pkgName = pkgMap.get(String(sub.packageId)) ?? "(paket)";
        const endDate = fmtDate(new Date(sub.endDate));
        const renewUrl = `${env.NEXTAUTH_URL}/dashboard/subscriptions`;

        const tpl = EmailTemplates.subscriptionExpiryReminder({
          fullName: user.fullName,
          packageName: pkgName,
          endDate,
          daysLeft: m.daysLeft,
          renewUrl,
        });
        try {
          await NotificationService.sendEmail({
            userId: sub.userId,
            topic,
            to: user.email,
            subject: tpl.subject,
            html: tpl.html,
            text: tpl.text,
          });
          sent++;
        } catch {
          // logged inside NotificationService; retried on next run
        }

        await NotificationService.sendWhatsApp({
          userId: sub.userId,
          topic,
          to: user.phone,
          message: WhatsAppTemplates.subscriptionExpiryReminder(user.fullName, pkgName, endDate, m.daysLeft, renewUrl),
        }).catch(() => undefined);

        await NotificationService.sendInApp({
          userId: sub.userId,
          type: "subscription_expired",
          tone: "warning",
          title: "Langganan segera berakhir",
          body: `${pkgName} berakhir ${m.daysLeft <= 1 ? "besok" : m.daysLeft + " hari lagi"} (${endDate}). Perpanjang sekarang agar akses tidak terputus.`,
          link: "/dashboard/subscriptions",
        }).catch(() => undefined);
      }
    }

    return { sent };
  }
}
