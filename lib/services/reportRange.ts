/**
 * Common helpers for date-range query parsing in admin reports.
 */
import { z } from "zod";

export const DateRangeQuery = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

export type ParsedRange = { from: Date; to: Date };

/**
 * Parse from/to query strings (YYYY-MM-DD) with sensible defaults
 * (current calendar month). `from` is start-of-day, `to` is end-of-day.
 */
export function parseRange(input: { from?: string; to?: string }): ParsedRange {
  const now = new Date();
  let from: Date;
  let to: Date;

  if (input.from) {
    from = new Date(input.from + "T00:00:00.000Z");
  } else {
    from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  }
  if (input.to) {
    to = new Date(input.to + "T23:59:59.999Z");
  } else {
    to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  }
  if (Number.isNaN(from.getTime())) throw new Error("INVALID_FROM");
  if (Number.isNaN(to.getTime())) throw new Error("INVALID_TO");
  if (from > to) throw new Error("RANGE_INVERTED");

  return { from, to };
}

export function rangeForFilename(r: ParsedRange): string {
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return `${fmt(r.from)}_${fmt(r.to)}`;
}
