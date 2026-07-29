import fs from "fs/promises";
import path from "path";
import os from "os";
import { spawn } from "child_process";
import crypto from "crypto";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { AgreementSequenceService } from "@/lib/services/AgreementSequenceService";
import { VISTAMAJU_HQ_ADDRESS } from "@/lib/db/models";

const DEFAULT_ADDRESS_FALLBACK = "—";
const DEFAULT_OCCUPATION_FALLBACK = "—";

const TEMPLATE_PATH = path.join(process.cwd(), "lib/pdf/templates/perjanjian-jasa-vpb.docx");
const SOFFICE_BIN = process.env.SOFFICE_BIN || "soffice";
const CONVERT_TIMEOUT_MS = 15_000;

/**
 * Versi template — di-snapshot ke `purchase.agreementVersion` untuk audit trail.
 * Bump string ini setiap kali docx template di-edit dgn perubahan substantif
 * yang berdampak hukum (perubahan klausul, harga, dll).
 */
export const TEMPLATE_VERSION = "v1.0";

/** Domain input untuk render perjanjian PDF. */
export type PerjanjianInput = {
  purchase: {
    purchaseNo: string;
    paidAt?: Date | null;
    createdAt: Date;
  };
  package: {
    name: string;
    nomenclature: string;
    durationDays: number;
  };
  wpa: {
    name: string;
    licenseNumber: string;
    address?: string | null;
  };
  klien: {
    fullName: string;
    occupation?: string | null;
    ktpAddress?: string | null;
  };
};

const BULAN_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const HARI_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

function pad(n: number, len = 2): string {
  return String(n).padStart(len, "0");
}

export class AgreementDocxRenderer {
  /**
   * Render dokumen perjanjian dari template docx → buffer PDF.
   * Steps: fill placeholders via docxtemplater → docx buffer → libreoffice convert → pdf buffer.
   *
   * 22 placeholder didukung (12 dari docx asli + 10 hasil inject script):
   *   Tanggal: [noSequence] [bulanBerjalanRomawi] [bulanBerjalan] [tahunBerjalan]
   *            [hariBerjalan] [tanggalBerjalan] [date] [dateDMY]
   *   Paket:   [namaPaket] [nomenklauturPaket]
   *   Pihak I: [namaPenanggungJawabPaket] [alamatPenanggungJawabPaket]
   *   Klien:   [namaUser] [pekerjaanUser] [alamatUser]
   *   Pasal 2: [jangkaWaktu] [tanggalMulai] [bulanMulai] [tahunMulai]
   *            [tanggalBerakhir] [bulanBerakhir] [tahunBerakhir]
   */
  static async renderForPurchase(input: PerjanjianInput): Promise<Uint8Array> {
    const noSequence = await AgreementSequenceService.next();
    const docxBuf = await this.fill(input, noSequence);
    return this.convertToPdf(docxBuf);
  }

  /** Fill placeholders di template; return docx buffer. Stateless: no DB writes. */
  static async fill(
    input: PerjanjianInput,
    noSequence: string,
    now: Date = new Date()
  ): Promise<Buffer> {
    const tplBuf = await fs.readFile(TEMPLATE_PATH);

    // PIZZIP first, supaya kita bisa pre-sanitize XML
    const zip = new PizZip(tplBuf);

    // Sanitize: rename placeholder `[date(fromat DD-MM-YYYY)]` -> `[dateDMY]`.
    // Docxtemplater treats `[...]` content as JS expression; `(`/`)` would break parser.
    // Replace in document.xml only; safe because that's where text content lives.
    const docXml = zip.file("word/document.xml")?.asText();
    if (docXml) {
      const cleaned = docXml.replace(/\[date\(fromat DD-MM-YYYY\)\]/g, "[dateDMY]");
      zip.file("word/document.xml", cleaned);
    }

    const tahun = now.getFullYear();
    const bulanIdx = now.getMonth(); // 0-11
    const tanggal = now.getDate();
    const hari = HARI_ID[now.getDay()];

    // Pasal 2: kontrak mulai = signing date = now; berakhir = now + durationDays
    const endDate = new Date(now);
    endDate.setDate(endDate.getDate() + input.package.durationDays);

    const data = {
      // Tanggal sekarang
      noSequence,
      bulanBerjalanRomawi: ROMAN[bulanIdx],
      bulanBerjalan: BULAN_ID[bulanIdx],
      tahunBerjalan: String(tahun),
      hariBerjalan: hari,
      tanggalBerjalan: String(tanggal),
      date: `${tanggal} ${BULAN_ID[bulanIdx]} ${tahun}`,
      dateDMY: `${pad(tanggal)}-${pad(bulanIdx + 1)}-${tahun}`,
      // Paket
      namaPaket: input.package.name,
      nomenklauturPaket: input.package.nomenclature,
      // Pihak I (WPA)
      namaPenanggungJawabPaket: input.wpa.name,
      alamatPenanggungJawabPaket: this.resolveWpaAddress(input.wpa.address),
      // Pihak II (Klien)
      namaUser: input.klien.fullName,
      pekerjaanUser: input.klien.occupation?.trim() || DEFAULT_OCCUPATION_FALLBACK,
      alamatUser: input.klien.ktpAddress?.trim() || DEFAULT_ADDRESS_FALLBACK,
      // Pasal 2 jangka waktu
      jangkaWaktu: `${input.package.durationDays} (${this.spellOut(input.package.durationDays)}) hari`,
      tanggalMulai: String(tanggal),
      bulanMulai: BULAN_ID[bulanIdx],
      tahunMulai: String(tahun),
      tanggalBerakhir: String(endDate.getDate()),
      bulanBerakhir: BULAN_ID[endDate.getMonth()],
      tahunBerakhir: String(endDate.getFullYear()),
    };

    const doc = new Docxtemplater(zip, {
      delimiters: { start: "[", end: "]" },
      paragraphLoop: true,
      linebreaks: true,
      // Treat the whole tag content as a literal property name (skip expression parsing).
      // Handles tags with non-identifier chars like `[date(fromat...)]` already sanitized,
      // and prevents e.g. `[date]` being parsed as a function call.
      parser: (tag) => ({
        get(scope: Record<string, unknown>) {
          return scope[tag];
        },
      }),
    });

    doc.render(data);

    const out = doc.getZip().generate({
      type: "nodebuffer",
      compression: "DEFLATE",
    });
    return out;
  }

