import { describe, expect, it } from "vitest";
import type { OrfPage } from "../../api/orf";
import type { PromoterPrediction } from "../../api/promoters";
import type { SplicePrediction } from "../../api/splicing";
import type { ValidSequence } from "../../api/sequences";
import {
  collectFeatures,
  orfProgress,
  referenceId,
  sequenceSources,
  storeReference,
} from "./annotations";
import { sequenceMarks } from "./sequence-tracks";

const promoter: PromoterPrediction = {
  assembly: "GRCh38",
  chromosome: "chr7",
  start: 100,
  end: 106,
  strand: "+",
  sequence: "AACTAG",
  model: "Test promoter",
  revision: "test",
  classification: "candidate",
  threshold: 0.5,
  promoter_probability: 0.8,
};

const splice: SplicePrediction = {
  assembly: "GRCh38",
  chromosome: "chr7",
  start: 102,
  end: 108,
  strand: "-",
  sequence: "GACUAG",
  molecule: "RNA",
  model: "Test splice",
  revision: "test",
  threshold: 0.5,
  sites: [
    { position: 106, offset: 1, kind: "donor", score: 0.9 },
    { position: 103, offset: 4, kind: "acceptor", score: 0.7 },
  ],
};

const orfs: OrfPage = {
  offset: 0,
  limit: 25,
  total: 1,
  orfs: [
    {
      start: 0,
      end: 6,
      length_nt: 6,
      strand: "-",
      frame: -1,
      protein: "M",
      start_codon: "ATG",
      stop_codon: "TAA",
    },
  ],
};

describe("unified sequence annotations", () => {
  it("projects opposite-strand predictions and reference ORFs onto negative RNA coordinates", () => {
    const results = [splice, promoter];
    const source = sequenceSources([], results)[0];
    const { features, promoterRan, spliceRan } = collectFeatures(
      source,
      results,
      { 0: orfs },
    );
    expect(promoterRan).toBe(true);
    expect(spliceRan).toBe(true);
    expect(features.map(({ start, end, kind }) => [start, end, kind])).toEqual([
      [0, 6, "orf"],
      [1, 2, "donor"],
      [2, 8, "promoter"],
      [4, 5, "acceptor"],
    ]);
    expect(features[0].genomic).toMatchObject({
      start: 102,
      end: 108,
      strand: "+",
    });
    expect(features[2].genomic).toMatchObject({
      start: 100,
      end: 106,
      strand: "+",
    });
    expect(sequenceMarks(features, 0, 6)).toEqual([
      ["orf"],
      ["donor", "orf"],
      ["promoter", "orf"],
      ["promoter", "orf"],
      ["promoter", "acceptor", "orf"],
      ["promoter", "orf"],
    ]);
  });

  it("clips visibility to the selected reference region without changing feature coordinates", () => {
    const source = sequenceSources([], [promoter])[0];
    const result = collectFeatures(source, [promoter, splice], {});
    expect(
      result.features.map(({ kind, start, end }) => [kind, start, end]),
    ).toEqual([
      ["promoter", 0, 6],
      ["acceptor", 3, 4],
    ]);
  });

  it("rejects mismatched or unrelated overlapping results", () => {
    const source = sequenceSources([], [splice])[0];
    const result = collectFeatures(
      source,
      [
        { ...promoter, chromosome: "chr22" },
        { ...promoter, sequence: "TTTTTT" },
      ],
      {},
    );
    expect(result).toEqual({
      features: [],
      promoterRan: false,
      spliceRan: false,
    });
  });

  it("does not infer a genome coordinate for an imported sequence", () => {
    const record: ValidSequence = {
      index: 1,
      name: "same text",
      status: "valid",
      sequence: promoter.sequence,
      molecule: "DNA",
      statistics: {
        length: 6,
        canonical_count: 6,
        unknown_count: 0,
        other_ambiguity_count: 0,
        gc_fraction: 0.33,
        at_or_au_fraction: 0.67,
        composition: [],
      },
    };
    const source = sequenceSources([record], [promoter])[0];
    const result = collectFeatures(source, [promoter], { 0: orfs });
    expect(result.features).toHaveLength(1);
    expect(result.features[0].genomic).toBeUndefined();
  });

  it("retains co-located results of different methods and replaces repeat predictions", () => {
    const coincident = {
      ...splice,
      start: promoter.start,
      end: promoter.end,
      strand: promoter.strand,
      molecule: "DNA" as const,
      sequence: promoter.sequence,
      sites: [],
    };
    const results = storeReference([promoter], coincident);
    const newer = storeReference(results, {
      ...promoter,
      classification: "below_threshold",
    });
    expect(newer).toHaveLength(2);
    const [source] = sequenceSources([], newer);
    expect(source.id).toBe(referenceId(promoter));
    expect(collectFeatures(source, newer, {})).toEqual({
      features: [],
      promoterRan: true,
      spliceRan: true,
    });
  });

  it("finds the next missing ORF page even if a later page has been loaded", () => {
    const total = 60;
    const entries = {
      0: { ...orfs, total },
      50: { ...orfs, offset: 50, total },
    };
    expect(orfProgress(entries)).toEqual({ total, count: 2, next: 25 });
    expect(
      orfProgress({ ...entries, 25: { ...orfs, offset: 25, total } }).next,
    ).toBeNull();
  });
});
