import { AgreementSequence } from "@/lib/db/models";

/**
 * Per-bulan counter untuk nomor dokumen perjanjian.
 * Format key: "YYYY-MM" — reset tiap bulan (jadi 001/Mei beda dengan 001/Juni).
 *
 * Atomic via findOneAndUpdate $inc + upsert. Race-safe.
 */
export class AgreementSequenceService {
  /**
   * Reserve next sequence untuk bulan-tahun saat ini.
   * Return padded 3-digit string (e.g. "001", "042").
   *
   * @param at Optional date untuk testing; default: now.
   */
  static async next(at: Date = new Date()): Promise<string> {
    const key = this.keyFor(at);
    const doc = await AgreementSequence.findOneAndUpdate(
      { key },
      { $inc: { count: 1 } },
      { new: true, upsert: true }
    );
    return String(doc.count).padStart(3, "0");
  }

  static keyFor(at: Date): string {
    const y = at.getFullYear();
    const m = String(at.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }
}
