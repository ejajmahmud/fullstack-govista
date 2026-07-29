import type { PackageContentDoc } from "@/lib/db/models";

export type ContentDto = {
  id: string;
  packageId: string;
  type: "post" | "signal";
  title: string;
  body: string | null;
  signal: {
    pair: string;
    direction: "BUY" | "SELL";
    entry: number;
    stopLoss: number;
    takeProfit: number[];
    timeframe: string | null;
    riskNote: string | null;
    status: "active" | "closed" | "cancelled";
    result: {
      closedAt: string;
      outcome: "tp1" | "tp2" | "tp3" | "sl" | "breakeven" | "manual";
      pips: number | null;
      note: string | null;
    } | null;
  } | null;
  isPublished: boolean;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function serializeContent(doc: PackageContentDoc): ContentDto {
  return {
    id: String(doc._id),
    packageId: String(doc.packageId),
    type: doc.type,
    title: doc.title,
    body: doc.body ?? null,
    signal: doc.signal
      ? {
          pair: doc.signal.pair,
          direction: doc.signal.direction,
          entry: doc.signal.entry,
          stopLoss: doc.signal.stopLoss,
          takeProfit: doc.signal.takeProfit,
          timeframe: doc.signal.timeframe ?? null,
          riskNote: doc.signal.riskNote ?? null,
          status: doc.signal.status,
          result: doc.signal.result
            ? {
                closedAt: doc.signal.result.closedAt.toISOString(),
                outcome: doc.signal.result.outcome,
                pips: doc.signal.result.pips ?? null,
                note: doc.signal.result.note ?? null,
              }
            : null,
        }
      : null,
    isPublished: doc.isPublished,
    publishedAt: doc.publishedAt ? doc.publishedAt.toISOString() : null,
    archivedAt: doc.archivedAt ? doc.archivedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
