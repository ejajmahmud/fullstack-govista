import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { SimPrivyDoc, SIM_PRIVY_DOC_STATUSES } from "@/lib/db/models";
import { env } from "@/lib/env";

const Query = z.object({
  status: z.enum([...SIM_PRIVY_DOC_STATUSES, "all"] as [string, ...string[]]).default("all"),
});

export default withMethod(
  "GET",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    if (env.PRIVY_MODE !== "simulator") {
      return ApiResponse.notFound(res, "Simulator disabled");
    }

    const parsed = Query.safeParse({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
    });
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();
    const filter: Record<string, unknown> = {};
    if (parsed.data.status !== "all") filter.status = parsed.data.status;

    const docs = await SimPrivyDoc.find(filter).sort({ createdAt: -1 }).limit(100).lean();

    ApiResponse.ok(res, {
      items: docs.map((d) => ({
        docId: d.docId,
        templateName: d.templateName,
        status: d.status,
        createdAt: d.createdAt,
        expiresAt: d.expiresAt,
        signedAt: d.signedAt ?? null,
        signers: d.signers.map((s) => ({
          email: s.email,
          name: s.name,
          signedAt: s.signedAt ?? null,
          // Expose signing token to admin so they can copy the URL for testing
          signingToken: s.signingToken,
        })),
      })),
    });
  })
);
