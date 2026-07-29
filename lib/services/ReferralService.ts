import crypto from "crypto";
import type { Types } from "mongoose";
import { User } from "@/lib/db/models";
import type { UserRole } from "@/lib/db/types";

const REF_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const REF_CODE_LEN = 8;

export class ReferralService {
  static generateCode(): string {
    const bytes = crypto.randomBytes(REF_CODE_LEN);
    let out = "";
    for (let i = 0; i < REF_CODE_LEN; i++) {
      out += REF_CODE_ALPHABET[bytes[i] % REF_CODE_ALPHABET.length];
    }
    return out;
  }

  static async ensureCode(userId: Types.ObjectId | string): Promise<string> {
    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (user.referralCode) return user.referralCode;

    for (let i = 0; i < 8; i++) {
      const code = this.generateCode();
      const dup = await User.exists({ referralCode: code });
      if (!dup) {
        user.referralCode = code;
        await user.save();
        return code;
      }
    }
    throw new Error("REF_CODE_GENERATION_FAILED");
  }

  static async resolveActiveByRole(
    code: string,
    role: UserRole
  ): Promise<{ userId: Types.ObjectId; fullName: string } | null> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    const u = await User.findOne({ referralCode: normalized, role, status: "active" })
      .select("_id fullName")
      .lean();
    return u ? { userId: u._id as Types.ObjectId, fullName: u.fullName } : null;
  }

  static async resolveActiveByRoles(
    code: string,
    roles: UserRole[]
  ): Promise<{ userId: Types.ObjectId; fullName: string; role: UserRole } | null> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    const u = await User.findOne({ referralCode: normalized, role: { $in: roles }, status: "active" })
      .select("_id fullName role")
      .lean();
    return u
      ? { userId: u._id as Types.ObjectId, fullName: u.fullName, role: u.role as UserRole }
      : null;
  }
}
