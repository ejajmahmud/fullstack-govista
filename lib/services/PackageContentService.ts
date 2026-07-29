import type { Types, FilterQuery } from "mongoose";
import {
  PackageContent,
  ServicePackage,
  Subscription,
  type PackageContentDoc,
  type ISignalDetail,
  type ISignalResult,
  type PackageContentType,
  type SignalDirection,
  type SignalOutcome,
  type SignalStatus,
} from "@/lib/db/models";
import { NotificationService } from "./NotificationService";
import { HtmlSanitizer } from "@/lib/html/sanitize";
import type { UserRole } from "@/lib/db/types";

type Actor = { adminId: Types.ObjectId | string; adminEmail: string };

export type SignalInput = {
  pair: string;
  direction: SignalDirection;
  entry: number;
  stopLoss: number;
  takeProfit: number[];
  timeframe?: string;
  riskNote?: string;
  status?: SignalStatus;
};

export type ContentCreateInput = {
  type: PackageContentType;
  title: string;
  body?: string;
  signal?: SignalInput;
  publish?: boolean;
};

export type ContentUpdateInput = Partial<{
  title: string;
  body: string;
  signal: SignalInput;
}>;

export type SignalResultInput = {
  outcome: SignalOutcome;
  pips?: number;
  note?: string;
};

export class PackageContentService {
  private static normalizeSignal(input: SignalInput): ISignalDetail {
    if (input.takeProfit.length < 1) {
      throw new Error("SIGNAL_TP_REQUIRED");
    }
    if (!Number.isFinite(input.entry) || !Number.isFinite(input.stopLoss)) {
      throw new Error("SIGNAL_NUMBERS_INVALID");
    }
    return {
      pair: input.pair.trim().toUpperCase(),
      direction: input.direction,
      entry: input.entry,
      stopLoss: input.stopLoss,
      takeProfit: input.takeProfit,
      timeframe: input.timeframe?.trim().toUpperCase() || undefined,
      riskNote: input.riskNote?.trim() || undefined,
      status: input.status ?? "active",
    };
  }

  static async listForAdmin(
    packageId: Types.ObjectId | string,
    filter?: { type?: PackageContentType; status?: "draft" | "published" | "archived" | "all" }
  ): Promise<PackageContentDoc[]> {
    const q: FilterQuery<PackageContentDoc> = { packageId };
    if (filter?.type) q.type = filter.type;
    const status = filter?.status ?? "all";
    if (status === "draft") {
      q.isPublished = false;
      q.archivedAt = { $exists: false };
    } else if (status === "published") {
      q.isPublished = true;
      q.archivedAt = { $exists: false };
    } else if (status === "archived") {
      q.archivedAt = { $exists: true };
    }
    return PackageContent.find(q).sort({ createdAt: -1 }).limit(500);
  }

  static async getByIdForAdmin(id: Types.ObjectId | string): Promise<PackageContentDoc> {
    const doc = await PackageContent.findById(id);
    if (!doc) throw new Error("CONTENT_NOT_FOUND");
    return doc;
  }

  static async create(
    packageId: Types.ObjectId | string,
    actor: Actor,
    input: ContentCreateInput
  ): Promise<PackageContentDoc> {
    const pkg = await ServicePackage.findById(packageId).select("_id name");
    if (!pkg) throw new Error("PACKAGE_NOT_FOUND");

    if (input.type === "signal" && !input.signal) {
      throw new Error("SIGNAL_REQUIRED");
    }

    const cleanBody = HtmlSanitizer.clean(input.body);
    const now = new Date();
    const doc = await PackageContent.create({
      packageId: pkg._id,
      type: input.type,
      title: input.title.trim(),
      body: cleanBody || undefined,
      signal: input.signal ? this.normalizeSignal(input.signal) : undefined,
      isPublished: input.publish === true,
      publishedAt: input.publish === true ? now : undefined,
      createdBy: actor.adminId as Types.ObjectId,
    });

    if (doc.isPublished) {
      await this.notifySubscribers(doc);
    }
    return doc;
  }

  static async update(
    id: Types.ObjectId | string,
    _actor: Actor,
    input: ContentUpdateInput
  ): Promise<PackageContentDoc> {
    const doc = await PackageContent.findById(id);
    if (!doc) throw new Error("CONTENT_NOT_FOUND");
    if (doc.archivedAt) throw new Error("CONTENT_ARCHIVED");

    if (input.title !== undefined) doc.title = input.title.trim();
    if (input.body !== undefined) {
      const cleaned = HtmlSanitizer.clean(input.body);
      doc.body = cleaned || undefined;
    }
    if (input.signal !== undefined) {
      if (doc.type !== "signal") throw new Error("CONTENT_NOT_SIGNAL");
      const existingResult = doc.signal?.result;
      doc.signal = {
        ...this.normalizeSignal(input.signal),
        ...(existingResult ? { result: existingResult } : {}),
      };
    }
    await doc.save();
    return doc;
  }

