import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont, type PDFPage } from "pdf-lib";

export type AgreementPdfInput = {
  version: string;
  title: string;
  body: string;
  /** Variables substituted into the body via {{ name }} tokens. */
  variables: Record<string, string>;
  signers: Array<{ name: string; email: string; role?: string }>;
  /** ISO date string when document was issued. */
  issuedAt: string;
};

export type SignedSigner = {
  name: string;
  email: string;
  role?: string;
  signedAt: string;
};

const PAGE_W = 595.28; // A4 width in points
const PAGE_H = 841.89;
const MARGIN = 56;
const CONTENT_W = PAGE_W - MARGIN * 2;
const LINE_HEIGHT = 14;
const PARAGRAPH_GAP = 8;

function substitute(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k: string) => vars[k] ?? `{{${k}}}`);
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? line + " " + word : word;
    if (font.widthOfTextAtSize(candidate, size) > maxWidth) {
      if (line) lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function formatDateID(iso: string): string {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export class AgreementPdfRenderer {
  /**
   * Render the agreement document (unsigned).
   */
  static async render(input: AgreementPdfInput): Promise<Uint8Array> {
    const pdf = await PDFDocument.create();
    pdf.setTitle(`${input.title} ${input.version}`);
    pdf.setAuthor("govista");
    pdf.setCreator("govista platform");
    pdf.setProducer("govista PDF renderer");
    pdf.setCreationDate(new Date(input.issuedAt));

    const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

    let page = pdf.addPage([PAGE_W, PAGE_H]);
    let y = PAGE_H - MARGIN;

    // Header
    page.drawText("govista", {
      x: MARGIN,
      y,
      size: 14,
      font: fontBold,
      color: rgb(0.0, 0.4, 0.6),
    });
    page.drawText(`Versi ${input.version}`, {
      x: PAGE_W - MARGIN - fontRegular.widthOfTextAtSize(`Versi ${input.version}`, 10),
      y,
      size: 10,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.45),
    });
    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 0.5,
      color: rgb(0.85, 0.85, 0.85),
    });
    y -= 28;

    // Title
    const titleSize = 18;
    page.drawText(input.title, {
      x: MARGIN,
      y,
      size: titleSize,
      font: fontBold,
      color: rgb(0.05, 0.05, 0.05),
    });
    y -= 26;

    // Issued date
    page.drawText(`Diterbitkan: ${formatDateID(input.issuedAt)}`, {
      x: MARGIN,
      y,
      size: 9,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.45),
    });
    y -= 28;

    // Body
    const body = substitute(input.body, input.variables);
    const blocks = body.split(/\n{2,}/);
    const bodySize = 10;

    for (const block of blocks) {
      // Treat single-line "## Heading" or "# Heading" markers
      const headingMatch = block.match(/^(#{1,3})\s+(.*)/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const text = headingMatch[2];
        const size = level === 1 ? 14 : level === 2 ? 12 : 11;
        if (y < MARGIN + size + 20) {
          page = pdf.addPage([PAGE_W, PAGE_H]);
          y = PAGE_H - MARGIN;
        }
        y -= 4;
        page.drawText(text, { x: MARGIN, y, size, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
        y -= size + 6;
        continue;
      }

      const paragraphLines: string[] = [];
      // Each soft line in the source paragraph is wrapped independently
      for (const softLine of block.split("\n")) {
        if (softLine.trim() === "") continue;
        paragraphLines.push(...wrapText(softLine, fontRegular, bodySize, CONTENT_W));
      }

      for (const line of paragraphLines) {
        if (y < MARGIN + LINE_HEIGHT) {
          page = pdf.addPage([PAGE_W, PAGE_H]);
          y = PAGE_H - MARGIN;
        }
        page.drawText(line, { x: MARGIN, y, size: bodySize, font: fontRegular });
        y -= LINE_HEIGHT;
      }
      y -= PARAGRAPH_GAP;
    }

    // Signature block
    const blockHeight = 200 + (input.signers.length - 1) * 80;
    if (y < MARGIN + blockHeight) {
      page = pdf.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - MARGIN;
    }
    y -= 16;
    this.drawSignatureBlock(page, fontRegular, fontBold, y, input.signers);

    // Footer on every page
    const totalPages = pdf.getPageCount();
    for (let i = 0; i < totalPages; i++) {
      const p = pdf.getPage(i);
      const footer = `${input.title} · ${input.version} · Halaman ${i + 1}/${totalPages}`;
      p.drawText(footer, {
        x: MARGIN,
        y: 28,
        size: 8,
        font: fontRegular,
        color: rgb(0.55, 0.55, 0.55),
      });
    }

    return pdf.save();
  }

  /**
   * Apply simulated e-meterai stamps + signed-by overlay to an existing PDF.
   * Returns the new bytes; caller saves to disk.
   */
  static async applyEMeterai(
    originalBytes: Uint8Array,
    signers: SignedSigner[]
  ): Promise<Uint8Array> {
    const pdf = await PDFDocument.load(originalBytes);
    const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const last = pdf.getPage(pdf.getPageCount() - 1);
    const { width: pw, height: ph } = last.getSize();

    // Place a stamp + signed-by per signer along the bottom of the last page.
    const stampW = 130;
    const stampH = 50;
    const startX = MARGIN;
    const yBase = 90;
    const spacingY = 70;

    for (let i = 0; i < signers.length; i++) {
      const s = signers[i];
      const y = yBase + i * spacingY;

      // E-meterai stamp (simulated): rounded rect with red border + text
      last.drawRectangle({
        x: startX,
        y,
        width: stampW,
        height: stampH,
        borderColor: rgb(0.7, 0.0, 0.0),
        borderWidth: 1.5,
        color: rgb(1, 0.95, 0.95),
        opacity: 0.5,
      });
      last.drawText("E-METERAI", {
        x: startX + 8,
        y: y + stampH - 14,
        size: 9,
        font: fontBold,
        color: rgb(0.7, 0.0, 0.0),
      });
      last.drawText("Rp 10.000", {
        x: startX + 8,
        y: y + stampH - 26,
        size: 8,
        font: fontRegular,
        color: rgb(0.4, 0.0, 0.0),
      });
      last.drawText("SIMULATOR", {
        x: startX + 8,
        y: y + 12,
        size: 6,
        font: fontBold,
        color: rgb(0.6, 0.0, 0.0),
      });
      last.drawText("BUKAN ASLI", {
        x: startX + 8,
        y: y + 4,
        size: 6,
        font: fontRegular,
        color: rgb(0.6, 0.0, 0.0),
      });

      // Signed-by label
      const labelX = startX + stampW + 16;
      last.drawText(`Ditandatangani oleh:`, {
        x: labelX,
        y: y + stampH - 12,
        size: 8,
        font: fontRegular,
        color: rgb(0.4, 0.4, 0.4),
      });
      last.drawText(s.name, {
        x: labelX,
        y: y + stampH - 26,
        size: 10,
        font: fontBold,
      });
      last.drawText(s.role || s.email, {
        x: labelX,
        y: y + stampH - 38,
        size: 8,
        font: fontRegular,
        color: rgb(0.45, 0.45, 0.45),
      });
      last.drawText(formatDateID(s.signedAt), {
        x: labelX,
        y: y + 4,
        size: 8,
        font: fontRegular,
        color: rgb(0.45, 0.45, 0.45),
      });
    }

    // Big "DITANDATANGANI DIGITAL" watermark
    last.drawText("DITANDATANGANI DIGITAL — SIMULATOR", {
      x: pw - 250,
      y: ph - 80,
      size: 8,
      font: fontBold,
      color: rgb(0.7, 0.0, 0.0),
      rotate: degrees(-10),
    });

    return pdf.save();
  }

  private static drawSignatureBlock(
    page: PDFPage,
    fontRegular: PDFFont,
    fontBold: PDFFont,
    yStart: number,
    signers: AgreementPdfInput["signers"]
  ) {
    let y = yStart;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 0.5,
      color: rgb(0.85, 0.85, 0.85),
    });
    y -= 22;
    page.drawText("Tanda Tangan & E-Meterai", { x: MARGIN, y, size: 11, font: fontBold });
    y -= 18;

    for (const signer of signers) {
      page.drawText(signer.role ?? "Penandatangan", {
        x: MARGIN,
        y,
        size: 9,
        font: fontRegular,
        color: rgb(0.45, 0.45, 0.45),
      });
      y -= 12;
      page.drawText(signer.name, { x: MARGIN, y, size: 11, font: fontBold });
      y -= 12;
      page.drawText(signer.email, {
        x: MARGIN,
        y,
        size: 9,
        font: fontRegular,
        color: rgb(0.45, 0.45, 0.45),
      });
      y -= 14;
      // Box where stamp + signature will be overlaid post-signing
      page.drawRectangle({
        x: MARGIN,
        y: y - 50,
        width: 280,
        height: 50,
        borderColor: rgb(0.85, 0.85, 0.85),
        borderWidth: 0.5,
      });
      page.drawText("[ Tanda tangan & e-meterai ]", {
        x: MARGIN + 8,
        y: y - 30,
        size: 8,
        font: fontRegular,
        color: rgb(0.7, 0.7, 0.7),
      });
      y -= 70;
    }
  }
}
