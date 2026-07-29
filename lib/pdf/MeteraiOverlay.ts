import fs from "fs/promises";
import path from "path";
import { PDFDocument } from "pdf-lib";

const METERAI_IMAGE_PATH = path.join(process.cwd(), "lib/pdf/assets/meterai-10000.jpg");

export type SignerCaption = {
  name: string;
  signedAt: string; // ISO — kept untuk forward compat (real Privy bisa pakai untuk QR)
};

type MateraiAnchor = {
  pageIndex: number;
  /** Baseline-x dari text "(materai)" */
  x: number;
  /** Baseline-y dari text "(materai)" */
  y: number;
  textWidth: number;
};

/**
 * Cari posisi text "(materai)" di seluruh halaman PDF via pdfjs-dist.
 * Return list anchor (page index + koordinat baseline). Kosong kalau ga ketemu.
 */
async function findMateraiAnchors(pdfBytes: Uint8Array): Promise<MateraiAnchor[]> {
  // Lazy import — pdfjs-dist berat (~2MB), hanya di-load saat dibutuhkan
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument(pdfBytes);
  const doc = await loadingTask.promise;
  const anchors: MateraiAnchor[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    for (const raw of content.items) {
      const item = raw as { str?: string; transform?: number[]; width?: number };
      if (typeof item.str !== "string" || !item.transform) continue;
      // Match "(materai)" (case-insensitive, allow extra whitespace)
      if (/\(\s*materai\s*\)/i.test(item.str)) {
        const x = item.transform[4];
        const y = item.transform[5];
        anchors.push({
          pageIndex: i - 1,
          x,
          y,
          textWidth: item.width ?? 0,
        });
      }
    }
  }
  await doc.cleanup();
  return anchors;
}

/**
 * Overlay materai resmi di setiap posisi text "(materai)" di PDF.
 * Anchor dynamic — cari text di PDF via pdfjs-dist, overlay image di koordinat
 * yang tepat. Berfungsi untuk berapa pun halaman, posisi materai mengikuti
 * layout docx.
 *
 * Tidak ada caption — nama signer sudah ada di docx.
 * Tidak ada watermark "simulator" — produksi-ready visual.
 */
export class MeteraiOverlay {
  /**
   * Apply materai. Args wpa/klien unused (caption ada di docx), kept untuk
   * forward compat.
   */
  static async apply(
    originalBytes: Uint8Array,
    _wpa: SignerCaption,
    _klien: SignerCaption
  ): Promise<Uint8Array> {
    const anchors = await findMateraiAnchors(originalBytes);
    if (anchors.length === 0) {
      // Fallback: no anchor found — kembalikan PDF as-is, log warning
      console.warn("[MeteraiOverlay] no '(materai)' text found in PDF — overlay skipped");
      return originalBytes;
    }

    const pdf = await PDFDocument.load(originalBytes);
    const materaiBytes = await fs.readFile(METERAI_IMAGE_PATH);
    const materaiImg = await pdf.embedJpg(materaiBytes);

    // Materai stamp dimensions — proportional dgn Meterai_Tempel_10000.jpg
    const stampW = 85;
    const stampH = (stampW * materaiImg.height) / materaiImg.width;

    for (const anchor of anchors) {
      const page = pdf.getPage(anchor.pageIndex);
      // Center materai horizontally di atas text "(materai)"
      const cx = anchor.x + anchor.textWidth / 2;
      const x = cx - stampW / 2;
      // Letakkan materai sehingga bottom-edge ~5pt di atas baseline text
      // -> materai cover area "(materai)" + sedikit ekstra ke atas (visual padding)
      const y = anchor.y - 5;
      page.drawImage(materaiImg, { x, y, width: stampW, height: stampH });
    }

    return pdf.save();
  }
}
