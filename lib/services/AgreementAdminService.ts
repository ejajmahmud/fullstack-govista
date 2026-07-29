import type { Types } from "mongoose";
import {
  Agreement,
  User,
  type AgreementKind,
  type AgreementPurpose,
} from "@/lib/db/models";

export type AgreementInput = {
  version: string;
  title: string;
  body: string;
  purpose: AgreementPurpose;
  kind: AgreementKind;
};

export type AgreementListItem = {
  id: string;
  version: string;
  title: string;
  isActive: boolean;
  purpose: AgreementPurpose;
  kind: AgreementKind;
  acceptedCount: number;
  createdAt: Date;
  updatedAt: Date;
};

const VERSION_PATTERN = /^v?\d+(\.\d+)*$/i;

export class AgreementAdminService {
  static async list(): Promise<AgreementListItem[]> {
    const items = await Agreement.find({}).sort({ createdAt: -1 }).lean();

    // Bulk count accepted users per version (one round-trip via aggregation)
    const versions = items.map((i) => i.version);
    const counts = await User.aggregate<{ _id: string; count: number }>([
      { $match: { agreementVersion: { $in: versions } } },
      { $group: { _id: "$agreementVersion", count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [c._id, c.count]));

    // Composite agreementVersion (tos:vX|privacy:vY) — count contributions per side
    const composites = await User.aggregate<{ _id: string; count: number }>([
      { $match: { agreementVersion: /^tos:.+\|privacy:.+$/ } },
      { $group: { _id: "$agreementVersion", count: { $sum: 1 } } },
    ]);
    for (const c of composites) {
      const m = c._id.match(/^tos:([^|]+)\|privacy:(.+)$/);
      if (!m) continue;
      countMap.set(m[1], (countMap.get(m[1]) ?? 0) + c.count);
      countMap.set(m[2], (countMap.get(m[2]) ?? 0) + c.count);
    }

    return items.map((a) => ({
      id: String(a._id),
      version: a.version,
      title: a.title,
      isActive: a.isActive,
      // Legacy docs without purpose are treated as registration
      purpose: (a.purpose ?? "registration") as AgreementPurpose,
      kind: (a.kind ?? "legacy") as AgreementKind,
      acceptedCount: countMap.get(a.version) ?? 0,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    }));
  }

  static async getById(id: string) {
    return Agreement.findById(id).lean();
  }

  static async create(
    input: AgreementInput,
    createdBy?: Types.ObjectId | string
  ): Promise<{ id: string }> {
    this.validate(input);

    const exists = await Agreement.exists({
      kind: input.kind,
      version: input.version,
    });
    if (exists) throw new Error("VERSION_TAKEN");

    const doc = await Agreement.create({
      version: input.version.trim(),
      title: input.title.trim(),
      body: input.body,
      purpose: input.purpose,
      kind: input.kind,
      isActive: false,
      createdBy,
    });
    return { id: String(doc._id) };
  }

  static async update(id: string, input: Partial<AgreementInput>): Promise<void> {
    const cur = await Agreement.findById(id);
    if (!cur) throw new Error("NOT_FOUND");
    if (cur.isActive) throw new Error("CANNOT_EDIT_ACTIVE");

    if (input.version !== undefined && input.version !== cur.version) {
      if (!VERSION_PATTERN.test(input.version.trim())) {
        throw new Error("VERSION_FORMAT_INVALID");
      }
      const dup = await Agreement.exists({
        kind: cur.kind,
        version: input.version,
        _id: { $ne: cur._id },
      });
      if (dup) throw new Error("VERSION_TAKEN");
      cur.version = input.version.trim();
    }
    if (input.title !== undefined) {
      if (!input.title.trim()) throw new Error("TITLE_REQUIRED");
      cur.title = input.title.trim();
    }
    if (input.body !== undefined) {
      if (!input.body.trim()) throw new Error("BODY_REQUIRED");
      cur.body = input.body;
    }
    await cur.save();
  }

  /**
   * Activate this version within its kind: only one agreement per kind may be
   * active at a time. Other kinds are unaffected.
   */
  static async activate(id: string): Promise<void> {
    const cur = await Agreement.findById(id);
    if (!cur) throw new Error("NOT_FOUND");
    if (cur.isActive) return; // idempotent

    const kind = (cur.kind ?? "legacy") as AgreementKind;

    await Agreement.bulkWrite([
      {
        updateMany: {
          filter: { isActive: true, kind },
          update: { $set: { isActive: false } },
        },
      },
      {
        updateOne: {
          filter: { _id: cur._id },
          update: { $set: { isActive: true } },
        },
      },
    ]);
  }

  private static validate(input: AgreementInput) {
    if (!input.version?.trim()) throw new Error("VERSION_REQUIRED");
    if (!VERSION_PATTERN.test(input.version.trim())) throw new Error("VERSION_FORMAT_INVALID");
    if (!input.title?.trim()) throw new Error("TITLE_REQUIRED");
    if (!input.body?.trim()) throw new Error("BODY_REQUIRED");
    if (input.body.length < 50) throw new Error("BODY_TOO_SHORT");
    if (!input.purpose) throw new Error("PURPOSE_REQUIRED");
    if (input.purpose !== "registration") throw new Error("PURPOSE_INVALID");
    if (!input.kind) throw new Error("KIND_REQUIRED");
    if (input.kind !== "tos" && input.kind !== "privacy" && input.kind !== "legacy") {
      throw new Error("KIND_INVALID");
    }
  }
}
