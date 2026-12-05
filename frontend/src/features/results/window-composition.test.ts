import { expect, it } from "vitest";
import { compositionPrefixes, visibleComposition } from "./window-composition";

it("uses separate denominators for GC and N and counts other ambiguous bases", () => {
  const counts = compositionPrefixes("GCTNRYAC", "DNA");
  expect(visibleComposition(counts, 4, 3, 0, 8)).toEqual([
    { start: 0, end: 4, gcFraction: 2 / 3, unknownFraction: 1 / 4, unknownCount: 1, ambiguousCount: 0 },
    { start: 3, end: 7, gcFraction: 0, unknownFraction: 1 / 4, unknownCount: 1, ambiguousCount: 2 },
    { start: 4, end: 8, gcFraction: 1 / 2, unknownFraction: 0, unknownCount: 0, ambiguousCount: 2 },
  ]);
});

it("includes U for RNA and keeps undefined GC distinct from zero percent", () => {
  expect(visibleComposition(compositionPrefixes("AUGN", "RNA"), 4, 1, 0, 4)[0].gcFraction).toBe(1 / 3);
  expect(visibleComposition(compositionPrefixes("NNRY", null), 4, 1, 0, 4)[0]).toMatchObject({
    gcFraction: null, unknownFraction: 0.5, ambiguousCount: 2,
  });
  expect(visibleComposition(compositionPrefixes("N", null), 1, 1, 0, 1)[0]).toMatchObject({
    start: 0, end: 1, gcFraction: null, unknownFraction: 1,
  });
});

it("shows a covering window at high zoom and leaves true sampling gaps empty", () => {
  const counts = compositionPrefixes("A".repeat(100), "DNA");
  expect(visibleComposition(counts, 100, 20, 0, 5)[0]).toMatchObject({ start: 0, end: 100 });
  expect(visibleComposition(counts, 2, 10, 3, 7)).toEqual([]);
});
