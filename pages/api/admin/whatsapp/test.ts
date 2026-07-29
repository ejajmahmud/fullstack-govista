import { z } from "zod";
import { ApiResponse } from "@/lib/api/response";
import { withMethod } from "@/lib/api/withMethod";
import { AuthGuards } from "@/lib/auth/guards";
import { WhatsApp } from "@/lib/whatsapp";
import { NotificationLog } from "@/lib/db/models";
import { Db } from "@/lib/db/client";

const Body = z.object({
  to: z.string().min(8).max(20),
  message: z.string().min(1).max(1500),
});

async function handler(
  req: import("next").NextApiRequest,
  res: import("next").NextApiResponse,
  session: import("next-auth").Session
) {
  if (req.method === "GET") {
    // Diagnostics: provider currently active + creds state (no secrets returned).
    const wa = WhatsApp.client();
    return ApiResponse.ok(res, {
      provider: wa.provider,
      configured: wa.isConfigured,
    });
  }

  // POST — send a test message via the active provider.
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) return ApiResponse.validationError(res, parsed.error.flatten());

  await Db.connect();
  const wa = WhatsApp.client();
  if (!wa.isConfigured) {
    return ApiResponse.error(
      res,
      "WA_NOT_CONFIGURED",
      `Provider "${wa.provider}" belum dikonfigurasi — set env vars yang dibutuhkan dulu.`,
      409
    );
  }

  const log = await NotificationLog.create({
    userId: session.user.id,
    channel: "whatsapp",
    topic: `admin.test.${wa.provider}`,
    to: parsed.data.to,
    body: parsed.data.message,
    status: "queued",
  });

  try {
    await wa.send(parsed.data.to, parsed.data.message);
    log.status = "sent";
    log.sentAt = new Date();
    await log.save();
    return ApiResponse.ok(res, {
      provider: wa.provider,
      logId: String(log._id),
      delivered: true,
    });
  } catch (err) {
    const msg = (err as Error).message;
    log.status = "failed";
    log.error = `[${wa.provider}] ${msg}`;
    await log.save();
    return ApiResponse.error(
      res,
      "WA_SEND_FAILED",
      `[${wa.provider}] ${msg}`,
      502
    );
  }
}

export default withMethod(["GET", "POST"], AuthGuards.withPermission("system.manage", handler));
