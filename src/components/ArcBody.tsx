"use client";

import { useId } from "react";

export type ArcPhase = "idle" | "listening" | "thinking" | "speaking";

const TICKS = 60;

export function ArcBody({
  phase,
  label,
  compact = false,
}: {
  phase: ArcPhase;
  label: string;
  compact?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const core = `${uid}-core`;
  const glow = `${uid}-glow`;
  const ring = `${uid}-ring`;

  return (
    <div
      className={`arc-body arc-${phase}${compact ? " arc-compact" : ""}`}
      aria-hidden
    >
      <div className="arc-halo" />
      <svg className="arc-svg" viewBox="0 0 200 200">
        <defs>
          <radialGradient id={core} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#fff6e8" />
            <stop offset="18%" stopColor="#ffe08a" />
            <stop offset="46%" stopColor="#ff7a18" />
            <stop offset="78%" stopColor="#c2410c" />
            <stop offset="100%" stopColor="#431407" />
          </radialGradient>
          <radialGradient id={glow} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(255,140,40,0.55)" />
            <stop offset="55%" stopColor="rgba(255,90,10,0.12)" />
            <stop offset="100%" stopColor="rgba(255,90,10,0)" />
          </radialGradient>
          <linearGradient id={ring} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="45%" stopColor="#fdba74" />
            <stop offset="100%" stopColor="#fb923c" />
          </linearGradient>
        </defs>

        <circle cx="100" cy="100" r="96" fill={`url(#${glow})`} />

        {Array.from({ length: TICKS }, (_, i) => {
          const long = i % 5 === 0;
          return (
            <line
              key={i}
              className="arc-tick"
              x1="100"
              y1={long ? 6 : 11}
              x2="100"
              y2={long ? 18 : 16}
              transform={`rotate(${(i * 360) / TICKS} 100 100)`}
            />
          );
        })}

        <circle
          className="arc-orbit arc-orbit-a"
          cx="100"
          cy="100"
          r="84"
          fill="none"
          stroke={`url(#${ring})`}
        />
        <circle className="arc-orbit arc-orbit-b" cx="100" cy="100" r="72" fill="none" />
        <circle className="arc-orbit arc-orbit-c" cx="100" cy="100" r="58" fill="none" />
        <g className="arc-scan-g">
          <path
            className="arc-scan"
            d="M100 100 L100 18 A82 82 0 0 1 142 30 Z"
          />
        </g>
        <path
          className="arc-bracket"
          d="M48 38 A78 78 0 0 1 152 38"
          fill="none"
        />
        <path
          className="arc-bracket"
          d="M48 162 A78 78 0 0 0 152 162"
          fill="none"
        />
        <polygon
          className="arc-diamond"
          points="100,46 108,54 100,62 92,54"
        />
        <circle className="arc-core-ring" cx="100" cy="100" r="38" />
        <circle cx="100" cy="100" r="30" fill={`url(#${core})`} />
        <circle className="arc-iris" cx="100" cy="100" r="11" />
        <circle cx="92" cy="90" r="4.5" fill="rgba(255,255,255,0.55)" />
      </svg>
      <span className="arc-readout">{label}</span>
    </div>
  );
}
