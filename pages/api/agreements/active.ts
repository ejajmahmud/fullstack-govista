import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { Agreement } from "@/lib/db/models";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";

async function handler(_req: NextApiRequest, res: NextApiResponse) {
  await Db.connect();

  // Sejak 2026-05-23 /register pakai 2 dokumen terpisah: T&C + Kebijakan Privasi.
  // Return keduanya sekaligus; frontend pakai versi tos + privacy untuk
  // build composite agreementVersion saat submit register.
  const [tos, privacy] = await Promise.all([
    Agreement.findOne({ kind: "tos", isActive: true })
      .select("version title body createdAt kind")
      .lean(),
    Agreement.findOne({ kind: "privacy", isActive: true })
      .select("version title body createdAt kind")
      .lean(),
  ]);

  if (!tos || !privacy) {
    return ApiResponse.notFound(
      res,
      "Belum ada dokumen aktif untuk Syarat & Ketentuan dan/atau Kebijakan Privasi"
    );
  }

  ApiResponse.ok(res, { tos, privacy });
}

export default withMethod("GET", handler);
