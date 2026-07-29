import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { Types } from "mongoose";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SupportTicketService } from "@/lib/services/SupportTicketService";

const Body = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
});

export default withMethod(
  "POST",
  AuthGuards.withAuth(async (req: NextApiRequest, res: NextApiResponse, session) => {
    const id = req.query.id;
    if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
      return ApiResponse.notFound(res);
    }
    if (session.user.role !== "user") {
      return ApiResponse.forbidden(res, "Hanya klien yang dapat memberi penilaian");
    }
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();
    try {
      await SupportTicketService.submitCsat(id, session.user.id, parsed.data.rating, parsed.data.comment);
      return ApiResponse.ok(res, { done: true });
    } catch (err) {
      const code = (err as Error).message;
      if (code === "TICKET_NOT_FOUND") return ApiResponse.notFound(res);
      if (code === "FORBIDDEN") return ApiResponse.forbidden(res, "Bukan tiket Anda");
      if (code === "NOT_RESOLVED") return ApiResponse.error(res, code, "Tiket belum selesai", 409);
      throw err;
    }
  })
);
