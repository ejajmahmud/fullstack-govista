import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { LocalStorage } from "@/lib/storage/local";
import { SimPrivyDoc } from "@/lib/db/models";
import { env } from "@/lib/env";

/**
 * Public PDF stream for sim Privy docs. Anyone with the docId can view (mirrors
 * real Privy's hosted page behavior). Sim-only — 404 in real mode.
 */
export default withMethod("GET", async (req: NextApiRequest, res: NextApiResponse) => {
  if (env.PRIVY_MODE !== "simulator") {
    return ApiResponse.notFound(res, "Simulator disabled");
  }

  const { docId } = req.query;
  if (typeof docId !== "string") {
    return ApiResponse.error(res, "INVALID_PARAM", "docId required", 400);
  }

  await Db.connect();
  const doc = await SimPrivyDoc.findOne({ docId }).lean();
  if (!doc?.fileKey) return ApiResponse.notFound(res);

  if (!(await LocalStorage.exists(doc.fileKey))) {
    return ApiResponse.notFound(res, "PDF file missing");
  }

  const stat = await LocalStorage.stat(doc.fileKey);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Length", stat.size.toString());
  res.setHeader("Content-Disposition", `inline; filename="${docId}.pdf"`);
  res.setHeader("Cache-Control", "private, max-age=0, no-store");

  const stream = LocalStorage.stream(doc.fileKey);
  await new Promise<void>((resolve, reject) => {
    stream.on("error", reject);
    stream.on("end", () => resolve());
    stream.pipe(res);
  });
});
