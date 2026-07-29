import { describe, it, expect } from "vitest";
import { cosine, topK } from "@/lib/ai/vector";

describe("cosine", () => {
  it("returns 1 for identical vectors", () => {
    expect(cosine([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 10);
  });
  it("returns 0 for orthogonal vectors", () => {
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0, 10);
  });
  it("returns 0 when either vector is all zeros", () => {
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
  it("is scale-invariant", () => {
    expect(cosine([2, 0], [5, 0])).toBeCloseTo(1, 10);
  });
});

describe("topK", () => {
  it("orders items by descending similarity and limits to k", () => {
    const items = [
      { id: "a", embedding: [1, 0] },
      { id: "b", embedding: [0.9, 0.1] },
      { id: "c", embedding: [0, 1] },
    ];
    const out = topK([1, 0], items, 2);
    expect(out).toHaveLength(2);
    expect(out[0].item.id).toBe("a");
    expect(out[1].item.id).toBe("b");
    expect(out[0].score).toBeGreaterThanOrEqual(out[1].score);
  });
  it("returns an empty array when k is zero", () => {
    const items = [{ id: "a", embedding: [1, 0] }];
    expect(topK([1, 0], items, 0)).toHaveLength(0);
  });
});
