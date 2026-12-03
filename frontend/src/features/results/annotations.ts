import type { OrfPage } from "../../api/orf";
import type { PromoterPrediction } from "../../api/promoters";
import type { Molecule, ValidSequence } from "../../api/sequences";
import type { SplicePrediction } from "../../api/splicing";

export type ReferenceResult = PromoterPrediction | SplicePrediction;
type Strand = "+" | "-";
type Interval = { start: number; end: number };
type ReferenceInterval = Interval & {
  assembly: ReferenceResult["assembly"];
  chromosome: string;
  strand: Strand;
};
export type OrfPages = Readonly<Record<number, OrfPage>>;
export type FeatureKind = "promoter" | "donor" | "acceptor" | "orf";

type BaseSource = {
  id: string;
  label: string;
  sequence: string;
  molecule: Molecule | null;
};
type ImportedSource = BaseSource & { type: "imported"; record: ValidSequence };
type ReferenceSource = BaseSource & {
  type: "reference";
  reference: ReferenceInterval;
};
export type SequenceSource = ImportedSource | ReferenceSource;

export type SequenceFeature = Interval & {
  id: string;
  kind: FeatureKind;
  strand: Strand;
  genomic?: ReferenceInterval;
  score?: number;
  model?: string;
  revision?: string;
  frame?: number;
  protein?: string;
};

export const featureLabels: Record<FeatureKind, string> = {
  promoter: "启动子候选窗口",
  donor: "5′ 剪接供体",
  acceptor: "3′ 剪接受体",
  orf: "ORF",
};
export const featureKinds = Object.keys(featureLabels) as FeatureKind[];
const number = new Intl.NumberFormat("zh-CN");

export function spanLabel(start: number, end: number) {
  return end - start === 1
    ? number.format(start + 1)
    : `${number.format(start + 1)}–${number.format(end)}`;
}

export function importedId(record: ValidSequence) {
  return `record-${record.index}`;
}

export function referenceId(result: ReferenceResult) {
  const molecule = "molecule" in result ? result.molecule : "DNA";
  return [
    result.assembly,
    result.chromosome,
    result.start,
    result.end,
    result.strand,
    molecule,
  ].join(":");
}

export function storeReference(
  results: ReferenceResult[],
  value: ReferenceResult,
) {
  return [
    value,
    ...results.filter(
      (entry) =>
        "sites" in entry !== "sites" in value ||
        referenceId(entry) !== referenceId(value),
    ),
  ];
}

export function sequenceSources(
  records: ValidSequence[],
  results: ReferenceResult[],
): SequenceSource[] {
  const referenceSources = new Map<string, ReferenceSource>();
  for (const value of results) {
    const id = referenceId(value);
    if (referenceSources.has(id)) continue;
    const { assembly, chromosome, start, end, strand, sequence } = value;
    const molecule = "molecule" in value ? value.molecule : "DNA";
    referenceSources.set(id, {
      id,
      label: `${assembly} ${chromosome}:${spanLabel(start, end)} (${strand}) · ${molecule}`,
      type: "reference",
      reference: { assembly, chromosome, start, end, strand },
      sequence,
      molecule,
    });
  }
  return [
    ...records.map(
      (record): ImportedSource => ({
        id: importedId(record),
        type: "imported",
        label: `第 ${record.index} 条 · ${record.name}`,
        record,
        molecule: record.molecule,
        sequence: record.sequence,
      }),
    ),
    ...referenceSources.values(),
  ];
}

// Both source and feature intervals are zero-based and half-open.
function toLocal(interval: Interval, reference: ReferenceInterval): Interval {
  return reference.strand === "+"
    ? {
        start: interval.start - reference.start,
        end: interval.end - reference.start,
      }
    : {
        start: reference.end - interval.end,
        end: reference.end - interval.start,
      };
}

