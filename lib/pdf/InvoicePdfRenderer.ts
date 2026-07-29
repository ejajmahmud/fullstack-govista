import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type InvoicePdfInput = {
  invoiceNo: string;
  issuedAt: string;
  periodStart: string;
  periodEnd: string;
  billTo: {
    name: string;
    email: string;
    address?: string;
    npwp?: string;
    accountNumber?: string;
  };
  lineItems: Array<{ description: string; amount: number }>;
  subtotal: number;
  taxes: { ppnPct: number; ppnAmount: number; pphPct: number; pphAmount: number };
  total: number;
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;
const CONTENT_W = PAGE_W - MARGIN * 2;

function formatIDR(n: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(n);
}

function formatDateID(iso: string): string {
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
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

export class InvoicePdfRenderer {
  static async render(input: InvoicePdfInput): Promise<Uint8Array> {
    const pdf = await PDFDocument.create();
    pdf.setTitle(`Invoice ${input.invoiceNo}`);
    pdf.setAuthor("govista");
    pdf.setCreator("govista");

    const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const page = pdf.addPage([PAGE_W, PAGE_H]);
    let y = PAGE_H - MARGIN;

    // Header — wordmark + invoice title
    page.drawText("govista", {
      x: MARGIN,
      y,
      size: 16,
      font: fontBold,
      color: rgb(0.0, 0.4, 0.6),
    });
    page.drawText("PT Vistamaju Penasihat Berjangka", {
      x: MARGIN,
      y: y - 14,
      size: 9,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.45),
    });

    page.drawText("INVOICE", {
      x: PAGE_W - MARGIN - fontBold.widthOfTextAtSize("INVOICE", 22),
      y,
      size: 22,
      font: fontBold,
    });
    page.drawText(`No. ${input.invoiceNo}`, {
      x: PAGE_W - MARGIN - fontRegular.widthOfTextAtSize(`No. ${input.invoiceNo}`, 10),
      y: y - 14,
      size: 10,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.45),
    });
    y -= 38;

    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 1,
      color: rgb(0.0, 0.4, 0.6),
    });
    y -= 24;

    // Bill-to + meta block
    const colWidth = CONTENT_W / 2 - 8;

    // Left: Bill to
    let yL = y;
    page.drawText("DITAGIHKAN KEPADA", {
      x: MARGIN,
      y: yL,
      size: 8,
      font: fontBold,
      color: rgb(0.45, 0.45, 0.45),
    });
    yL -= 14;
    page.drawText(input.billTo.name, { x: MARGIN, y: yL, size: 11, font: fontBold });
    yL -= 13;
    page.drawText(input.billTo.email, { x: MARGIN, y: yL, size: 9, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
    yL -= 12;
    if (input.billTo.address) {
      const wrapped = wrapText(input.billTo.address, fontRegular, 9, colWidth);
      for (const line of wrapped) {
        page.drawText(line, { x: MARGIN, y: yL, size: 9, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
        yL -= 11;
      }
    }
    if (input.billTo.npwp) {
      page.drawText(`NPWP: ${input.billTo.npwp}`, { x: MARGIN, y: yL, size: 9, font: fontRegular });
      yL -= 12;
    }
    if (input.billTo.accountNumber) {
      page.drawText(`Akun trading: ${input.billTo.accountNumber}`, {
        x: MARGIN,
        y: yL,
        size: 9,
        font: fontRegular,
      });
      yL -= 12;
    }

    // Right: meta
    let yR = y;
    const metaX = MARGIN + colWidth + 16;
    page.drawText("PERIODE & TANGGAL", {
      x: metaX,
      y: yR,
      size: 8,
      font: fontBold,
      color: rgb(0.45, 0.45, 0.45),
    });
    yR -= 14;
    const metaRows: Array<[string, string]> = [
      ["Diterbitkan", formatDateID(input.issuedAt)],
      ["Periode mulai", formatDateID(input.periodStart)],
      ["Periode akhir", formatDateID(input.periodEnd)],
    ];
    for (const [k, v] of metaRows) {
      page.drawText(k, { x: metaX, y: yR, size: 9, font: fontRegular, color: rgb(0.5, 0.5, 0.5) });
      const w = fontBold.widthOfTextAtSize(v, 9);
      page.drawText(v, { x: PAGE_W - MARGIN - w, y: yR, size: 9, font: fontBold });
      yR -= 13;
    }

    y = Math.min(yL, yR) - 18;

    // Line items table
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 0.5,
      color: rgb(0.85, 0.85, 0.85),
    });
    y -= 14;

    page.drawText("Deskripsi", { x: MARGIN, y, size: 9, font: fontBold, color: rgb(0.45, 0.45, 0.45) });
    page.drawText("Jumlah", {
      x: PAGE_W - MARGIN - fontBold.widthOfTextAtSize("Jumlah", 9),
      y,
      size: 9,
      font: fontBold,
      color: rgb(0.45, 0.45, 0.45),
    });
    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 0.5,
      color: rgb(0.85, 0.85, 0.85),
    });
    y -= 14;

    for (const li of input.lineItems) {
      const wrapped = wrapText(li.description, fontRegular, 10, CONTENT_W - 110);
      const amountStr = formatIDR(li.amount);
      const amountX = PAGE_W - MARGIN - fontRegular.widthOfTextAtSize(amountStr, 10);

      page.drawText(amountStr, { x: amountX, y, size: 10, font: fontRegular });
      for (let i = 0; i < wrapped.length; i++) {
        page.drawText(wrapped[i], { x: MARGIN, y, size: 10, font: fontRegular });
        if (i < wrapped.length - 1) y -= 12;
      }
      y -= 18;
    }

    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 0.5,
      color: rgb(0.85, 0.85, 0.85),
    });
    y -= 14;

    // Totals
    const totalsX = PAGE_W - MARGIN - 220;
    drawTotal(page, fontRegular, fontBold, totalsX, y, "Subtotal", formatIDR(input.subtotal), false);
    y -= 16;
    drawTotal(
      page,
      fontRegular,
      fontBold,
      totalsX,
      y,
      `PPN ${input.taxes.ppnPct}%`,
      `+ ${formatIDR(input.taxes.ppnAmount)}`,
      false
    );
    y -= 16;
    drawTotal(
      page,
      fontRegular,
      fontBold,
      totalsX,
      y,
      `PPh ${input.taxes.pphPct}% (final)`,
      `- ${formatIDR(input.taxes.pphAmount)}`,
      false
    );
    y -= 6;
    page.drawLine({
      start: { x: totalsX, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 0.5,
      color: rgb(0.7, 0.7, 0.7),
    });
    y -= 14;
    drawTotal(page, fontRegular, fontBold, totalsX, y, "TOTAL TAGIHAN", formatIDR(input.total), true);
    y -= 24;

    // Footer notes
    y -= 12;
    page.drawText("Catatan:", { x: MARGIN, y, size: 9, font: fontBold, color: rgb(0.45, 0.45, 0.45) });
    y -= 12;
    const notes = [
      "• Pembayaran dilakukan via Virtual Account (VA) Flip yang dikirim terpisah.",
      "• Invoice ini diterbitkan otomatis berdasarkan laporan trading periode di atas.",
      "• PPh telah dipotong (final) sesuai ketentuan pajak yang berlaku.",
    ];
    for (const n of notes) {
      page.drawText(n, { x: MARGIN, y, size: 8, font: fontRegular, color: rgb(0.4, 0.4, 0.4) });
      y -= 10;
    }

    // Footer at bottom
    page.drawText(
      "PT Vistamaju Penasihat Berjangka · govista.co.id",
      { x: MARGIN, y: 28, size: 7, font: fontRegular, color: rgb(0.55, 0.55, 0.55) }
    );

    return pdf.save();
  }
}

function drawTotal(
  page: PDFPage,
  fontRegular: PDFFont,
  fontBold: PDFFont,
  x: number,
  y: number,
  label: string,
  value: string,
  emphasized: boolean
) {
  const labelFont = emphasized ? fontBold : fontRegular;
  const valueFont = emphasized ? fontBold : fontRegular;
  const size = emphasized ? 11 : 9;

  page.drawText(label, {
    x,
    y,
    size,
    font: labelFont,
    color: emphasized ? rgb(0.05, 0.05, 0.05) : rgb(0.4, 0.4, 0.4),
  });
  const w = valueFont.widthOfTextAtSize(value, size);
  page.drawText(value, {
    x: PAGE_W - MARGIN - 56 - w + 56,
    y,
    size,
    font: valueFont,
  });
}
