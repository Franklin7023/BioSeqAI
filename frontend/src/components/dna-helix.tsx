import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Color = readonly [number, number, number];
type Point = { x: number; y: number; near: boolean; scale: number };
type Strand = { rail: number; near: boolean; points: Point[] };

const fullTurn = Math.PI * 2;
const strandSteps = 112;
const rungCount = 25;
const direction = -Math.PI / 4.2;
const axisX = Math.cos(direction);
const axisY = Math.sin(direction);
const palettes: Color[][] = [
  [[46, 99, 211], [44, 188, 240], [38, 111, 212]],
  [[126, 102, 217], [222, 83, 169], [159, 127, 227]],
];

function strandColor(rail: number, progress: number, light: number, alpha: number) {
  const palette = palettes[rail];
  const start = progress < 0.5 ? 0 : 1;
  const mix = progress * 2 - start;
  const channels = palette[start].map((value, index) => (
    Math.round((value + (palette[start + 1][index] - value) * mix) * light)
  ));
  return `rgba(${channels.join(",")},${alpha})`;
}

function drawHelix(context: CanvasRenderingContext2D, width: number, height: number, phase: number) {
  context.clearRect(0, 0, width, height);
  const length = Math.min(width * 0.91, height * 1.11);
  const radius = length * 0.132;
  const camera = length * 1.5;
  const centerX = width * 0.51;
  const centerY = height * 0.51;
  const strands: Strand[] = [];

  function project(progress: number, rail: number): Point {
    const angle = fullTurn * 2.65 * progress + phase + rail * Math.PI;
    const axial = (progress - 0.5) * length;
    const lateral = radius * Math.cos(angle);
    const radialDepth = radius * Math.sin(angle);
    const depth = radialDepth + axial * 0.13;
    const scale = camera / (camera - depth);
    return {
      x: centerX + (axisX * axial - axisY * lateral) * scale,
      y: centerY + (axisY * axial + axisX * lateral) * scale,
      near: radialDepth >= 0,
      scale,
    };
  }

  for (let rail = 0; rail < palettes.length; rail++) {
    let previous = project(0, rail);
    let strand: Strand = { rail, near: previous.near, points: [previous] };
    strands.push(strand);
    for (let index = 1; index <= strandSteps; index++) {
      const point = project(index / strandSteps, rail);
      if (point.near !== previous.near) {
        strand = { rail, near: point.near, points: [previous] };
        strands.push(strand);
      }
      strand.points.push(point);
      previous = point;
    }
  }

  context.lineCap = "round";
  context.lineJoin = "round";

  function drawStrands(near: boolean) {
    const gradientReach = length * 0.56;
    const gradients = palettes.map((_, rail) => {
      const gradient = context.createLinearGradient(
        centerX - axisX * gradientReach, centerY - axisY * gradientReach,
        centerX + axisX * gradientReach, centerY + axisY * gradientReach,
      );
      for (const progress of [0, 0.5, 1]) {
        gradient.addColorStop(progress, strandColor(rail, progress, near ? 1.06 : 0.96, near ? 0.88 : 0.6));
      }
      return gradient;
    });

    for (const strand of strands) {
      if (strand.near !== near) continue;
      const middle = strand.points[Math.floor(strand.points.length / 2)];
      const thickness = radius * 0.138 * middle.scale;
      const offset = thickness * 0.16;

      context.beginPath();
      for (const point of strand.points) context.lineTo(point.x, point.y);
      context.lineWidth = thickness;
      context.strokeStyle = gradients[strand.rail];
      context.stroke();

      context.beginPath();
      for (const point of strand.points) context.lineTo(point.x - offset, point.y - offset);
      context.lineWidth = thickness * 0.27;
      context.strokeStyle = near ? "rgba(236, 247, 255, 0.62)" : "rgba(236, 247, 255, 0.39)";
      context.stroke();
    }
  }

  // The base-pair rungs sit between the rear and front arcs of the rails.
  drawStrands(false);
  for (let index = 0; index < rungCount; index++) {
    const progress = (index + 0.5) / rungCount;
    const from = project(progress, 0);
    const to = project(progress, 1);
    const gradient = context.createLinearGradient(from.x, from.y, to.x, to.y);
    gradient.addColorStop(0, strandColor(0, progress, 1, 0.58));
    gradient.addColorStop(0.5, "rgba(142, 162, 224, 0.38)");
    gradient.addColorStop(1, strandColor(1, progress, 1, 0.51));
    context.strokeStyle = gradient;
    context.lineWidth = radius * 0.042;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
  drawStrands(true);
}

export function DnaHelix() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(0.72);
  const [rotating, setRotating] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const controlLabel = rotating ? "暂停 DNA 旋转" : "播放 DNA 旋转";

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setRotating(!preference.matches);
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    let width = 0;
    let height = 0;
    let frame = 0;
    let previousTime = 0;
    function paint() {
      if (context && width > 0 && height > 0) {
        drawHelix(context, width, height, phaseRef.current);
      }
    }
    function resize() {
      if (!canvas || !context) return;
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const density = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.setTransform(density, 0, 0, density, 0, 0);
      paint();
    }
    function animate(time: number) {
      if (previousTime) {
        // Decreasing the phase turns counterclockwise when viewed from the upper end.
        phaseRef.current = (phaseRef.current - fullTurn * Math.min(time - previousTime, 48) / 16_000) % fullTurn;
        paint();
      }
      previousTime = time;
      frame = requestAnimationFrame(animate);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    if (rotating) frame = requestAnimationFrame(animate);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [rotating]);

  return (
    <>
      <canvas className="dna-backdrop" ref={canvasRef} aria-hidden="true" />
      <button type="button" className="dna-backdrop-control" aria-label={controlLabel} title={controlLabel}
        onClick={() => setRotating((value) => !value)}>
        {rotating ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
      </button>
    </>
  );
}
