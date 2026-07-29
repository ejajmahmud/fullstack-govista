import fs from "fs/promises";
import path from "path";
import type { NextApiRequest, NextApiResponse } from "next";
import formidable from "formidable";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";

const TEMPLATE_PATH = path.join(
  process.cwd(),
  "lib/pdf/templates/perjanjian-jasa-vpb.docx"
);
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = [
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export const config = {
  api: { bodyParser: false },
};

/**
 * Upload docx baru -> replace template. Admin diharapkan keep [placeholder]
 * intact saat edit di Word/LibreOffice. Tidak ada re-injection otomatis.
 *
 * Backup template lama disimpan dgn timestamp suffix di /tmp (best-effort).
 */
export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req: NextApiRequest, res: NextApiResponse) => {
    const form = formidable({
      multiples: false,
      maxFileSize: MAX_BYTES,
      maxTotalFileSize: MAX_BYTES,
      keepExtensions: true,
    });

    let file: formidable.File | undefined;
    try {
      const [, files] = await form.parse(req);
      const f = files.template;
      file = Array.isArray(f) ? f[0] : f;
    } catch (err) {
      return ApiResponse.error(res, "PARSE_FAILED", (err as Error).message, 400);
    }
    if (!file) return ApiResponse.error(res, "NO_FILE", "Field 'template' required", 400);
    if (!ALLOWED_MIME.includes(file.mimetype ?? "")) {
      return ApiResponse.error(
        res,
        "INVALID_MIME",
        `File harus .docx (got: ${file.mimetype})`,
        400
      );
    }
    if (file.size > MAX_BYTES) {
      return ApiResponse.error(res, "TOO_LARGE", "Max 5 MB", 400);
    }

    try {
      // Backup current template (best-effort)
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const backupPath = `/tmp/perjanjian-jasa-vpb-${stamp}.docx.bak`;
      await fs.copyFile(TEMPLATE_PATH, backupPath).catch(() => undefined);

      // Replace template with uploaded file
      const buf = await fs.readFile(file.filepath);
      await fs.writeFile(TEMPLATE_PATH, buf);

      return ApiResponse.ok(res, {
        replaced: true,
        size: buf.byteLength,
        backupPath,
      });
    } catch (err) {
      return ApiResponse.error(res, "WRITE_FAILED", (err as Error).message, 500);
    }
  })
);
