import fs from "fs/promises";
import path from "path";
import type { NextApiRequest, NextApiResponse } from "next";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";

const TEMPLATE_PATH = path.join(
  process.cwd(),
  "lib/pdf/templates/perjanjian-jasa-vpb.docx"
);

/** Stream docx template asli (sudah di-inject placeholder) untuk admin download. */
export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (_req: NextApiRequest, res: NextApiResponse) => {
    try {
      const buf = await fs.readFile(TEMPLATE_PATH);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      );
      res.setHeader("Content-Length", buf.byteLength.toString());
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="perjanjian-jasa-vpb.docx"`
      );
      res.setHeader("Cache-Control", "private, max-age=0, no-store");
      res.send(buf);
    } catch (err) {
      return ApiResponse.notFound(res, (err as Error).message);
    }
  })
);
