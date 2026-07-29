import { z } from "zod";
import { PACKAGE_CONTENT_TYPES, SIGNAL_DIRECTIONS, SIGNAL_OUTCOMES, SIGNAL_STATUSES } from "@/lib/db/types";

export const SignalInputSchema = z.object({
  pair: z.string().min(2).max(40),
  direction: z.enum(SIGNAL_DIRECTIONS),
  entry: z.coerce.number().finite(),
  stopLoss: z.coerce.number().finite(),
  takeProfit: z.array(z.coerce.number().finite()).min(1).max(10),
  timeframe: z.string().min(1).max(20).optional(),
  riskNote: z.string().max(2000).optional(),
  status: z.enum(SIGNAL_STATUSES).optional(),
});

export const ContentCreateBody = z
  .object({
    type: z.enum(PACKAGE_CONTENT_TYPES),
    title: z.string().min(2).max(200),
    body: z.string().max(20_000).optional(),
    signal: SignalInputSchema.optional(),
    publish: z.boolean().optional(),
  })
  .refine((d) => d.type !== "signal" || !!d.signal, {
    message: "signal field is required when type=signal",
    path: ["signal"],
  });

export const ContentUpdateBody = z.object({
  title: z.string().min(2).max(200).optional(),
  body: z.string().max(20_000).optional(),
  signal: SignalInputSchema.optional(),
});

export const SignalCloseBody = z.object({
  outcome: z.enum(SIGNAL_OUTCOMES),
  pips: z.coerce.number().finite().optional(),
  note: z.string().max(2000).optional(),
});
