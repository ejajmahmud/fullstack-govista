import type { NextApiRequest, NextApiResponse } from "next";
import { Db } from "@/lib/db/client";
import { Mailer } from "@/lib/email/Mailer";
import { env } from "@/lib/env";

export default async function handler(_req: NextApiRequest, res: NextApiResponse) {
  const checks: Record<string, "ok" | string> = {};

  try {
    await Db.connect();
    checks.mongo = Db.isConnected() ? "ok" : "disconnected";
  } catch (e) {
    checks.mongo = `error: ${(e as Error).message}`;
  }

  try {
    checks.smtp = (await Mailer.verify()) ? "ok" : "verify_failed";
  } catch (e) {
    checks.smtp = `error: ${(e as Error).message}`;
  }

  checks.env = env.NODE_ENV;
  checks.flipMode = env.FLIP_MODE;
  checks.privyMode = env.PRIVY_MODE;

  res.status(200).json({ ok: true, data: checks });
}
