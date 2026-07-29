import { z } from "zod";
import { Db } from "@/lib/db/client";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { Agreement, User } from "@/lib/db/models";
import { Privy } from "@/lib/privy";
import { env } from "@/lib/env";

const Body = z.object({
  userId: z.string().min(1),
  agreementId: z.string().min(1),
});

export default withMethod(
  "POST",
  AuthGuards.withPermission("system.manage", async (req, res) => {
    if (env.PRIVY_MODE !== "simulator") {
      return ApiResponse.notFound(res, "Simulator disabled");
    }

    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

    await Db.connect();

    const [user, agreement] = await Promise.all([
      User.findById(parsed.data.userId).lean(),
      Agreement.findById(parsed.data.agreementId).lean(),
    ]);
    if (!user) return ApiResponse.error(res, "USER_NOT_FOUND", "User not found", 404);
    if (!agreement)
      return ApiResponse.error(res, "AGREEMENT_NOT_FOUND", "Agreement not found", 404);

    const privy = Privy.client();
    const result = await privy.submitDocumentForSigning({
      templateName: `agreement-${agreement.version}`,
      title: agreement.title,
      body: agreement.body,
      documentVersion: agreement.version,
      variables: {
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        ktpAddress:
          [
            user.address?.line1,
            user.address?.city,
            user.address?.province,
            user.address?.postalCode,
          ]
            .filter(Boolean)
            .join(", ") || "—",
        date: new Date().toLocaleDateString("id-ID", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        }),
        agreementVersion: agreement.version,
      },
      signers: [{ email: user.email, name: user.fullName, role: "Klien" }],
      callbackUrl: `${env.NEXTAUTH_URL}/api/webhooks/privy`,
    });

    ApiResponse.ok(res, result);
  })
);
