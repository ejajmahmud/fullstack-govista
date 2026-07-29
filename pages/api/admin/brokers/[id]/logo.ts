import type { NextApiRequest } from "next";
import { promises as fs } from "fs";
import formidable, { type File as FormidableFile } from "formidable";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { BrokerService } from "@/lib/services/BrokerService";

export const config = { api: { bodyParser: false, sizeLimit: false } };

async function parseMultipart(req: NextApiRequest): Promise<FormidableFile> {
  const form = formidable({
    multiples: false,
    maxFileSize: 2 * 1024 * 1024,
    keepExtensions: true,
  });
  const [, files] = await form.parse(req);
  const logo = Array.isArray(files.logo)
    ? files.logo[0]
    : (files.logo as FormidableFile | undefined);
  if (!logo) throw new Error("LOGO_FIELD_MISSING");
  return logo;
}

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

    let file: FormidableFile;
    try {
      file = await parseMultipart(req);
    } catch (err) {
      return ApiResponse.error(res, "LOGO_PARSE_FAILED", (err as Error).message, 400);
    }

    await Db.connect();
    try {
      const buffer = await fs.readFile(file.filepath);
      const result = await BrokerService.uploadLogo(
        id,
        buffer,
        file.originalFilename || "logo",
        file.mimetype || "application/octet-stream",
        file.size
      );
      return ApiResponse.ok(res, result);
    } catch (err) {
      const code = (err as Error).message;
      if (code === "NOT_FOUND") return ApiResponse.notFound(res);
      return ApiResponse.error(res, code, code, 400);
    }
  })
);
