import { useEffect, useRef } from "react";

const rows = 100;
const columns = 44;
const frameInterval = 1000 / 24;
const blue = [139, 183, 231];
const cyan = [154, 211, 225];
const lavender = [183, 171, 226];

function tint(color: number[], shine: number, alpha: number) {
  const channels = color.map((channel) => Math.round(channel + (251 - channel) * shine));
  return `rgba(${channels.join(",")},${alpha})`;
}

export function GradientWaves() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const click = { x: 0, y: 0, start: -Infinity };
    let pointerX = 0;
    let lightX = 0;
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastFrame = 0;
    let time = 0;
    const points = new Float32Array((rows + 1) * (columns + 1));

    const paint = (now: number) => {
      context.clearRect(0, 0, width, height);
      const clickAge = (now - click.start) / 1000;
      const swell = Math.max(0, 1 - clickAge / 1.6);
      for (let row = 0; row <= rows; row++) {
        const depth = row / rows;
        const spread = 0.32 + depth ** 1.62 * 0.83;
        const amplitude = 0.009 + depth * 0.026;
        for (let column = 0; column <= columns; column++) {
          const x = column / columns;
          const roll = Math.sin(x * 5.7 + depth * 22 - time + lightX * 0.6);
          const cross = Math.sin(x * 10.8 - depth * 9 + time * 0.69);
          const distance = Math.hypot((x - click.x) * 1.3, spread - click.y);
          const crest = swell * Math.max(0, 1 - Math.abs(distance - clickAge * 0.43) * 8);
          points[row * (columns + 1) + column] =
            height * (spread + amplitude * (roll + 0.36 * cross) - crest * 0.025);
        }
      }

      for (let row = 0; row < rows; row++) {
        const depth = row / rows;
        const light = (0.5 + 0.5 * Math.sin(depth * 23 - time + 0.8)) ** 1.6;
        const opacity = Math.min(1, depth * 5) * (0.23 + depth * 0.16);
        const gradient = context.createLinearGradient(0, height * 0.33, width, height * 0.88);
        gradient.addColorStop(0, tint(blue, light, opacity));
        gradient.addColorStop(0.48 + lightX * 0.08, tint(cyan, light, opacity));
        gradient.addColorStop(1, tint(lavender, light, opacity));
        context.fillStyle = gradient;
        context.beginPath();
        for (let column = 0; column <= columns; column++) {
          context.lineTo(column * width / columns, points[row * (columns + 1) + column] - 0.35);
        }
        for (let column = columns; column >= 0; column--) {
          context.lineTo(column * width / columns, points[(row + 1) * (columns + 1) + column] + 0.35);
        }
        context.closePath();
        context.fill();
      }
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const density = Math.min(window.devicePixelRatio, 1.25);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      context.setTransform(density, 0, 0, density, 0, 0);
      paint(performance.now());
    };

    const animate = (now: number) => {
      if (now - lastFrame >= frameInterval) {
        time += Math.min(now - lastFrame, 60) * 0.00055;
        lightX += (pointerX - lightX) * 0.08;
        lastFrame = now;
        paint(now);
      }
      frame = requestAnimationFrame(animate);
    };
    const syncMotion = () => {
      cancelAnimationFrame(frame);
      click.start = -Infinity;
      if (reducedMotion.matches || document.hidden) {
        paint(performance.now());
        return;
      }
      lastFrame = performance.now();
      frame = requestAnimationFrame(animate);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "touch" && width) pointerX = event.clientX / width * 2 - 1;
    };
    const swellAt = (event: PointerEvent) => {
      if (reducedMotion.matches || event.button !== 0 || !width || !height) return;
      Object.assign(click, { x: event.clientX / width, y: event.clientY / height, start: performance.now() });
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", swellAt, { passive: true });
    document.addEventListener("visibilitychange", syncMotion);
    reducedMotion.addEventListener("change", syncMotion);
    resize();
    syncMotion();

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", swellAt);
      document.removeEventListener("visibilitychange", syncMotion);
      reducedMotion.removeEventListener("change", syncMotion);
    };
  }, []);

  return <canvas ref={canvasRef} className="gradient-waves" aria-hidden="true" />;
}