  static async publish(id: Types.ObjectId | string, _actor: Actor): Promise<PackageContentDoc> {
    const doc = await PackageContent.findById(id);
    if (!doc) throw new Error("CONTENT_NOT_FOUND");
    if (doc.archivedAt) throw new Error("CONTENT_ARCHIVED");
    if (doc.isPublished) return doc;
    doc.isPublished = true;
    doc.publishedAt = new Date();
    await doc.save();
    await this.notifySubscribers(doc);
    return doc;
  }

  static async unpublish(id: Types.ObjectId | string, _actor: Actor): Promise<PackageContentDoc> {
    const doc = await PackageContent.findById(id);
    if (!doc) throw new Error("CONTENT_NOT_FOUND");
    if (!doc.isPublished) return doc;
    doc.isPublished = false;
    await doc.save();
    return doc;
  }

  static async archive(id: Types.ObjectId | string, _actor: Actor): Promise<PackageContentDoc> {
    const doc = await PackageContent.findById(id);
    if (!doc) throw new Error("CONTENT_NOT_FOUND");
    if (doc.archivedAt) return doc;
    doc.archivedAt = new Date();
    doc.isPublished = false;
    await doc.save();
    return doc;
  }

  static async closeSignal(
    id: Types.ObjectId | string,
    _actor: Actor,
    result: SignalResultInput
  ): Promise<PackageContentDoc> {
    const doc = await PackageContent.findById(id);
    if (!doc) throw new Error("CONTENT_NOT_FOUND");
    if (doc.type !== "signal" || !doc.signal) throw new Error("CONTENT_NOT_SIGNAL");
    if (doc.signal.status !== "active") throw new Error("SIGNAL_NOT_ACTIVE");

    const closing: ISignalResult = {
      closedAt: new Date(),
      outcome: result.outcome,
      pips: Number.isFinite(result.pips) ? result.pips : undefined,
      note: result.note?.trim() || undefined,
    };
    doc.signal = {
      ...doc.signal,
      status: "closed",
      result: closing,
    };
    doc.markModified("signal");
    await doc.save();
    return doc;
  }

  /**
   * Verify the user has an active subscription for this package.
   * Admins are always allowed (they're the authors).
   */
  static async hasAccess(
    userId: Types.ObjectId | string,
    packageId: Types.ObjectId | string,
    role: UserRole
  ): Promise<boolean> {
    if (role === "super_admin") return true;
    const sub = await Subscription.findOne({
      userId,
      packageId,
      status: "active",
      endDate: { $gt: new Date() },
    }).select("_id");
    return !!sub;
  }

  static async listForSubscriber(
    packageId: Types.ObjectId | string,
    userId: Types.ObjectId | string,
    role: UserRole,
    filter?: { type?: PackageContentType }
  ): Promise<PackageContentDoc[]> {
    if (!(await this.hasAccess(userId, packageId, role))) {
      throw new Error("NO_SUBSCRIPTION");
    }
    const q: FilterQuery<PackageContentDoc> = {
      packageId,
      isPublished: true,
      archivedAt: { $exists: false },
    };
    if (filter?.type) q.type = filter.type;
    return PackageContent.find(q).sort({ publishedAt: -1, createdAt: -1 }).limit(200);
  }

  static async getForSubscriber(
    contentId: Types.ObjectId | string,
    userId: Types.ObjectId | string,
    role: UserRole
  ): Promise<PackageContentDoc> {
    const doc = await PackageContent.findById(contentId);
    if (!doc) throw new Error("CONTENT_NOT_FOUND");
    if (!doc.isPublished || doc.archivedAt) {
      // Admins can read drafts too via the admin endpoint; here we hide.
      throw new Error("CONTENT_NOT_FOUND");
    }
    if (!(await this.hasAccess(userId, doc.packageId, role))) {
      throw new Error("NO_SUBSCRIPTION");
    }
    return doc;
  }

  /**
   * Best-effort: notify all users with an active subscription on this package
   * that new content was published.
   */
  private static async notifySubscribers(doc: PackageContentDoc): Promise<void> {
    try {
      const subs = await Subscription.find({
        packageId: doc.packageId,
        status: "active",
        endDate: { $gt: new Date() },
      })
        .select("userId")
        .lean();

      const userIds = Array.from(new Set(subs.map((s) => String(s.userId))));
      if (userIds.length === 0) return;

      const pkg = await ServicePackage.findById(doc.packageId).select("name").lean();
      const pkgName = pkg?.name ?? "paket Anda";
      const title =
        doc.type === "signal"
          ? `Sinyal baru: ${doc.signal?.pair ?? doc.title}`
          : doc.title;
      const body =
        doc.type === "signal" && doc.signal
          ? `${doc.signal.direction} ${doc.signal.pair} @ ${doc.signal.entry}`
          : `Konten baru di ${pkgName}.`;

      await Promise.all(
        userIds.map((uid) =>
          NotificationService.sendInApp({
            userId: uid,
            type: "package_content_published",
            tone: "info",
            title,
            body,
            link: `/dashboard/packages/${String(doc.packageId)}`,
          })
        )
      );
    } catch {
      // best-effort
    }
  }
}
