export const helixWindow = 36;
export const initialCamera = { spin: 0.85, tilt: 0.16, zoom: 1 };
export type HelixCamera = typeof initialCamera;
export type ProjectedPoint = { x: number; y: number; depth: number; scale: number };

type Stroke = {
  from: ProjectedPoint;
  to: ProjectedPoint;
  index: number;
  rail: 0 | 1;
  backbone: boolean;
  depth: number;
};

export function projectHelix(count: number, width: number, height: number, camera: HelixCamera) {
  const span = Math.min(width * 0.78, height * 3.1) * camera.zoom;
  const radius = Math.min(height * 0.25, width * 0.15, 30 + count * 1.35) * camera.zoom;
  const distance = Math.max(width, height) * 1.1;
  const inclination = -0.14;
  const sinTilt = Math.sin(camera.tilt);
  const cosTilt = Math.cos(camera.tilt);

  function project(index: number, rail: number): ProjectedPoint {
    const angle = camera.spin + index * (2 * Math.PI / 10.5) + rail * Math.PI;
    const axis = count === 1 ? 0 : (index / (count - 1) - 0.5) * span;
    const y = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const x = axis * cosTilt - z * sinTilt;
    const depth = axis * sinTilt + z * cosTilt;
    const scale = distance / (distance - depth);
    return {
      x: width / 2 + (x * Math.cos(inclination) - y * Math.sin(inclination)) * scale,
      y: height / 2 + (x * Math.sin(inclination) + y * Math.cos(inclination)) * scale,
      depth,
      scale,
    };
  }

  const pairs = Array.from({ length: count }, (_, index) => (
    [project(index, 0), project(index, 1)] as const
  ));
  const strokes: Stroke[] = [];
  function add(from: ProjectedPoint, to: ProjectedPoint, index: number, rail: 0 | 1, backbone: boolean) {
    strokes.push({ from, to, index, rail, backbone, depth: (from.depth + to.depth) / 2 });
  }
  for (let index = 0; index < count; index += 1) {
    const [first, second] = pairs[index];
    const middle = {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
      depth: (first.depth + second.depth) / 2,
      scale: (first.scale + second.scale) / 2,
    };
    add(first, middle, index, 0, false);
    add(second, middle, index, 1, false);
    // Subdivide the backbone for smooth curves and depth ordering.
    for (const rail of [0, 1] as const) {
      const left = Math.max(0, index - 0.5);
      const right = Math.min(count - 1, index + 0.5);
      let previous = project(left, rail);
      for (let step = 1; step <= 4 && left < right; step += 1) {
        const point = project(left + (right - left) * step / 4, rail);
        add(previous, point, index, rail, true);
        previous = point;
      }
    }
  }
  return { pairs, strokes: strokes.sort((a, b) => a.depth - b.depth) };
}

function distanceToStroke(x: number, y: number, { from, to }: Stroke) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const fraction = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - from.x - dx * fraction, y - from.y - dy * fraction);
}

export function pickHelixStroke(strokes: Stroke[], x: number, y: number) {
  let closest: Stroke | undefined;
  let best = 11;
  for (const stroke of strokes) {
    const distance = distanceToStroke(x, y, stroke);
    // Prefer the front stroke when two projected strokes are equally close.
    if (distance <= best) {
      closest = stroke;
      best = distance;
    }
  }
  return closest;
}
