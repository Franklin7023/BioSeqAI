import { useId, useMemo, useState, type FormEvent, type MouseEvent } from "react";
import { referenceSpan, spanLabel, type SequenceSource } from "./annotations";
import { compositionPrefixes, visibleComposition, windowCenter, type CompositionWindow } from "./window-composition";

const plotWidth = 360;
const plotHeight = 64;
const percent = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 2 });

function formatFraction(fraction: number | null) {
  return fraction === null ? "不可计算" : percent.format(fraction);
}

type TrackPoint = { x: number; window: CompositionWindow };
type Metric = "gcFraction" | "unknownFraction";

function CompositionCurve({ title, metric, points, active, description, onInspect, onLocate }: {
  title: string;
  metric: Metric;
  points: TrackPoint[];
  active: CompositionWindow | null;
  description: string;
  onInspect: (window: CompositionWindow | null) => void;
  onLocate: (window: CompositionWindow) => void;
}) {
  function y(value: number) {
    return 4 + (1 - value) * (plotHeight - 8);
  }

  const activePoint = points.find(({ window }) => window.start === active?.start);
  const path = points.map(({ x, window }, index) => {
    const value = window[metric];
    if (value === null) return "";
    const command = points[index - 1]?.window[metric] == null ? "M" : "L";
    return `${command}${x.toFixed(2)} ${y(value).toFixed(2)}`;
  }).join(" ");

  function nearest(event: MouseEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * plotWidth;
    return points.reduce((best, point) => (
      Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best
    ));
  }

  return (
    <div className={`track-row window-track composition-${metric}`}>
      <span className="track-label">{title}<small>0–100%</small></span>
      <div className="composition-plot">
        {!points.length ? (
          <p className="composition-empty secondary-text">当前视野内没有采样窗口。</p>
        ) : (
          <>
            <svg viewBox={`0 0 ${plotWidth} ${plotHeight}`} preserveAspectRatio="none" aria-hidden="true">
              {[4, plotHeight / 2, plotHeight - 4].map((line) => (
                <line key={line} className="composition-gridline" x1={0} x2={plotWidth} y1={line} y2={line} />
              ))}
              <path className="composition-line" d={path} vectorEffect="non-scaling-stroke" />
              {points.map(({ x, window }, index) => {
                const value = window[metric];
                const isolated = points[index - 1]?.window[metric] == null &&
                  points[index + 1]?.window[metric] == null;
                return value !== null && (points.length <= 18 || isolated) && (
                  <circle key={window.start} className="composition-dot" cx={x} cy={y(value)} r={2} />
                );
              })}
              {activePoint && (
                <line className="composition-guide" x1={activePoint.x} x2={activePoint.x} y1={1} y2={plotHeight - 1} />
              )}
            </svg>
            <button
              className="composition-hit-area"
              type="button"
              aria-label={`${title}曲线`}
              aria-describedby={description}
              onPointerMove={(event) => onInspect(nearest(event).window)}
              onPointerLeave={() => onInspect(null)}
              onFocus={() => onInspect(activePoint?.window ?? points[0].window)}
              onBlur={() => onInspect(null)}
              onKeyDown={(event) => {
                const current = activePoint ? points.indexOf(activePoint) : 0;
                let index: number;
                switch (event.key) {
                  case "ArrowLeft": index = current - 1; break;
                  case "ArrowRight": index = current + 1; break;
                  case "Home": index = 0; break;
                  case "End": index = points.length - 1; break;
                  default: return;
                }
                event.preventDefault();
                onInspect(points[Math.max(0, Math.min(points.length - 1, index))].window);
              }}
              onClick={(event) => onLocate(
                event.detail ? nearest(event).window : activePoint?.window ?? points[0].window,
              )}
            />
          </>
        )}
      </div>
    </div>
  );
}

export function WindowCompositionTracks({ source, start, end, selected, onSelect }: {
  source: SequenceSource;
  start: number;
  end: number;
  selected: CompositionWindow | null;
  onSelect: (window: CompositionWindow | null) => void;
}) {
  const caption = useId();
  const length = source.sequence.length;
  const [size, setSize] = useState(Math.min(100, length));
  const [step, setStep] = useState(Math.min(20, length));
  const [sizeInput, setSizeInput] = useState<string | null>(null);
  const [stepInput, setStepInput] = useState<string | null>(null);
  const [inspected, setInspected] = useState<CompositionWindow | null>(null);
  const counts = useMemo(() => compositionPrefixes(source.sequence, source.molecule), [source.sequence, source.molecule]);
  const windows = useMemo(() => visibleComposition(counts, size, step, start, end), [counts, size, step, start, end]);
  const points = useMemo(() => windows.map((window) => ({
    window,
    x: Math.max(2, Math.min(plotWidth - 2, (windowCenter(window) - start) / Math.max(1, end - start - 1) * plotWidth)),
  })), [windows, start, end]);
  const active = inspected && windows.includes(inspected) ? inspected : selected;
  const genomic = active && referenceSpan(source, active.start, active.end);
  const details = active && (
    <>
      <strong>序列 {spanLabel(active.start, active.end)}</strong>
      {genomic && <span>{genomic}</span>}
      <span>GC {formatFraction(active.gcFraction)}</span>
      <span>N {formatFraction(active.unknownFraction)}（{active.unknownCount} 个）</span>
      <span>其他模糊碱基 {active.ambiguousCount} 个</span>
    </>
  );

  function updateWindows(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextSize = Number(sizeInput ?? size);
    const nextStep = Number(stepInput ?? step);
    if (![nextSize, nextStep].every((value) => Number.isInteger(value) && value >= 1 && value <= length)) return;
    setSize(nextSize);
    setStep(nextStep);
    setSizeInput(null);
    setStepInput(null);
    setInspected(null);
    onSelect(null);
  }

  function locate(window: CompositionWindow) {
    setInspected(null);
    onSelect(window);
  }

  return (
    <section className="window-composition" aria-label="滑动窗口统计">
      <form className="composition-settings" onSubmit={updateWindows}>
        <label>窗口大小（nt）
          <input type="number" min={1} max={length} required
            value={sizeInput ?? size} onChange={(event) => setSizeInput(event.target.value)} />
        </label>
        <label>步长（nt）
          <input type="number" min={1} max={length} required
            value={stepInput ?? step} onChange={(event) => setStepInput(event.target.value)} />
        </label>
        <button type="submit" className="button button-secondary">应用窗口设置</button>
      </form>
      <CompositionCurve title="GC 含量" metric="gcFraction" points={points} active={active} description={caption}
        onInspect={setInspected} onLocate={locate} />
      <CompositionCurve title="N 占比" metric="unknownFraction" points={points} active={active} description={caption}
        onInspect={setInspected} onLocate={locate} />
      <p className="composition-detail" id={caption}>
        {details ?? <span className="secondary-text">悬停查看统计，点击定位窗口。也可用方向键选择并按回车定位。</span>}
      </p>
      <p className="secondary-text text-sm">
        GC 以明确碱基为分母，N 占比以窗口全长为分母。末尾补齐一个完整窗口时，步长可能缩短。
      </p>
    </section>
  );
}
