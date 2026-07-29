import { describe, expect, it } from "vitest";
import { computeRenewalEndDate } from "../lib/subscriptionDates";

describe("computeRenewalEndDate — stack renewal", () => {
  it("stacks onto the current end date when renewing early (remaining days kept)", () => {
    const end = new Date("2026-07-30T00:00:00.000Z");
    const now = new Date("2026-07-25T00:00:00.000Z"); // 5 days early
    // base = end (later than now) → 30 Jul + 30 days
    expect(computeRenewalEndDate(end, now, 30).toISOString()).toBe("2026-08-29T00:00:00.000Z");
  });

  it("starts from today when renewing after expiry (no negative carry)", () => {
    const end = new Date("2026-07-20T00:00:00.000Z");
    const now = new Date("2026-07-25T00:00:00.000Z"); // already expired 5 days
    // base = now (later) → 25 Jul + 30 days
    expect(computeRenewalEndDate(end, now, 30).toISOString()).toBe("2026-08-24T00:00:00.000Z");
  });

  it("honors dynamic package duration", () => {
    const end = new Date("2026-07-30T00:00:00.000Z");
    const now = new Date("2026-07-29T00:00:00.000Z");
    expect(computeRenewalEndDate(end, now, 90).toISOString()).toBe("2026-10-28T00:00:00.000Z");
  });
});
