import { describe, expect, it } from "vitest";
import { PpnCalculator } from "../lib/finance/ppn";

describe("PpnCalculator.backOut", () => {
  it("backs 11% PPN out of a 1,000,000 inclusive amount", () => {
    const r = PpnCalculator.backOut(1_000_000, 11);
    expect(r.ppnAmount).toBe(99_099);
    expect(r.nettAmount).toBe(900_901);
    expect(r.ppnAmount + r.nettAmount).toBe(1_000_000);
  });

  it("returns zeros for a zero amount", () => {
    const r = PpnCalculator.backOut(0, 11);
    expect(r.ppnAmount).toBe(0);
    expect(r.nettAmount).toBe(0);
  });

  it("rounds the PPN portion to the nearest rupiah and keeps the sum exact", () => {
    const r = PpnCalculator.backOut(150_000, 11);
    expect(r.ppnAmount).toBe(Math.round((150_000 * 11) / 111));
    expect(r.ppnAmount + r.nettAmount).toBe(150_000);
  });
});
