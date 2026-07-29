import crypto from "crypto";
import path from "path";
import type { Types } from "mongoose";
import {
  Broker,
  BrokerLink,
  IbClickLog,
  Purchase,
  type IBroker,
  type IBrokerLink,
} from "@/lib/db/models";
import { LocalStorage } from "@/lib/storage/local";
import { env } from "@/lib/env";

export type BrokerInput = {
  name: string;
  code: string;
  description?: string;
  websiteUrl?: string;
  ibSupportContact?: string;
  isActive: boolean;
};

export type BrokerLinkInput = {
  brokerId: string;
  packageId?: string;
  ibCode: string;
  redirectUrl: string;
  label: string;
  isActive: boolean;
};

const ALLOWED_LOGO_MIMES = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"] as const;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/;

export class BrokerService {
  static async list(activeOnly = false) {
    const filter = activeOnly ? { isActive: true } : {};
    return Broker.find(filter).sort({ isActive: -1, name: 1 }).lean();
  }

  static async getById(id: string) {
    return Broker.findById(id).lean();
  }

  static async getByCode(code: string) {
    return Broker.findOne({ code: code.toLowerCase() }).lean();
  }

  static async create(
    input: BrokerInput,
    createdBy?: Types.ObjectId | string
  ): Promise<{ id: string }> {
    this.validate(input);
    const code = input.code.toLowerCase().trim();
    const dup = await Broker.exists({ code });
    if (dup) throw new Error("CODE_TAKEN");

    const doc = await Broker.create({
      ...input,
      code,
      createdBy,
    });
    return { id: String(doc._id) };
  }

