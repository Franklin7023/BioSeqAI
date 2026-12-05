import { useId, useRef, type PointerEvent } from "react";

const lettering = [
  "M13 49 Q17 33 17 19 M9 24 C18 13 40 13 39 22 C38 30 27 32 19 33 C29 29 43 31 41 39 C39 47 25 54 14 48",
  "M42 48 Q47 42 50 34 Q45 49 52 48 Q57 47 60 43 M53 26 L53.5 25",
  "M67 33 C59 33 54 44 59 48 C64 52 74 46 74 38 C74 32 68 31 65 36 Q62 42 76 40",
  "M102 21 C103 11 80 16 81 27 C82 33 98 34 98 41 C97 50 82 54 76 48 Q72 44 77 40",
  "M99 43 C109 43 118 37 113 34 C107 30 100 40 102 46 Q104 52 115 47 L121 42",
  "M135 35 C126 28 117 40 120 47 C123 52 132 46 135 37 Q132 52 130 62 Q130 65 133 62",
  "M139 48 Q145 36 152 23 Q158 12 161 18 Q161 33 162 44 Q163 50 169 45 M145 37 Q155 35 167 36",
  "M173 21 Q183 17 192 17 M183 19 Q178 34 174 47 M169 49 Q178 46 184 47",
  "M44 65 C88 59 156 56 189 54 Q197 54 194 59",
].join(" ");

export function BrandWordmark() {
  const drawing = useId();
  const color = useId();
  const glow = useId();
  const strokeMask = useId();
  const glowRef = useRef<SVGRadialGradientElement>(null);

  function moveGlow(event: PointerEvent<SVGSVGElement>) {
    const transform = event.currentTarget.getScreenCTM();
    if (!transform || !glowRef.current) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    glowRef.current.setAttribute("cx", String(point.x));
    glowRef.current.setAttribute("cy", String(point.y));
  }

  return (
    <svg className="brand-wordmark" viewBox="0 0 208 80" aria-hidden="true" onPointerMove={moveGlow}>
      <defs>
        <path id={drawing} d={lettering} transform="translate(10 4) skewX(-13)" />
        <linearGradient id={color} x1="0" y1="58" x2="195" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7851e9" />
          <stop offset=".32" stopColor="#7193f9" />
          <stop offset=".72" stopColor="#70dffc" />
          <stop offset="1" stopColor="#9bf4ff" />
        </linearGradient>
        <radialGradient id={glow} ref={glowRef} cx="104" cy="40" r="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff8ff" stopOpacity=".98" />
          <stop offset=".24" stopColor="#a9f8ff" stopOpacity=".95" />
          <stop offset=".58" stopColor="#ff8de4" stopOpacity=".77" />
          <stop offset="1" stopColor="#f47ee4" stopOpacity="0" />
        </radialGradient>
        <mask id={strokeMask} maskUnits="userSpaceOnUse" x="0" y="0" width="208" height="80">
          <use href={`#${drawing}`} fill="none" stroke="white" strokeWidth="8.7" strokeLinecap="round" strokeLinejoin="round" />
        </mask>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <use href={`#${drawing}`} className="brand-wordmark-rim" strokeWidth="8.7" />
        <use href={`#${drawing}`} stroke="#f4b3f5" strokeWidth="6.5" />
        <use href={`#${drawing}`} stroke="#b9e9ff" strokeWidth="5.3" />
        <use href={`#${drawing}`} stroke={`url(#${color})`} strokeWidth="3.7" />
      </g>
      <rect className="brand-wordmark-glow" width="208" height="80"
        fill={`url(#${glow})`} mask={`url(#${strokeMask})`} pointerEvents="none" />
    </svg>
  );
}
