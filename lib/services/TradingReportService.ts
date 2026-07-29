import path from "path";
import crypto from "crypto";
import * as XLSX from "xlsx";
import type { Types } from "mongoose";
import { TradingReport, type ITradingReportRow } from "@/lib/db/models";
import { LocalStorage } from "@/lib/storage/local";

/**
 * Required Excel column headers (case-insensitive, leading/trailing whitespace ignored).
 * Synonyms supported for common Indonesian / English variations.
 */
const COLUMN_SYNONYMS: Record<string, string[]> = {
  accountName: ["account name", "nama akun", "nama"],
  accountNumber: ["account number", "no akun", "nomor akun", "account no"],
  balance: ["balance", "saldo", "current balance"],
  highWatermark: [
    "high watermark",
    "highwatermark",
    "hwm",
    "watermark",
    "saldo tertinggi",
  ],
};

const MAX_ROWS = 5000;

function normalizeHeader(s: string): string {
  return String(s).trim().toLowerCase();
}

function findColumn(
  headers: string[],
  field: keyof typeof COLUMN_SYNONYMS
): number {
  const synonyms = COLUMN_SYNONYMS[field].map((s) => s.toLowerCase());
  return headers.findIndex((h) => synonyms.includes(h));
}

export class TradingReportService {
  /**
   * Parse uploaded Excel buffer and persist a TradingReport document.
   */
  static async upload(
    fileBuffer: Buffer,
    originalFilename: string,
    periodStart: Date,
    periodEnd: Date,
    uploadedBy: Types.ObjectId | string
  ): Promise<{ reportId: string; rowCount: number }> {
    if (periodStart >= periodEnd) throw new Error("PERIOD_INVALID");

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(fileBuffer, { type: "buffer" });
    } catch (err) {
      throw new Error(`EXCEL_PARSE_FAILED:${(err as Error).message}`);
    }

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) throw new Error("EMPTY_WORKBOOK");
    const sheet = workbook.Sheets[sheetName];
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
    if (aoa.length < 2) throw new Error("REPORT_HAS_NO_DATA");

    const headerRow = (aoa[0] as unknown[]).map((c) => normalizeHeader(String(c)));
    const idxName = findColumn(headerRow, "accountName");
    const idxNo = findColumn(headerRow, "accountNumber");
    const idxBal = findColumn(headerRow, "balance");
    const idxHwm = findColumn(headerRow, "highWatermark");

    if (idxName < 0 || idxNo < 0 || idxBal < 0) {
      throw new Error(
        `MISSING_COLUMNS: accountName=${idxName}, accountNumber=${idxNo}, balance=${idxBal}, highWatermark=${idxHwm} — header found: [${headerRow.join(", ")}]`
      );
    }

    const rows: ITradingReportRow[] = [];
    for (let r = 1; r < aoa.length && rows.length < MAX_ROWS; r++) {
      const row = aoa[r] as unknown[];
      if (!row || row.length === 0) continue;
      const accountName = String(row[idxName] ?? "").trim();
      const accountNumber = String(row[idxNo] ?? "").trim();
      if (!accountName && !accountNumber) continue; // skip blanks

      const balance = Number(row[idxBal] ?? 0) || 0;
      const highWatermark = idxHwm >= 0 ? Number(row[idxHwm] ?? 0) || 0 : 0;
      const profit = Math.max(0, balance - highWatermark);

      rows.push({
        accountName,
        accountNumber,
        balance,
        highWatermark,
        profit,
        raw: this.captureRaw(headerRow, row),
      });
    }

    if (rows.length === 0) throw new Error("NO_VALID_ROWS");

    // Save file
    const ext = path.extname(originalFilename).toLowerCase() || ".xlsx";
    const fileKey = path.posix.join(
      "trading-reports",
      `${crypto.randomUUID()}${ext}`
    );
    await LocalStorage.save(fileKey, fileBuffer);

    const doc = await TradingReport.create({
      fileKey,
      originalFilename,
      uploadedBy,
      periodStart,
      periodEnd,
      rows,
      rowCount: rows.length,
      status: "parsed",
    });

    return { reportId: String(doc._id), rowCount: rows.length };
  }

  static async getById(id: string) {
    return TradingReport.findById(id).lean();
  }

  static async list(limit = 50) {
    return TradingReport.find({})
      .select("-rows.raw") // skip raw cells in list view
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  }

  /**
   * Match unmatched rows to users by accountNumber.
   * Phase 1: simple — admin manually links when generating invoices.
   * (We could add a `userId` mapping config to user.tradingAccounts later.)
   */
  static async matchRowToUser(
    reportId: string,
    accountNumber: string,
    userId: Types.ObjectId | string
  ): Promise<void> {
    await TradingReport.updateOne(
      { _id: reportId, "rows.accountNumber": accountNumber },
      { $set: { "rows.$.userId": userId } }
    );
  }

  private static captureRaw(headers: string[], row: unknown[]): Record<string, unknown> {
    const obj: Record<string, unknown> = {};
    for (let i = 0; i < headers.length; i++) {
      obj[headers[i] || `col_${i}`] = row[i];
    }
    return obj;
  }
}
