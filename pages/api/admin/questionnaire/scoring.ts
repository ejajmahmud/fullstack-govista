import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SystemConfigService } from "@/lib/services/SystemConfigService";

const KEY = "risk_score.thresholds";
const DEFAULT = { moderate: 30, aggressive: 60 };

const Body = z.object({
  moderate: z.coerce.number().int().min(1),
  aggressive: z.coerce.number().int().min(2),
}).refine((v) => v.aggressive > v.moderate, {
  message: "aggressive must be greater than moderate",
  path: ["aggressive"],
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse,
  session: import("next-auth").Session
) {
  await Db.connect();

  if (req.method === "GET") {
    const value = (await SystemConfigService.get<typeof DEFAULT>(KEY)) ?? DEFAULT;
    return ApiResponse.ok(res, value);
  }

  // POST
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await SystemConfigService.set(
    KEY,
    parsed.data,
    session.user.id,
    "Risk score thresholds: <moderate → conservative; ≥moderate & <aggressive → moderate; ≥aggressive → aggressive"
  );
  ApiResponse.ok(res, parsed.data);
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("system.manage", handler));
