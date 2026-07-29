import type { Types } from "mongoose";
import { Voucher, type VoucherDoc } from "@/lib/db/models";

export type VoucherInput = {
  code: string;
  discountPct: number;
  appliesToAllPackages: boolean;
  packageIds: string[];
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
};

export type VoucherListItem = {
  id: string;
  code: string;
  discountPct: number;
  appliesToAllPackages: boolean;
  packageIds: string[];
  validFrom: string;
  validUntil: string;
  isActive: boolean;
  usageCount: number;
  /** Computed: expired | upcoming | active | inactive */
  state: "active" | "upcoming" | "expired" | "inactive";
};

export type VoucherPreview =
  | {
      ok: true;
      voucherId: string;
      code: string;
      discountPct: number;
      originalAmount: number;
      discountAmount: number;
      finalAmount: number;
    }
  | { ok: false; error: VoucherErrorCode };

export type VoucherErrorCode =
  | "VOUCHER_NOT_FOUND"
  | "VOUCHER_INACTIVE"
  | "VOUCHER_NOT_YET_ACTIVE"
  | "VOUCHER_EXPIRED"
  | "VOUCHER_NOT_APPLICABLE";

function deriveState(v: { isActive: boolean; validFrom: Date; validUntil: Date }): VoucherListItem["state"] {
  if (!v.isActive) return "inactive";
  const now = new Date();
  if (now < v.validFrom) return "upcoming";
  if (now > v.validUntil) return "expired";
  return "active";
}

function toListItem(v: VoucherDoc | Awaited<ReturnType<typeof Voucher.findOne>>): VoucherListItem {
  // v is either a doc or a lean object; both have the fields below
  const obj = (v as VoucherDoc).toObject?.() ?? (v as unknown as IVoucherLean);
  return {
    id: String(obj._id),
    code: obj.code,
    discountPct: obj.discountPct,
    appliesToAllPackages: obj.appliesToAllPackages,
    packageIds: (obj.packageIds ?? []).map((p) => String(p)),
    validFrom: obj.validFrom.toISOString(),
    validUntil: obj.validUntil.toISOString(),
    isActive: obj.isActive,
    usageCount: obj.usageCount ?? 0,
    state: deriveState({
      isActive: obj.isActive,
      validFrom: obj.validFrom,
      validUntil: obj.validUntil,
    }),
  };
}

type IVoucherLean = {
  _id: Types.ObjectId;
  code: string;
  discountPct: number;
  appliesToAllPackages: boolean;
  packageIds: Types.ObjectId[];
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
  usageCount: number;
};

export class VoucherService {
  static async list(): Promise<VoucherListItem[]> {
    const rows = await Voucher.find({}).sort({ createdAt: -1 }).lean();
    return rows.map((r) => toListItem(r as VoucherDoc));
  }

  static async getById(id: string): Promise<VoucherListItem | null> {
    const v = await Voucher.findById(id).lean();
    if (!v) return null;
    return toListItem(v as VoucherDoc);
  }

  static async create(input: VoucherInput, createdBy: Types.ObjectId | string): Promise<string> {
    this.validate(input);
    const doc = await Voucher.create({
      code: input.code.trim().toUpperCase(),
      discountPct: input.discountPct,
      appliesToAllPackages: input.appliesToAllPackages,
      packageIds: input.appliesToAllPackages ? [] : input.packageIds,
      validFrom: input.validFrom,
      validUntil: input.validUntil,
      isActive: input.isActive,
      usageCount: 0,
      createdBy,
    });
    return String(doc._id);
  }

  static async update(id: string, input: VoucherInput): Promise<void> {
    this.validate(input);
    const result = await Voucher.updateOne(
      { _id: id },
      {
        $set: {
          code: input.code.trim().toUpperCase(),
          discountPct: input.discountPct,
          appliesToAllPackages: input.appliesToAllPackages,
          packageIds: input.appliesToAllPackages ? [] : input.packageIds,
          validFrom: input.validFrom,
          validUntil: input.validUntil,
          isActive: input.isActive,
        },
      }
    );
    if (result.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  static async setActive(id: string, isActive: boolean): Promise<void> {
    const result = await Voucher.updateOne({ _id: id }, { $set: { isActive } });
    if (result.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  /**
   * Validate + compute discount without committing. Used for live preview on
   * the product detail page and as the source-of-truth call inside
   * PurchaseService.create.
   */
  static async preview(
    code: string,
    packageId: string,
    packagePrice: number
  ): Promise<VoucherPreview> {
    const v = await Voucher.findOne({ code: code.trim().toUpperCase() }).lean();
    if (!v) return { ok: false, error: "VOUCHER_NOT_FOUND" };
    if (!v.isActive) return { ok: false, error: "VOUCHER_INACTIVE" };
    const now = new Date();
    if (now < v.validFrom) return { ok: false, error: "VOUCHER_NOT_YET_ACTIVE" };
    if (now > v.validUntil) return { ok: false, error: "VOUCHER_EXPIRED" };
    if (
      !v.appliesToAllPackages &&
      !(v.packageIds ?? []).some((id) => String(id) === packageId)
    ) {
      return { ok: false, error: "VOUCHER_NOT_APPLICABLE" };
    }
    const discountAmount = Math.floor((packagePrice * v.discountPct) / 100);
    const finalAmount = Math.max(0, packagePrice - discountAmount);
    return {
      ok: true,
      voucherId: String(v._id),
      code: v.code,
      discountPct: v.discountPct,
      originalAmount: packagePrice,
      discountAmount,
      finalAmount,
    };
  }

  static async incrementUsage(voucherId: Types.ObjectId | string): Promise<void> {
    await Voucher.updateOne({ _id: voucherId }, { $inc: { usageCount: 1 } });
  }

  /** Total discount granted across paid purchases — for financial reports. */
  static async totalDiscountForPaidPurchases(from: Date, to: Date): Promise<number> {
    const { Purchase } = await import("@/lib/db/models");
    const rows = await Purchase.aggregate<{ total: number }>([
      {
        $match: {
          status: "paid",
          paidAt: { $gte: from, $lte: to },
          discountAmount: { $gt: 0 },
        },
      },
      { $group: { _id: null, total: { $sum: "$discountAmount" } } },
    ]);
    return rows[0]?.total ?? 0;
  }

  private static validate(input: VoucherInput) {
    if (!input.code?.trim()) throw new Error("CODE_REQUIRED");
    if (input.code.trim().length < 3 || input.code.trim().length > 32) {
      throw new Error("CODE_LENGTH_INVALID");
    }
    if (!/^[A-Z0-9-_]+$/i.test(input.code.trim())) {
      throw new Error("CODE_FORMAT_INVALID");
    }
    if (input.discountPct < 1 || input.discountPct > 100) {
      throw new Error("DISCOUNT_PCT_INVALID");
    }
    if (!input.appliesToAllPackages && (!input.packageIds || input.packageIds.length === 0)) {
      throw new Error("PACKAGES_REQUIRED");
    }
    if (!(input.validFrom instanceof Date) || isNaN(input.validFrom.getTime())) {
      throw new Error("VALID_FROM_INVALID");
    }
    if (!(input.validUntil instanceof Date) || isNaN(input.validUntil.getTime())) {
      throw new Error("VALID_UNTIL_INVALID");
    }
    if (input.validUntil <= input.validFrom) {
      throw new Error("DATE_RANGE_INVALID");
    }
  }
}