function toGenomic(
  interval: Interval,
  reference: ReferenceInterval,
  strand: Strand,
): ReferenceInterval {
  return {
    ...reference,
    ...(reference.strand === "+"
      ? {
          start: reference.start + interval.start,
          end: reference.start + interval.end,
        }
      : {
          start: reference.end - interval.end,
          end: reference.end - interval.start,
        }),
    strand: reference.strand === strand ? "+" : "-",
  };
}

function normalizedDna(sequence: string, strand: Strand) {
  const dna = sequence.replaceAll("U", "T");
  if (strand === "+") return dna;
  const complement: Record<string, string> = { A: "T", C: "G", G: "C", T: "A" };
  return Array.from(dna)
    .reverse()
    .map((base) => complement[base])
    .join("");
}

function matchesReference(source: ReferenceSource, result: ReferenceResult) {
  const { reference } = source;
  if (
    reference.assembly !== result.assembly ||
    reference.chromosome !== result.chromosome
  )
    return false;
  const start = Math.max(reference.start, result.start);
  const end = Math.min(reference.end, result.end);
  if (start >= end) return false;
  const view = toLocal({ start, end }, reference);
  const ai = toLocal({ start, end }, result);
  return (
    normalizedDna(
      source.sequence.slice(view.start, view.end),
      reference.strand,
    ) === normalizedDna(result.sequence.slice(ai.start, ai.end), result.strand)
  );
}

export function collectFeatures(
  source: SequenceSource,
  results: ReferenceResult[],
  pages: OrfPages,
) {
  const features = new Map<string, SequenceFeature>();
  const reference = source.type === "reference" ? source.reference : null;
  let promoterRan = false;
  let spliceRan = false;
  if (source.type === "reference") {
    for (const result of results) {
      if (!matchesReference(source, result)) continue;
      const { assembly, chromosome, strand, model, revision } = result;
      const add = (
        kind: FeatureKind,
        start: number,
        end: number,
        score: number,
      ) => {
        const genomic = { assembly, chromosome, start, end, strand };
        const id = [kind, start, end, strand].join(":");
        if (
          features.has(id) ||
          start >= source.reference.end ||
          end <= source.reference.start
        )
          return;
        const local = toLocal(genomic, source.reference);
        features.set(id, {
          id,
          kind,
          ...local,
          strand,
          score,
          model,
          revision,
          genomic,
        });
      };
      if ("sites" in result) {
        spliceRan = true;
        for (const site of result.sites) {
          add(site.kind, site.position, site.position + 1, site.score);
        }
      } else {
        promoterRan = true;
        if (result.classification === "candidate") {
          add(
            "promoter",
            result.start,
            result.end,
            result.promoter_probability,
          );
        }
      }
    }
  }
  for (const page of Object.values(pages)) {
    for (const hit of page.orfs) {
      const { start, end, strand, frame, protein } = hit;
      const id = ["orf", start, end, frame].join(":");
      features.set(id, {
        id,
        kind: "orf",
        start,
        end,
        frame,
        protein,
        strand: reference ? (reference.strand === strand ? "+" : "-") : strand,
        genomic: reference ? toGenomic(hit, reference, strand) : undefined,
      });
    }
  }
  return {
    features: Array.from(features.values()).sort(
      (a, b) => a.start - b.start || a.end - b.end,
    ),
    promoterRan,
    spliceRan,
  };
}

export function orfProgress(pages: OrfPages) {
  const first = Object.values(pages)[0];
  if (!first) return { count: 0, total: null, next: 0 };
  let next = 0;
  while (next < first.total && pages[next]) next += first.limit;
  return {
    count: Object.values(pages).reduce(
      (sum, page) => sum + page.orfs.length,
      0,
    ),
    total: first.total,
    next: next < first.total ? next : null,
  };
}

export function referenceSpan(
  source: SequenceSource,
  start: number,
  end: number,
) {
  if (source.type === "imported") return null;
  const reference = toGenomic({ start, end }, source.reference, "+");
  return `${reference.chromosome}:${spanLabel(reference.start, reference.end)}`;
}
