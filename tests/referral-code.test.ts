import { describe, expect, it } from "vitest";
import { ReferralService } from "../lib/services/ReferralService";

describe("ReferralService.generateCode", () => {
  it("returns 8 chars from the 32-symbol alphabet without 0/O/1/I", () => {
    for (let i = 0; i < 200; i++) {
      const code = ReferralService.generateCode();
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
      expect(code).not.toMatch(/[0O1I]/);
    }
  });

  it("produces varying codes", () => {
    const codes = new Set(Array.from({ length: 50 }, () => ReferralService.generateCode()));
    expect(codes.size).toBeGreaterThan(1);
  });
});