  static async update(id: string, input: Partial<BrokerInput>): Promise<void> {
    if (input.code !== undefined) {
      const code = input.code.toLowerCase().trim();
      if (!SLUG_RE.test(code)) throw new Error("CODE_FORMAT_INVALID");
      const dup = await Broker.exists({ code, _id: { $ne: id } });
      if (dup) throw new Error("CODE_TAKEN");
      input.code = code;
    }
    if (input.name !== undefined && !input.name.trim()) throw new Error("NAME_REQUIRED");

    const result = await Broker.updateOne({ _id: id }, { $set: input });
    if (result.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  static async setActive(id: string, isActive: boolean): Promise<void> {
    const r = await Broker.updateOne({ _id: id }, { $set: { isActive } });
    if (r.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  static async uploadLogo(
    id: string,
    buffer: Buffer,
    originalFilename: string,
    mimeType: string,
    sizeBytes: number
  ): Promise<{ logoKey: string }> {
    if (sizeBytes <= 0) throw new Error("LOGO_EMPTY");
    if (sizeBytes > MAX_LOGO_BYTES) throw new Error("LOGO_TOO_LARGE");
    if (!ALLOWED_LOGO_MIMES.includes(mimeType as (typeof ALLOWED_LOGO_MIMES)[number])) {
      throw new Error(`LOGO_TYPE_INVALID:${mimeType}`);
    }

    const broker = await Broker.findById(id);
    if (!broker) throw new Error("NOT_FOUND");

    const ext = this.extFor(originalFilename, mimeType);
    const fileKey = path.posix.join("brokers", String(broker._id), `${crypto.randomUUID()}${ext}`);
    await LocalStorage.save(fileKey, buffer);

    const previousKey = broker.logoKey;
    broker.logoKey = fileKey;
    await broker.save();

    if (previousKey) await LocalStorage.delete(previousKey).catch(() => undefined);

    return { logoKey: fileKey };
  }

  // ─── Links ───────────────────────────────────────────────────────────────

  static async listLinks(brokerId: string) {
    return BrokerLink.find({ brokerId })
      .populate<{ packageId: { _id: Types.ObjectId; name: string } | null }>("packageId", "name")
      .sort({ createdAt: -1 })
      .lean();
  }

  static async createLink(input: BrokerLinkInput): Promise<{ id: string }> {
    if (!input.label.trim()) throw new Error("LABEL_REQUIRED");
    if (!input.ibCode.trim()) throw new Error("IB_CODE_REQUIRED");
    try {
      // eslint-disable-next-line no-new
      new URL(input.redirectUrl);
    } catch {
      throw new Error("REDIRECT_URL_INVALID");
    }

    const broker = await Broker.exists({ _id: input.brokerId });
    if (!broker) throw new Error("BROKER_NOT_FOUND");

    const doc = await BrokerLink.create({
      brokerId: input.brokerId,
      packageId: input.packageId || undefined,
      ibCode: input.ibCode.trim(),
      redirectUrl: input.redirectUrl.trim(),
      label: input.label.trim(),
      isActive: input.isActive,
    });
    return { id: String(doc._id) };
  }

  static async updateLink(linkId: string, input: Partial<BrokerLinkInput>): Promise<void> {
    if (input.redirectUrl !== undefined) {
      try {
        // eslint-disable-next-line no-new
        new URL(input.redirectUrl);
      } catch {
        throw new Error("REDIRECT_URL_INVALID");
      }
    }
    const update: Partial<IBrokerLink> = {
      label: input.label?.trim(),
      ibCode: input.ibCode?.trim(),
      redirectUrl: input.redirectUrl?.trim(),
      isActive: input.isActive,
    };
    // packageId can be unset by passing empty string
    if (input.packageId !== undefined) {
      update.packageId = input.packageId
        ? (input.packageId as unknown as Types.ObjectId)
        : undefined;
    }
    Object.keys(update).forEach((k) => {
      if (update[k as keyof typeof update] === undefined) delete update[k as keyof typeof update];
    });
    const r = await BrokerLink.updateOne({ _id: linkId }, { $set: update });
    if (r.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  static async deleteLink(linkId: string): Promise<void> {
    const r = await BrokerLink.deleteOne({ _id: linkId });
    if (r.deletedCount === 0) throw new Error("NOT_FOUND");
  }

  // ─── User-side ────────────────────────────────────────────────────────────

  /** True if user has at least 1 paid purchase (visibility gate for /dashboard/brokers). */
  static async userHasPaidPurchase(userId: Types.ObjectId | string): Promise<boolean> {
    const exists = await Purchase.exists({ userId, status: "paid" });
    return !!exists;
  }

  /** Active brokers + their active links, for user-side catalog. */
  static async listActiveForUsers(): Promise<
    Array<{
      broker: Pick<IBroker, "name" | "code" | "description" | "logoKey" | "websiteUrl"> & {
        id: string;
      };
      links: Array<{ id: string; label: string; ibCode: string; packageId: string | null }>;
    }>
  > {
    const brokers = await Broker.find({ isActive: true }).sort({ name: 1 }).lean();
    const brokerIds = brokers.map((b) => b._id);
    const links = await BrokerLink.find({
      brokerId: { $in: brokerIds },
      isActive: true,
    })
      .sort({ createdAt: -1 })
      .lean();

    return brokers.map((b) => ({
      broker: {
        id: String(b._id),
        name: b.name,
        code: b.code,
        description: b.description,
        logoKey: b.logoKey,
        websiteUrl: b.websiteUrl,
      },
      links: links
        .filter((l) => String(l.brokerId) === String(b._id))
        .map((l) => ({
          id: String(l._id),
          label: l.label,
          ibCode: l.ibCode,
          packageId: l.packageId ? String(l.packageId) : null,
        })),
    }));
  }

  /**
   * Record a click + return the redirect URL with IB code.
   * Throws if link inactive/not found.
   */
  static async recordClickAndResolve(
    linkId: string,
    userId: Types.ObjectId | string | null,
    ip: string | undefined,
    userAgent: string | undefined,
    referrer: string | undefined
  ): Promise<{ redirectUrl: string }> {
    const link = await BrokerLink.findById(linkId);
    if (!link || !link.isActive) throw new Error("LINK_NOT_AVAILABLE");

    const broker = await Broker.findById(link.brokerId);
    if (!broker || !broker.isActive) throw new Error("BROKER_NOT_AVAILABLE");

    await IbClickLog.create({
      userId: userId ?? undefined,
      brokerId: link.brokerId,
      brokerLinkId: link._id,
      ipHash: ip ? this.hashIp(ip) : undefined,
      userAgent: userAgent?.slice(0, 500),
      referrer: referrer?.slice(0, 500),
      clickedAt: new Date(),
    });

    return { redirectUrl: link.redirectUrl };
  }

  static async clickStats(brokerId?: string) {
    const match = brokerId ? { brokerId } : {};
    const total = await IbClickLog.countDocuments(match);
    const last30 = await IbClickLog.countDocuments({
      ...match,
      clickedAt: { $gte: new Date(Date.now() - 30 * 86400_000) },
    });
    return { total, last30 };
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private static validate(input: BrokerInput) {
    if (!input.name?.trim()) throw new Error("NAME_REQUIRED");
    const code = input.code.toLowerCase().trim();
    if (!SLUG_RE.test(code)) throw new Error("CODE_FORMAT_INVALID");
  }

  private static extFor(filename: string, mimeType: string): string {
    const fromName = path.extname(filename).toLowerCase();
    if (fromName) return fromName;
    if (mimeType === "image/png") return ".png";
    if (mimeType === "image/webp") return ".webp";
    if (mimeType === "image/svg+xml") return ".svg";
    return ".jpg";
  }

  private static hashIp(ip: string): string {
    return crypto.createHmac("sha256", env.NEXTAUTH_SECRET).update(ip).digest("hex").slice(0, 24);
  }
}