  /**
   * Convert docx buffer → PDF buffer via headless LibreOffice.
   *
   * Safeguards:
   *   1. Profile isolation: -env:UserInstallation=file:///tmp/lo-<uuid>
   *      Prevent lock collision waktu concurrent calls.
   *   2. Timeout 15s + SIGKILL: hung process otomatis dibunuh.
   *   3. Tmp dir cleanup: docx input + pdf output + profile dir dihapus setelah selesai.
   */
  static async convertToPdf(docxBuffer: Buffer): Promise<Uint8Array> {
    const id = crypto.randomUUID();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `govista-pdf-${id}-`));
    const profileDir = path.join(tmpDir, "lo-profile");
    const inputDocx = path.join(tmpDir, "input.docx");
    const outputPdf = path.join(tmpDir, "input.pdf");

    try {
      await fs.writeFile(inputDocx, docxBuffer);

      await new Promise<void>((resolve, reject) => {
        const proc = spawn(
          SOFFICE_BIN,
          [
            "--headless",
            "--nologo",
            "--nofirststartwizard",
            `-env:UserInstallation=file://${profileDir}`,
            "--convert-to",
            "pdf",
            "--outdir",
            tmpDir,
            inputDocx,
          ],
          { stdio: ["ignore", "pipe", "pipe"] }
        );

        let stderr = "";
        proc.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString("utf-8");
        });

        const killTimer = setTimeout(() => {
          proc.kill("SIGKILL");
          reject(new Error(`LibreOffice convert TIMEOUT after ${CONVERT_TIMEOUT_MS}ms`));
        }, CONVERT_TIMEOUT_MS);

        proc.on("error", (err) => {
          clearTimeout(killTimer);
          reject(new Error(`LibreOffice spawn failed: ${err.message}`));
        });

        proc.on("close", (code) => {
          clearTimeout(killTimer);
          if (code === 0) resolve();
          else
            reject(
              new Error(
                `LibreOffice exit code ${code}; stderr=${stderr.trim().slice(0, 500)}`
              )
            );
        });
      });

      const pdfBuf = await fs.readFile(outputPdf);
      return new Uint8Array(pdfBuf);
    } finally {
      // Best-effort cleanup; don't throw if rm fails.
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Helper untuk konsumen yang mau resolve alamat WPA dgn fallback ke Vistamaju HQ. */
  static resolveWpaAddress(wpaAddress?: string | null): string {
    return wpaAddress?.trim() || VISTAMAJU_HQ_ADDRESS;
  }

  /** Eja angka ID (1-365). Out of range → empty string. */
  private static spellOut(n: number): string {
    const ones = [
      "nol",
      "satu",
      "dua",
      "tiga",
      "empat",
      "lima",
      "enam",
      "tujuh",
      "delapan",
      "sembilan",
    ];
    if (n < 0 || n > 365 || !Number.isInteger(n)) return "";
    if (n < 12) return ones[n];
    if (n === 10) return "sepuluh";
    if (n === 11) return "sebelas";
    if (n < 20) return `${ones[n - 10]} belas`;
    if (n < 100) {
      const tens = Math.floor(n / 10);
      const rem = n % 10;
      return rem === 0 ? `${ones[tens]} puluh` : `${ones[tens]} puluh ${ones[rem]}`;
    }
    if (n < 200) {
      const rem = n - 100;
      return rem === 0 ? "seratus" : `seratus ${this.spellOut(rem)}`;
    }
    if (n < 1000) {
      const hundreds = Math.floor(n / 100);
      const rem = n % 100;
      return rem === 0
        ? `${ones[hundreds]} ratus`
        : `${ones[hundreds]} ratus ${this.spellOut(rem)}`;
    }
    return String(n); // fallback
  }
}
