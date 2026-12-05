import type { Molecule } from "../../api/sequences";

type PrefixCounts = {
  gc: Uint32Array;
  canonical: Uint32Array;
  unknown: Uint32Array;
};

export type CompositionWindow = {
  start: number;
  end: number;
  gcFraction: number | null;
  unknownFraction: number;
  unknownCount: number;
  ambiguousCount: number;
};

export function compositionPrefixes(sequence: string, molecule: Molecule | null): PrefixCounts {
  const gc = new Uint32Array(sequence.length + 1);
  const canonical = new Uint32Array(sequence.length + 1);
  const unknown = new Uint32Array(sequence.length + 1);
  const fourthBase = molecule === "DNA" ? "T" : molecule === "RNA" ? "U" : null;
  for (let index = 0; index < sequence.length; index++) {
    const base = sequence[index];
    const isGc = base === "G" || base === "C";
    gc[index + 1] = gc[index] + Number(isGc);
    canonical[index + 1] = canonical[index] + Number(isGc || base === "A" || base === fourthBase);
    unknown[index + 1] = unknown[index] + Number(base === "N");
  }
  return { gc, canonical, unknown };
}

export function windowCenter(window: CompositionWindow) {
  return (window.start + window.end - 1) / 2;
}

export function visibleComposition(
  counts: PrefixCounts, size: number, step: number, start: number, end: number,
): CompositionWindow[] {
  const last = counts.gc.length - 1 - size;
  const centerOffset = (size - 1) / 2;
  const finalRegular = Math.floor(last / step);
  const firstIndex = Math.max(0, Math.ceil((start - centerOffset) / step));
  const lastIndex = Math.min(finalRegular, Math.floor((end - 1 - centerOffset) / step));
  const starts: number[] = [];
  for (let index = firstIndex; index <= lastIndex; index++) starts.push(index * step);

  // Align one final full window to the sequence end when the stride misses it.
  const tailCenter = last + centerOffset;
  if (last % step && tailCenter >= start && tailCenter <= end - 1) starts.push(last);

  if (!starts.length) {
    // At high zoom a window can cover the view even though its center is outside it.
    const midpointStart = (start + end - 1) / 2 - centerOffset;
    const regular = Math.min(finalRegular, Math.max(0, Math.round(midpointStart / step))) * step;
    const nearest = Math.abs(last - midpointStart) < Math.abs(regular - midpointStart) ? last : regular;
    if (nearest < end && nearest + size > start) starts.push(nearest);
  }

  return starts.map((left) => {
    const right = left + size;
    const canonicalCount = counts.canonical[right] - counts.canonical[left];
    const unknownCount = counts.unknown[right] - counts.unknown[left];
    return {
      start: left,
      end: right,
      gcFraction: canonicalCount ? (counts.gc[right] - counts.gc[left]) / canonicalCount : null,
      unknownFraction: unknownCount / size,
      unknownCount,
      ambiguousCount: size - canonicalCount - unknownCount,
    };
  });
}
