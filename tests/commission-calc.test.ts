import { describe, expect, it } from "vitest";
import { CommissionService } from "../lib/services/CommissionService";

describe("CommissionService.computeAmount", () => {
  it("computes 5% of a 900,901 nett base", () => {
    expect(CommissionService.computeAmount(900_901, 5)).toBe(45_045);
  });

  it("returns 0 for a 0% pct", () => {
    expect(CommissionService.computeAmount(900_901, 0)).toBe(0);
  });

  it("rounds to the nearest rupiah", () => {
    expect(CommissionService.computeAmount(333_333, 3)).toBe(Math.round((333_333 * 3) / 100));
  });
});
