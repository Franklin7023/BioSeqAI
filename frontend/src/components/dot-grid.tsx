import { useEffect, useRef } from "react";

type Position = { x: number; y: number };
type Pointer = Position & { dx: number; dy: number; movedAt: number };
type Ripple = Position & { startedAt: number };
type ActiveDot = Position & { light: number };

const dotRadius = 1.65;
const hoverRadius = 135;
const hoverSettleMs = 420;
const rippleRadius = 420;
const rippleBand = 36;
const rippleDurationMs = 620;

export function DotGrid() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const style = getComputedStyle(canvas);
    const spacing = Number.parseFloat(style.getPropertyValue("--grid-spacing"));
    const tile = document.createElement("canvas");
    const tileScale = 2;
    tile.width = tile.height = spacing * tileScale;
    const tileContext = tile.getContext("2d");
    if (!tileContext) return;
    tileContext.scale(tileScale, tileScale);
    tileContext.fillStyle = style.getPropertyValue("--grid-dot").trim();
    tileContext.beginPath();
    tileContext.arc(spacing / 2, spacing / 2, dotRadius, 0, Math.PI * 2);
    tileContext.fill();
    const pattern = context.createPattern(tile, "repeat");
    if (!pattern) return;
    pattern.setTransform(new DOMMatrix().scaleSelf(1 / tileScale));

    const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let pointer: Pointer | null = null;
    let ripples: Ripple[] = [];
    let frame = 0;

    const paint = (now: number) => {
      frame = 0;
      context.clearRect(0, 0, width, height);
      context.fillStyle = pattern;
      context.fillRect(0, 0, width, height);

      ripples = ripples.filter(({ startedAt }) => now - startedAt < rippleDurationMs);
      const waves = ripples.map(({ x, y, startedAt }) => {
        const progress = Math.max(0, (now - startedAt) / rippleDurationMs);
        return { x, y, front: progress * rippleRadius, strength: 1 - progress };
      });
      if (!pointer && !waves.length) return;

      const age = pointer ? Math.max(0, now - pointer.movedAt) : hoverSettleMs;
      const remaining = Math.max(0, 1 - age / hoverSettleMs);
      const wobble = remaining ** 2 * Math.cos(age / 75);
      const activeDots: ActiveDot[] = [];

      for (let y = spacing / 2; y < height + dotRadius; y += spacing) {
        for (let x = spacing / 2; x < width + dotRadius; x += spacing) {
          let offsetX = 0;
          let offsetY = 0;
          let light = 0;
          if (pointer) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            const distance = Math.hypot(dx, dy);
            if (distance < hoverRadius) {
              const weight = (1 - distance / hoverRadius) ** 2;
              const push = weight * (2 + 7 * wobble) / Math.max(1, distance);
              offsetX += dx * push + pointer.dx * wobble * weight;
              offsetY += dy * push + pointer.dy * wobble * weight;
              light = weight * (0.65 + 0.35 * remaining);
            }
          }
          for (const wave of waves) {
            const dx = x - wave.x;
            const dy = y - wave.y;
            const distance = Math.hypot(dx, dy);
            const band = Math.max(0, 1 - Math.abs(distance - wave.front) / rippleBand);
            const energy = band ** 2 * wave.strength;
            const push = 11 * energy / Math.max(1, distance);
            offsetX += dx * push;
            offsetY += dy * push;
            light = Math.max(light, energy);
          }

          if (light < 0.015) continue;
          context.clearRect(x - 3, y - 3, 6, 6);
          activeDots.push({ x: x + offsetX, y: y + offsetY, light });
        }
      }

      for (const dot of activeDots) {
        context.beginPath();
        context.arc(dot.x, dot.y, dotRadius + dot.light * 1.25, 0, Math.PI * 2);
        context.fillStyle = `rgba(56, 104, 185, ${0.29 + dot.light * 0.54})`;
        context.fill();
      }

      if (waves.length || remaining > 0) frame = requestAnimationFrame(paint);
    };

    const requestPaint = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const reset = () => {
      pointer = null;
      ripples = [];
      requestPaint();
    };
    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const density = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.setTransform(density, 0, 0, density, 0, 0);
      cancelAnimationFrame(frame);
      paint(performance.now());
    };

    const onMove = (event: PointerEvent) => {
      if (motionPreference.matches || event.pointerType === "touch") return;
      const dx = pointer ? event.clientX - pointer.x : 0;
      const dy = pointer ? event.clientY - pointer.y : 0;
      pointer = {
        x: event.clientX,
        y: event.clientY,
        dx: Math.max(-10, Math.min(10, dx)),
        dy: Math.max(-10, Math.min(10, dy)),
        movedAt: performance.now(),
      };
      requestPaint();
    };
    const onDown = (event: PointerEvent) => {
      if (motionPreference.matches || event.button !== 0) return;
      ripples = [...ripples.slice(-3), { x: event.clientX, y: event.clientY, startedAt: performance.now() }];
      requestPaint();
    };
    const onOut = (event: PointerEvent) => {
      if (event.relatedTarget) return;
      pointer = null;
      requestPaint();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    motionPreference.addEventListener("change", reset);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerout", onOut, { passive: true });
    window.addEventListener("blur", reset);
    resize();
    canvas.dataset.rendered = "";

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      motionPreference.removeEventListener("change", reset);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerout", onOut);
      window.removeEventListener("blur", reset);
      delete canvas.dataset.rendered;
    };
  }, []);

  return <canvas ref={canvasRef} className="dot-grid" aria-hidden="true" />;
}
