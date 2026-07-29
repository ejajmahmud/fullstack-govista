import type { NextApiRequest, NextApiResponse } from "next";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import {
  AgreementDocxRenderer,
  type PerjanjianInput,
} from "@/lib/pdf/AgreementDocxRenderer";

/**
 * Render preview PDF dari template perjanjian dgn dummy data.
 * Tidak menulis ke DB (sequence "PRV"). Streaming inline PDF.
 */
export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (_req: NextApiRequest, res: NextApiResponse) => {
    const sample: PerjanjianInput = {
      purchase: {
        purchaseNo: "PUR-PREVIEW-000",
        createdAt: new Date(),
        paidAt: null,
      },
      package: {
        name: "Contoh Paket Signal VIP",
        nomenclature: "DEMO-001",
        durationDays: 30,
      },
      wpa: {
        name: "Contoh Wakil Penasihat",
        licenseNumber: "WPA-DEMO",
        address: null, // fallback ke Vistamaju HQ
      },
      klien: {
        fullName: "Contoh Klien",
        occupation: "Karyawan Swasta",
        ktpAddress: "Jl. Sudirman No. 1, Jakarta Pusat, DKI Jakarta, 10110",
      },
    };

    try {
      const docxBuf = await AgreementDocxRenderer.fill(sample, "PRV");
      const pdfBytes = await AgreementDocxRenderer.convertToPdf(docxBuf);

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Length", pdfBytes.byteLength.toString());
      res.setHeader(
        "Content-Disposition",
        `inline; filename="perjanjian-template-preview.pdf"`
      );
      res.setHeader("Cache-Control", "private, max-age=0, no-store");
      res.send(Buffer.from(pdfBytes));
    } catch (err) {
      const msg = (err as Error).message;
      return ApiResponse.error(res, "RENDER_FAILED", msg, 500);
    }
  })
);
