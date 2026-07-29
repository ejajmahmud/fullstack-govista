import path from "path";
import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { LocalStorage } from "@/lib/storage/local";
import { KycDocument, Purchase, SupportTicket } from "@/lib/db/models";

const MIME_FALLBACK: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
};

function mimeFor(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_FALLBACK[ext] ?? "application/octet-stream";
}

export default withMethod(
  "GET",
  AuthGuards.withAuth(async (req: NextApiRequest, res: NextApiResponse, session) => {
    const segments = req.query.path;
    if (!segments || !Array.isArray(segments) || segments.length === 0) {
      return ApiResponse.notFound(res);
    }

    // Reject any traversal attempts at the segment level
    for (const seg of segments) {
      if (seg === ".." || seg === "." || seg.includes("/") || seg.includes("\\")) {
        return ApiResponse.notFound(res);
      }
    }

    const fileKey = segments.join("/");

    await Db.connect();

    // Bucket-based authorization. Default deny for unknown buckets.
    if (segments[0] === "kyc") {
      // Only owner or back-office staff may read KYC files.
      const isStaff =
        session.user.role === "super_admin" || session.user.role === "customer_service";
      if (!isStaff) {
        const ownerId = segments[1];
        if (ownerId !== session.user.id) {
          return ApiResponse.forbidden(res);
        }
        const doc = await KycDocument.findOne({ fileKey, userId: session.user.id }).lean();
        if (!doc) return ApiResponse.notFound(res);
      }
    } else if (segments[0] === "products" || segments[0] === "brokers") {
      // Product/broker images: any authenticated user may read.
    } else if (segments[0] === "invoices") {
      if (session.user.role !== "super_admin") {
        const { Invoice } = await import("@/lib/db/models");
        const inv = await Invoice.findOne({ pdfFileKey: fileKey, userId: session.user.id }).lean();
        if (!inv) return ApiResponse.notFound(res);
      }
    } else if (segments[0] === "purchase_proof") {
      // segments: ["purchase_proof", "<purchaseId>", "<file>"]
      if (session.user.role !== "super_admin" && session.user.role !== "customer_service") {
        const purchaseId = segments[1];
        const doc = await Purchase.findOne({
          _id: purchaseId,
          userId: session.user.id,
          "manualTransfer.proofKey": fileKey,
        })
          .select("_id")
          .lean();
        if (!doc) return ApiResponse.notFound(res);
      }
    } else if (segments[0] === "support") {
      const ticketId = segments[1];
      const isStaff =
        session.user.role === "super_admin" || session.user.role === "customer_service";
      if (!isStaff) {
        const ticket = await SupportTicket.findOne({
          _id: ticketId,
          userId: session.user.id,
        })
          .select("_id")
          .lean();
        if (!ticket) return ApiResponse.notFound(res);
      }
    } else if (segments[0] === "commission_proof") {
      // segments: ["commission_proof", "<commissionId>", "<file>"]
      if (session.user.role !== "super_admin") {
        const { Commission } = await import("@/lib/db/models");
        const comm = await Commission.findOne({
          _id: segments[1],
          beneficiaryUserId: session.user.id,
          paymentProofKey: fileKey,
        })
          .select("_id")
          .lean();
        if (!comm) return ApiResponse.notFound(res);
      }
    } else {
      return ApiResponse.forbidden(res);
    }

    try {
      const stat = await LocalStorage.stat(fileKey);
      res.setHeader("Content-Length", stat.size.toString());
    } catch {
      return ApiResponse.notFound(res);
    }

    res.setHeader("Content-Type", mimeFor(fileKey));
    res.setHeader("Cache-Control", "private, max-age=0, no-store");

    const stream = LocalStorage.stream(fileKey);
    await new Promise<void>((resolve, reject) => {
      stream.on("error", reject);
      stream.on("end", () => resolve());
      stream.pipe(res);
    });
  })
);
