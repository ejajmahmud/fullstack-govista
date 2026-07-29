import type { NextApiRequest } from "next";
import { promises as fs } from "fs";
import { z } from "zod";
import formidable, { type File as FormidableFile } from "formidable";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { TradingReportService } from "@/lib/services/TradingReportService";
import { TradingReport } from "@/lib/db/models";

export const config = {
  api: { bodyParser: false, sizeLimit: false },
};

const FieldsSchema = z.object({
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

async function parseMultipart(
  req: NextApiRequest
): Promise<{ file: FormidableFile; fields: Record<string, string> }> {
  const form = formidable({
    multiples: false,
    maxFileSize: 10 * 1024 * 1024,
    keepExtensions: true,
  });
  const [fields, files] = await form.parse(req);
  const file = Array.isArray(files.file) ? files.file[0] : (files.file as FormidableFile | undefined);
  if (!file) throw new Error("FILE_FIELD_MISSING");
  const flat: Record<string, string> = {};
  for (const k of Object.keys(fields)) {
    const v = fields[k];
    flat[k] = Array.isArray(v) ? v[0] : (v ?? "");
  }
  return { file, fields: flat };
}

export default withMethod(
  ["GET", "POST"],
  AuthGuards.withPermission("system.manage", async (req, res, session) => {
    await Db.connect();

    if (req.method === "GET") {
      const items = await TradingReport.find({})
        .select("originalFilename periodStart periodEnd rowCount status createdAt")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      return ApiResponse.ok(res, {
        items: items.map((r) => ({
          id: String(r._id),
          originalFilename: r.originalFilename,
          periodStart: r.periodStart,
          periodEnd: r.periodEnd,
          rowCount: r.rowCount,
          status: r.status,
          createdAt: r.createdAt,
        })),
      });
    }

    let parsed: { file: FormidableFile; fields: Record<string, string> };
    try {
      parsed = await parseMultipart(req);
    } catch (err) {
      return ApiResponse.error(res, "PARSE_FAILED", (err as Error).message, 400);
    }

    const fieldsParse = FieldsSchema.safeParse(parsed.fields);
    if (!fieldsParse.success) return ApiResponse.validationError(res, fieldsParse.error.flatten());

    try {
      const buffer = await fs.readFile(parsed.file.filepath);
      const result = await TradingReportService.upload(
        buffer,
        parsed.file.originalFilename || "report.xlsx",
        new Date(fieldsParse.data.periodStart + "T00:00:00.000Z"),
        new Date(fieldsParse.data.periodEnd + "T23:59:59.999Z"),
        session.user.id
      );
      return ApiResponse.ok(res, result, 201);
    } catch (err) {
      const code = (err as Error).message;
      return ApiResponse.error(res, code, code, 400);
    }
  })
);
