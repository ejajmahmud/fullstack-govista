import path from "path";
import crypto from "crypto";
import type { Types } from "mongoose";
import { ServicePackage, Subscription, type PackageType } from "@/lib/db/models";
import { LocalStorage } from "@/lib/storage/local";

export type PackageSubscriptionStats = {
  active: number;
  expiringSoon: number;
  expired: number;
  cancelled: number;
};

/** Subscription is "expiring soon" when status=active AND endDate within next N days. */
const EXPIRING_SOON_DAYS = 5;

export type ListFilter = {
  type?: PackageType;
  status?: "active" | "inactive" | "all";
  q?: string;
};

export type ProductInput = {
  name: string;
  type: PackageType;
  description: string;
  price: number;
  durationDays: number;
  performanceFeePct?: number;
  headCoordinatorCommissionPct?: number;
  developerCommissionPct?: number;
  features: string[];
  isActive: boolean;
  responsiblePersonId: string;
  nomenclature: string;
};

const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export class ProductService {
  static async list(filter: ListFilter = {}) {
    const q: Record<string, unknown> = {};
    if (filter.type) q.type = filter.type;
    if (filter.status === "active") q.isActive = true;
    else if (filter.status === "inactive") q.isActive = false;
    if (filter.q) {
      const re = new RegExp(filter.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      q.name = re;
    }
    return ServicePackage.find(q).sort({ isActive: -1, createdAt: -1 }).limit(200).lean();
  }

  static async getById(id: string) {
    return ServicePackage.findById(id).lean();
  }

  static async create(
    input: ProductInput,
    createdBy: Types.ObjectId | string
  ): Promise<string> {
    this.validate(input);
    const doc = await ServicePackage.create({
      ...input,
      nomenclature: input.nomenclature.trim(),
      currency: "IDR",
      features: input.features.filter((f) => f.trim().length > 0),
      createdBy,
    });
    return String(doc._id);
  }

  static async update(id: string, input: Partial<ProductInput>): Promise<void> {
    if (input.name !== undefined && !input.name.trim()) {
      throw new Error("NAME_REQUIRED");
    }
    if (input.price !== undefined && input.price < 0) throw new Error("PRICE_INVALID");
    if (input.durationDays !== undefined && input.durationDays < 1) {
      throw new Error("DURATION_INVALID");
    }
    if (input.nomenclature !== undefined && !input.nomenclature.trim()) {
      throw new Error("NOMENCLATURE_REQUIRED");
    }
    if (input.responsiblePersonId !== undefined && !input.responsiblePersonId.trim()) {
      throw new Error("RESPONSIBLE_PERSON_REQUIRED");
    }

    const update: Record<string, unknown> = { ...input };
    if (input.features) {
      update.features = input.features.filter((f) => f.trim().length > 0);
    }
    if (input.nomenclature !== undefined) {
      update.nomenclature = input.nomenclature.trim();
    }
    const result = await ServicePackage.updateOne({ _id: id }, { $set: update });
    if (result.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  static async setActive(id: string, isActive: boolean): Promise<void> {
    const result = await ServicePackage.updateOne({ _id: id }, { $set: { isActive } });
    if (result.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  static async uploadImage(
    id: string,
    buffer: Buffer,
    originalFilename: string,
    mimeType: string,
    sizeBytes: number
  ): Promise<{ imageKey: string }> {
    if (sizeBytes <= 0) throw new Error("IMAGE_EMPTY");
    if (sizeBytes > MAX_IMAGE_BYTES) throw new Error("IMAGE_TOO_LARGE");
    if (!ALLOWED_IMAGE_MIMES.includes(mimeType as (typeof ALLOWED_IMAGE_MIMES)[number])) {
      throw new Error(`IMAGE_TYPE_INVALID:${mimeType}`);
    }

    const product = await ServicePackage.findById(id);
    if (!product) throw new Error("NOT_FOUND");

    const ext = this.extFor(originalFilename, mimeType);
    const fileKey = path.posix.join("products", String(product._id), `${crypto.randomUUID()}${ext}`);
    await LocalStorage.save(fileKey, buffer);

    const previousKey = product.imageKey;
    product.imageKey = fileKey;
    await product.save();

    if (previousKey) {
      await LocalStorage.delete(previousKey).catch(() => undefined);
    }

    return { imageKey: fileKey };
  }

  /**
   * For user-facing catalog only. Always filters to isActive=true.
   */
  static async listActiveForUsers(typeFilter?: PackageType) {
    const q: Record<string, unknown> = { isActive: true };
    if (typeFilter) q.type = typeFilter;
    return ServicePackage.find(q).sort({ price: 1 }).lean();
  }

  static async getActiveForUserById(id: string) {
    return ServicePackage.findOne({ _id: id, isActive: true }).lean();
  }

  /**
   * Aggregate subscription counts per package. Returns a Map keyed by
   * stringified packageId. Packages with no subscriptions are absent.
   *
   * Counts:
   *   - active: status=active (any endDate)
   *   - expiringSoon: status=active AND endDate within next 5 days
   *   - expired: status=expired
   *   - cancelled: status=cancelled
   */
  static async getSubscriptionStats(
    packageIds?: Array<Types.ObjectId | string>
  ): Promise<Map<string, PackageSubscriptionStats>> {
    const soonCutoff = new Date(Date.now() + EXPIRING_SOON_DAYS * 86400_000);
    const match: Record<string, unknown> = {};
    if (packageIds && packageIds.length > 0) {
      match.packageId = { $in: packageIds };
    }

    const rows = await Subscription.aggregate<{
      _id: Types.ObjectId;
      active: number;
      expiringSoon: number;
      expired: number;
      cancelled: number;
    }>([
      ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
      {
        $group: {
          _id: "$packageId",
          active: {
            $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] },
          },
          expiringSoon: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$status", "active"] },
                    { $lte: ["$endDate", soonCutoff] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          expired: {
            $sum: { $cond: [{ $eq: ["$status", "expired"] }, 1, 0] },
          },
          cancelled: {
            $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] },
          },
        },
      },
    ]);

    const out = new Map<string, PackageSubscriptionStats>();
    for (const r of rows) {
      out.set(String(r._id), {
        active: r.active,
        expiringSoon: r.expiringSoon,
        expired: r.expired,
        cancelled: r.cancelled,
      });
    }
    return out;
  }

  /** Threshold in days used for the "expiring soon" bucket. Exposed for UI labels. */
  static get expiringSoonDays(): number {
    return EXPIRING_SOON_DAYS;
  }

  private static validate(input: ProductInput) {
    if (!input.name?.trim()) throw new Error("NAME_REQUIRED");
    if (!input.description?.trim()) throw new Error("DESCRIPTION_REQUIRED");
    if (input.price < 0) throw new Error("PRICE_INVALID");
    if (input.durationDays < 1) throw new Error("DURATION_INVALID");
    if (!input.responsiblePersonId?.trim()) throw new Error("RESPONSIBLE_PERSON_REQUIRED");
    if (!input.nomenclature?.trim()) throw new Error("NOMENCLATURE_REQUIRED");
    if (input.performanceFeePct !== undefined) {
      if (input.performanceFeePct < 0 || input.performanceFeePct > 100) {
        throw new Error("PERFORMANCE_FEE_PCT_INVALID");
      }
    }
    if (input.headCoordinatorCommissionPct !== undefined) {
      if (input.headCoordinatorCommissionPct < 0 || input.headCoordinatorCommissionPct > 100) {
        throw new Error("HEAD_COORDINATOR_COMMISSION_PCT_INVALID");
      }
    }
    if (input.developerCommissionPct !== undefined) {
      if (input.developerCommissionPct < 0 || input.developerCommissionPct > 100) {
        throw new Error("DEVELOPER_COMMISSION_PCT_INVALID");
      }
    }
  }

  private static extFor(filename: string, mimeType: string): string {
    const fromName = path.extname(filename).toLowerCase();
    if (fromName) return fromName;
    if (mimeType === "image/png") return ".png";
    if (mimeType === "image/webp") return ".webp";
    return ".jpg";
  }
}
