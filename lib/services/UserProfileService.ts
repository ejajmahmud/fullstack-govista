import bcrypt from "bcryptjs";
import type { Types } from "mongoose";
import { User } from "@/lib/db/models";

export type ProfileUpdateInput = {
  phone?: string;
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    province?: string;
    postalCode?: string;
  };
  occupation?: string;
  employerName?: string;
  incomeRange?: string;
  npwp?: string;
};

export class UserProfileService {
  static async update(userId: Types.ObjectId | string, input: ProfileUpdateInput): Promise<void> {
    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");

    if (input.phone !== undefined) {
      const normalized = this.normalizePhone(input.phone);
      if (!/^62\d{8,15}$/.test(normalized)) throw new Error("PHONE_INVALID");
      user.phone = normalized;
    }
    if (input.address !== undefined) {
      user.address = {
        line1: input.address.line1 ?? user.address?.line1,
        line2: input.address.line2 ?? user.address?.line2,
        city: input.address.city ?? user.address?.city,
        province: input.address.province ?? user.address?.province,
        postalCode: input.address.postalCode ?? user.address?.postalCode,
      };
    }
    if (input.occupation !== undefined) user.occupation = input.occupation.trim() || undefined;
    if (input.employerName !== undefined) user.employerName = input.employerName.trim() || undefined;
    if (input.incomeRange !== undefined) user.incomeRange = input.incomeRange.trim() || undefined;
    if (input.npwp !== undefined) {
      const cleaned = input.npwp.replace(/\D/g, "");
      if (cleaned && !/^\d{15,16}$/.test(cleaned)) throw new Error("NPWP_INVALID");
      user.npwp = cleaned || undefined;
    }

    await user.save();
  }

  static async changePassword(
    userId: Types.ObjectId | string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    if (newPassword.length < 8) throw new Error("NEW_PASSWORD_TOO_SHORT");
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      throw new Error("NEW_PASSWORD_WEAK");
    }

    const user = await User.findById(userId);
    if (!user) throw new Error("USER_NOT_FOUND");

    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw new Error("CURRENT_PASSWORD_WRONG");

    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      throw new Error("NEW_PASSWORD_SAME_AS_OLD");
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();
  }

  private static normalizePhone(input: string): string {
    const digits = input.replace(/\D/g, "");
    if (digits.startsWith("62")) return digits;
    if (digits.startsWith("0")) return "62" + digits.substring(1);
    if (digits.startsWith("8")) return "62" + digits;
    return digits;
  }
}
