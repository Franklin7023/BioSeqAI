import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  featureKinds,
  featureLabels,
  spanLabel,
  type FeatureKind,
  type SequenceFeature,
} from "./annotations";
import type { CompositionWindow } from "./window-composition";

const laneLimit = 4;
type Lane = { end: number; items: SequenceFeature[] };

export function packTrack(items: SequenceFeature[]) {
  const lanes: Lane[] = [];
  let hidden = 0;
  for (const feature of items) {
    const lane = lanes.find((candidate) => candidate.end <= feature.start);
    if (lane) {
      lane.end = feature.end;
      lane.items.push(feature);
    } else if (lanes.length < laneLimit) {
      lanes.push({ end: feature.end, items: [feature] });
    } else {
      hidden += 1;
    }
  }
  return { lanes, hidden };
}

export function sequenceMarks(
  features: SequenceFeature[],
  start: number,
  end: number,
) {
  const width = end - start;
  const diff = new Map(
    featureKinds.map((kind) => [kind, new Int32Array(width + 1)]),
  );
  for (const feature of features) {
    const left = Math.max(start, feature.start) - start;
    const right = Math.min(end, feature.end) - start;
    if (left >= right) continue;
    const values = diff.get(feature.kind)!;
    values[left] += 1;
    values[right] -= 1;
  }
  const marking = Array.from({ length: width }, () => [] as FeatureKind[]);
  for (const [kind, values] of diff) {
    let count = 0;
    for (let offset = 0; offset < width; offset += 1) {
      count += values[offset];
      if (count > 0) marking[offset].push(kind);
    }
  }
  return marking;
}

function itemLabel(feature: SequenceFeature, length: number) {
  return `${featureLabels[feature.kind]} · ${spanLabel(Math.max(0, feature.start), Math.min(length, feature.end))} · ${feature.strand} 链`;
}

type TrackInteractions = {
  activeId: string | null;
  onHover: (feature: SequenceFeature | null) => void;
  onSelect: (feature: SequenceFeature) => void;
};

export function SequenceTracks({
  start,
  end,
  length,
  features,
  enabled,
  activeId,
  cursor,
  onHover,
  onSelect,
  children,
}: {
  start: number;
  end: number;
  length: number;
  features: SequenceFeature[];
  enabled: FeatureKind[];
  cursor: number | null;
  children?: ReactNode;
} & TrackInteractions) {
  const width = end - start;
  const ticks = Array.from(
    new Set(
      [0, 1, 2, 3, 4].map((index) => Math.round(((width - 1) * index) / 4)),
    ),
  );
  return (
    <div className="sequence-tracks" aria-label="序列特征轨道">
      <div className="track-row">
        <span className="track-label">序列位置</span>
        <div className="track-axis">
          {ticks.map((tick, index) => (
            <span
              key={tick}
              className={
                index === 0
                  ? "axis-first"
                  : index === ticks.length - 1
                    ? "axis-last"
                    : ""
              }
              style={{ left: `${(100 * tick) / Math.max(1, width - 1)}%` }}
            >
              {(start + tick + 1).toLocaleString("zh-CN")}
            </span>
          ))}
          {cursor !== null && cursor >= start && cursor < end && (
            <i className="track-helix-cursor"
              style={{ left: `${100 * (cursor - start + 0.5) / width}%` }}
              aria-label={`3D 定位到序列位置 ${cursor + 1}`} />
          )}
        </div>
      </div>
      {children}
      {enabled.map((kind) => {
        const { lanes, hidden } = packTrack(
          features.filter((feature) => feature.kind === kind),
        );
        return (
          <div className="track-row" key={kind}>
            <span className={`track-label feature-text-${kind}`}>
              {featureLabels[kind]}
            </span>
            <div className="track-region">
              {lanes.length === 0 && (
                <div className="track-lane track-empty">当前区段无标记</div>
              )}
              {lanes.map(({ items }, index) => (
                <div className="track-lane" key={index}>
                  {items.map((feature) => {
                    const left = Math.max(start, feature.start);
                    const right = Math.min(end, feature.end);
                    const label = itemLabel(feature, length);
                    return (
                      <button
                        key={feature.id}
                        type="button"
                        aria-label={label}
                        title={label}
                        aria-pressed={activeId === feature.id}
                        className={`track-mark feature-${kind}`}
                        style={{
                          left: `${(100 * (left - start)) / width}%`,
                          width: `${(100 * (right - left)) / width}%`,
                        }}
                        onClick={() => onSelect(feature)}
                        onPointerEnter={() => onHover(feature)}
                        onPointerLeave={() => onHover(null)}
                        onFocus={() => onHover(feature)}
                        onBlur={() => onHover(null)}
                      />
                    );
                  })}
                </div>
              ))}
              {hidden > 0 && (
                <p className="track-overlap">
                  另有 {hidden} 个重叠标记，见下方列表。
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SequenceBases({
  sequence,
  start,
  end,
  features,
  focus,
  windowRange,
  cursor,
}: {
  sequence: string;
  start: number;
  end: number;
  features: SequenceFeature[];
  focus?: SequenceFeature;
  windowRange?: CompositionWindow | null;
  cursor: number | null;
}) {
  const marking = sequenceMarks(features, start, end);
  const bases = sequence.slice(start, end);
  const rows = bases.match(/.{1,60}/g) ?? [];
  const sequenceRef = useRef<HTMLDivElement>(null);
  const cursorRow = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const container = sequenceRef.current;
    const row = cursorRow.current;
    if (cursor === null || !container || !row) return;
    const frame = container.getBoundingClientRect();
    const target = row.getBoundingClientRect();
    if (target.top < frame.top || target.bottom > frame.bottom) {
      container.scrollTop += target.top - frame.top - container.clientHeight / 2 + target.height / 2;
    }
  }, [cursor, start]);
  return (
    <div
      ref={sequenceRef}
      className="results-sequence"
      role="region"
      tabIndex={0}
      aria-label="当前区段原始序列"
    >
      {rows.map((row, rowIndex) => {
        const rowOffset = rowIndex * 60;
        return (
          <div className="results-base-row" key={rowIndex}
            ref={cursor !== null && cursor >= start + rowOffset && cursor < start + rowOffset + row.length ? cursorRow : undefined}>
            <span className="results-base-index">
              {(start + rowOffset + 1).toLocaleString("zh-CN")}
            </span>
            <code>
              {Array.from(row, (base, index) => {
                const relative = rowOffset + index;
                const local = start + relative;
                const marks = marking[relative];
                const inWindow = windowRange && local >= windowRange.start && local < windowRange.end;
                const atCursor = local === cursor;
                const locationClass = `${inWindow ? " base-window" : ""}${atCursor ? " base-helix-cursor" : ""}`;
                if (!marks.length) {
                  return locationClass
                    ? <span key={relative} className={locationClass.trim()}>{base}</span>
                    : base;
                }
                const active =
                  focus && local >= focus.start && local < focus.end;
                const activeKind =
                  active && marks.includes(focus.kind) ? focus.kind : marks[0];
                return (
                  <mark
                    key={relative}
                    className={`feature-${activeKind}${active ? " base-active" : ""}${marks.length > 1 ? " base-overlap" : ""}${locationClass}`}
                    title={`${local + 1} · ${marks.map((kind) => featureLabels[kind]).join("、")}`}
                  >
                    {base}
                  </mark>
                );
              })}
            </code>
          </div>
        );
      })}
    </div>
  );
}
