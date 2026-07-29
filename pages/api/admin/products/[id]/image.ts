import type { NextApiRequest } from "next";
import { promises as fs } from "fs";
import formidable, { type File as FormidableFile } from "formidable";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { ProductService } from "@/lib/services/ProductService";

export const config = {
  api: { bodyParser: false, sizeLimit: false },
};

async function parseMultipart(req: NextApiRequest): Promise<FormidableFile> {
  const form = formidable({
    multiples: false,
    maxFileSize: 5 * 1024 * 1024,
    keepExtensions: true,
  });
  const [, files] = await form.parse(req);
  const image = Array.isArray(files.image) ? files.image[0] : (files.image as FormidableFile | undefined);
  if (!image) throw new Error("IMAGE_FIELD_MISSING");
  return image;
}

export default withMethod(
  "POST",
  AuthGuards.withPermission("packages.manage", async (req, res) => {
    const id = req.query.id;
    if (typeof id !== "string") return ApiResponse.error(res, "INVALID_PARAM", "id required", 400);

    let file: FormidableFile;
    try {
      file = await parseMultipart(req);
    } catch (err) {
      return ApiResponse.error(res, "IMAGE_PARSE_FAILED", (err as Error).message, 400);
    }

    await Db.connect();

    try {
      const buffer = await fs.readFile(file.filepath);
      const result = await ProductService.uploadImage(
        id,
        buffer,
        file.originalFilename || "image",
        file.mimetype || "application/octet-stream",
        file.size
      );
      return ApiResponse.ok(res, result);
    } catch (err) {
      const code = (err as Error).message;
      if (code === "NOT_FOUND") return ApiResponse.notFound(res);
      if (code === "IMAGE_TOO_LARGE" || code === "IMAGE_EMPTY" || code.startsWith("IMAGE_TYPE_INVALID")) {
        return ApiResponse.error(res, code, code, 400);
      }
      throw err;
    }
  })
);
