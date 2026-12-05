import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import {
  featureKinds, featureLabels, referenceSpan, spanLabel,
  type SequenceFeature, type SequenceSource,
} from "./annotations";
import { helixWindow, initialCamera, pickHelixStroke, projectHelix } from "./helix-geometry";

const complements: Record<string, string> = {
  A: "T", T: "A", C: "G", G: "C",
  R: "Y", Y: "R", S: "S", W: "W", K: "M", M: "K",
  B: "V", V: "B", D: "H", H: "D", N: "N",
};
const railColors = ["#357ac0", "#9d5da8"];
const bySpecificity = (a: SequenceFeature, b: SequenceFeature) =>
  (a.end - a.start) - (b.end - b.start);

type Props = {
  source: SequenceSource;
  start: number;
  end: number;
  center: number;
  features: SequenceFeature[];
  selected?: SequenceFeature;
  picked: number | null;
  onCenter: (position: number) => void;
  onPick: (position: number, feature?: SequenceFeature) => void;
};

function relativeRail(source: SequenceSource, feature: SequenceFeature) {
  return feature.strand === (source.type === "reference" ? source.reference.strand : "+") ? 0 : 1;
}

export function SequenceHelix({ source, start, end, center, features, selected, picked, onCenter, onPick }: Props) {
  const [camera, setCamera] = useState(initialCamera);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof projectHelix> | null>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; moved: boolean } | null>(null);
  const count = Math.min(helixWindow, end - start);
  const first = Math.max(start, Math.min(end - count, center - Math.floor(count / 2)));
  const last = first + count;
  const bases = source.sequence.slice(first, last);
  const marks = useMemo(() => {
    const ordered = features
      .filter((item) => item.start < last && item.end > first)
      .sort(bySpecificity);
    if (selected) ordered.unshift(selected);
    return Array.from(bases, (_, index) => (
      [0, 1].map((rail) => ordered.find((item) =>
        relativeRail(source, item) === rail && item.start <= first + index && item.end > first + index,
      ))
    ));
  }, [bases, features, first, last, selected, source]);
  const annotations = [...new Set(marks.flat().filter((item) => item !== undefined))];
  const selectedHere = annotations.find((item) => item.id === selected?.id);
  const localBase = picked !== null && picked >= first && picked < last ? source.sequence[picked] : null;

  function zoomBy(amount: number) {
    setCamera((current) => ({ ...current, zoom: Math.min(1.55, Math.max(0.65, current.zoom + amount)) }));
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    function paint() {
      if (!canvas || !context) return;
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const density = Math.min(2, window.devicePixelRatio || 1);
      const pixelWidth = Math.round(width * density);
      const pixelHeight = Math.round(height * density);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(density, 0, 0, density, 0, 0);
      context.clearRect(0, 0, width, height);
      const geometry = projectHelix(bases.length, width, height, camera);
      scene.current = geometry;
      const styles = getComputedStyle(canvas);
      const colors = Object.fromEntries(
        featureKinds.map((kind) => [kind, styles.getPropertyValue(`--result-${kind}`).trim()]),
      );
      context.lineCap = "round";
      for (const stroke of geometry.strokes) {
        const feature = marks[stroke.index][stroke.rail];
        const active = feature && feature.id === selected?.id;
        const baseActive = first + stroke.index === picked;
        const near = stroke.depth >= 0;
        context.globalAlpha = active || baseActive ? 1 : near ? 0.92 : 0.52;
        context.strokeStyle = feature ? colors[feature.kind] : railColors[stroke.rail];
        context.lineWidth = (stroke.backbone ? (active ? 8 : 5) : (baseActive || active ? 4 : 1.7))
          * (stroke.from.scale + stroke.to.scale) / 2;
        context.beginPath();
        context.moveTo(stroke.from.x, stroke.from.y);
        context.lineTo(stroke.to.x, stroke.to.y);
        context.stroke();
      }
      for (const [index, pair] of geometry.pairs.entries()) {
        for (const rail of [0, 1] as const) {
          const point = pair[rail];
          const feature = marks[index][rail];
          const pin = feature && feature.end - feature.start === 1;
          const baseActive = first + index === picked;
          context.fillStyle = feature ? colors[feature.kind] : railColors[rail];
          context.globalAlpha = pin || baseActive || point.depth >= 0 ? 1 : 0.55;
          context.beginPath();
          context.arc(point.x, point.y, (pin || baseActive ? 5.2 : 2.8) * point.scale, 0, 2 * Math.PI);
          context.fill();
          if (pin || baseActive) {
            context.strokeStyle = "#fff";
            context.lineWidth = 1.5;
            context.stroke();
          }
        }
      }
      context.globalAlpha = 1;
    }
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || !event.deltaY) return;
      event.preventDefault();
      zoomBy(event.deltaY > 0 ? -0.1 : 0.1);
    }
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    canvas.addEventListener("wheel", wheel, { passive: false });
    paint();
    return () => {
      observer.disconnect();
      canvas.removeEventListener("wheel", wheel);
    };
  }, [bases, camera, first, marks, picked, selected]);

  function rotate(dx: number, dy: number) {
    setCamera((current) => ({
      ...current,
      spin: (current.spin + dx) % (2 * Math.PI),
      tilt: Math.max(-1.08, Math.min(1.08, current.tilt + dy)),
    }));
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const down = drag.current;
    if (down?.pointer !== event.pointerId) return;
    drag.current = null;
    if (down.moved || !scene.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const hit = pickHelixStroke(scene.current.strokes, event.clientX - bounds.left, event.clientY - bounds.top);
    if (hit) onPick(first + hit.index, marks[hit.index][hit.rail]);
  }

  return (
    <section id="results-helix" className="result-helix" aria-labelledby="result-helix-heading">
      <div className="result-helix-header">
        <div>
          <h3 id="result-helix-heading">3D DNA 双螺旋</h3>
          <p className="secondary-text text-sm">理想化结构示意 · 拖动旋转，滚轮缩放，点击定位</p>
        </div>
        <div className="result-helix-tools">
          <button type="button" className="button button-secondary" aria-label="缩小双螺旋" title="缩小双螺旋"
            disabled={camera.zoom <= 0.65} onClick={() => zoomBy(-0.15)}><ZoomOut size={16} /></button>
          <button type="button" className="button button-secondary" aria-label="放大双螺旋" title="放大双螺旋"
            disabled={camera.zoom >= 1.55} onClick={() => zoomBy(0.15)}><ZoomIn size={16} /></button>
          <button type="button" className="button button-secondary" aria-label="重置双螺旋视角" title="重置双螺旋视角"
            onClick={() => setCamera(initialCamera)}><RotateCcw size={16} /></button>
        </div>
      </div>
      <div className="result-helix-stage">
        <canvas ref={canvasRef} tabIndex={0} aria-label="双螺旋模型，方向键旋转，加号和减号缩放"
          onPointerDown={(event) => {
            if (event.button !== 0 || drag.current) return;
            drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const down = drag.current;
            if (down?.pointer !== event.pointerId) return;
            const dx = event.clientX - down.x;
            const dy = event.clientY - down.y;
            if (!down.moved && Math.hypot(dx, dy) < 4) return;
            drag.current = { pointer: down.pointer, x: event.clientX, y: event.clientY, moved: true };
            rotate(dx * 0.018, dy * 0.01);
          }}
          onPointerUp={pointerUp}
          onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={(event) => {
            switch (event.key) {
              case "ArrowLeft": rotate(-0.18, 0); break;
              case "ArrowRight": rotate(0.18, 0); break;
              case "ArrowUp": rotate(0, -0.1); break;
              case "ArrowDown": rotate(0, 0.1); break;
              case "+": case "=": zoomBy(0.15); break;
              case "-": zoomBy(-0.15); break;
              default: return;
            }
            event.preventDefault();
          }}
        />
        <div className="result-helix-strands" aria-label="双螺旋链向">
          <span>序列链 5′ → 3′</span>
          <span>互补链 3′ → 5′</span>
        </div>
      </div>
      <div className="result-helix-readout">
        <p aria-live="polite">
          <strong>序列 {spanLabel(first, last)}</strong>
          {source.type === "reference" && ` · ${referenceSpan(source, first, last)}`}
          {localBase && picked !== null && (
            <> · 碱基 {spanLabel(picked, picked + 1)} <code>{localBase}–{complements[localBase] ?? "N"}</code></>
          )}
        </p>
        <label className="result-helix-position">
          片段位置
          <input type="range" min={start + 1} max={end} value={center + 1} disabled={end - start < 2}
            aria-valuetext={`序列位置 ${center + 1}`}
            onChange={(event) => onCenter(Number(event.target.value) - 1)} />
        </label>
        {annotations.length > 0 && (
          <label className="result-helix-position">
            片段内标记
            <select value={selectedHere?.id ?? ""} onChange={(event) => {
              const feature = annotations.find((item) => item.id === event.target.value);
              if (feature) onPick(Math.max(first, feature.start), feature);
            }}>
              <option value="" disabled>选择特征</option>
              {annotations.map((feature) => (
                <option key={feature.id} value={feature.id}>
                  {featureLabels[feature.kind]} · {spanLabel(Math.max(0, feature.start), Math.min(source.sequence.length, feature.end))} · {feature.strand} 链
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </section>
  );
}
