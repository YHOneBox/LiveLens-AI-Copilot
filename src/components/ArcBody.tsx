"use client";

import { useEffect, useId, useRef, type MutableRefObject } from "react";

export type ArcPhase = "idle" | "listening" | "thinking" | "speaking";

const LATS = [-48, -24, 0, 24, 48];
const MERS = [-60, -30, 0, 30, 60];

function hudWord(phase: ArcPhase) {
  if (phase === "listening") return "LISTENING";
  if (phase === "thinking") return "COMPUTING";
  if (phase === "speaking") return "SPEAKING";
  return "LUMA";
}

export function ArcBody({
  phase,
  talkRef,
}: {
  phase: ArcPhase;
  talkRef: MutableRefObject<number>;
}) {
  const uid = useId().replace(/:/g, "");
  const core = `${uid}-core`;
  const glow = `${uid}-glow`;
  const sheen = `${uid}-sheen`;
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let frame = 0;
    const tick = () => {
      const talk = phase === "speaking" ? talkRef.current : 0;
      el.style.setProperty("--talk", talk.toFixed(3));
      el.style.transform = `scale(${(1 + talk * 0.28).toFixed(4)})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase, talkRef]);

  return (
    <div ref={rootRef} className={`arc-body arc-${phase}`} aria-hidden>
      <div className="arc-halo" />
      <svg className="arc-svg" viewBox="0 0 220 220">
        <defs>
          <radialGradient id={glow} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(120, 230, 255, 0.45)" />
            <stop offset="55%" stopColor="rgba(40, 140, 255, 0.12)" />
            <stop offset="100%" stopColor="rgba(40, 140, 255, 0)" />
          </radialGradient>
          <radialGradient id={core} cx="36%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#f7ffff" />
            <stop offset="22%" stopColor="#7ee9ff" />
            <stop offset="58%" stopColor="#1ea7ff" />
            <stop offset="100%" stopColor="#062a55" />
          </radialGradient>
          <linearGradient id={sheen} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(180, 245, 255, 0.9)" />
            <stop offset="50%" stopColor="rgba(80, 190, 255, 0.2)" />
            <stop offset="100%" stopColor="rgba(180, 245, 255, 0.85)" />
          </linearGradient>
        </defs>

        <circle cx="110" cy="110" r="104" fill={`url(#${glow})`} />

        {Array.from({ length: 72 }, (_, i) => (
          <line
            key={i}
            className="arc-tick"
            x1="110"
            y1={i % 6 === 0 ? 8 : 14}
            x2="110"
            y2={i % 6 === 0 ? 20 : 18}
            transform={`rotate(${i * 5} 110 110)`}
          />
        ))}

        <g className="arc-gyro-spin">
          <ellipse
            className="arc-gyro"
            cx="110"
            cy="110"
            rx="88"
            ry="30"
            transform="rotate(-28 110 110)"
          />
        </g>
        <g className="arc-gyro-spin arc-gyro-spin-b">
          <ellipse
            className="arc-gyro"
            cx="110"
            cy="110"
            rx="88"
            ry="30"
            transform="rotate(52 110 110)"
          />
        </g>

        <g className="arc-globe">
          {LATS.map((lat) => {
            const k = Math.cos((lat * Math.PI) / 180);
            return (
              <ellipse
                key={lat}
                className="arc-wire"
                cx="110"
                cy={110 - Math.sin((lat * Math.PI) / 180) * 62}
                rx={62 * Math.max(k, 0.12)}
                ry={11 * k + 3}
              />
            );
          })}
          {MERS.map((deg) => (
            <ellipse
              key={deg}
              className="arc-wire"
              cx="110"
              cy="110"
              rx={18 + Math.abs(deg) * 0.12}
              ry="62"
              transform={`rotate(${deg} 110 110)`}
            />
          ))}
        </g>

        <g className="arc-scan-g">
          <path className="arc-scan" d="M110 110 L110 22 A88 88 0 0 1 158 38 Z" />
        </g>

        <circle className="arc-rim" cx="110" cy="110" r="78" />
        <circle className="arc-rim-inner" cx="110" cy="110" r="46" />
        <circle className="arc-core-ball" cx="110" cy="110" r="28" fill={`url(#${core})`} />
        <circle className="arc-iris" cx="110" cy="110" r="9" />
        <ellipse cx="102" cy="102" rx="7" ry="4" fill="rgba(255,255,255,0.55)" />
        <circle className="arc-core-ring" cx="110" cy="110" r="34" stroke={`url(#${sheen})`} />
      </svg>
      <span className="arc-readout">{hudWord(phase)}</span>
    </div>
  );
}
