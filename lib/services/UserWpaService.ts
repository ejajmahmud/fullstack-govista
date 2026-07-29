import type { Types } from "mongoose";
import { ServicePackage, UserWpa } from "@/lib/db/models";

export type UserWpaInput = {
  name: string;
  email?: string;
  licenseNumber: string;
  address?: string;
};

export type ManagedProduct = {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  nomenclature: string;
  price: number;
  durationDays: number;
};

export class UserWpaService {
  static async list() {
    return UserWpa.find({}).sort({ name: 1 }).lean();
  }

  static async getById(id: string) {
    return UserWpa.findById(id).lean();
  }

  static async findOrCreateAdminGovista(): Promise<string> {
    const existing = await UserWpa.findOne({ name: "Admin Govista" }).lean();
    if (existing) return String(existing._id);
    const created = await UserWpa.create({ name: "Admin Govista", licenseNumber: "admin-001" });
    return String(created._id);
  }

  static async create(input: UserWpaInput): Promise<string> {
    this.validate(input);
    const doc = await UserWpa.create({
      name: input.name.trim(),
      email: input.email?.trim() || undefined,
      licenseNumber: input.licenseNumber.trim(),
      address: input.address?.trim() || undefined,
    });
    return String(doc._id);
  }

  static async update(id: string, input: UserWpaInput): Promise<void> {
    this.validate(input);
    const result = await UserWpa.updateOne(
      { _id: id },
      {
        $set: {
          name: input.name.trim(),
          email: input.email?.trim() || undefined,
          licenseNumber: input.licenseNumber.trim(),
        },
      }
    );
    if (result.matchedCount === 0) throw new Error("NOT_FOUND");
  }

  /** Produk-produk yang WPA ini jadi penanggung jawab-nya. */
  static async listManagedProducts(wpaId: Types.ObjectId | string): Promise<ManagedProduct[]> {
    const rows = await ServicePackage.find({ responsiblePersonId: wpaId })
      .sort({ isActive: -1, name: 1 })
      .lean();
    return rows.map((p) => ({
      id: String(p._id),
      name: p.name,
      type: p.type,
      isActive: p.isActive,
      nomenclature: p.nomenclature ?? "000",
      price: p.price,
      durationDays: p.durationDays,
    }));
  }

  private static validate(input: UserWpaInput) {
    if (!input.name?.trim()) throw new Error("NAME_REQUIRED");
    if (!input.licenseNumber?.trim()) throw new Error("LICENSE_NUMBER_REQUIRED");
    if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
      throw new Error("EMAIL_INVALID");
    }
  }
}
