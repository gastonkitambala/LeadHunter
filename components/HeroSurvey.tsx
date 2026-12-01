"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import clsx from "clsx";
import StatusMarker from "@/components/StatusMarker";

/**
 * The hero image: an example audit of a few downtown blocks. An amber line sweeps the plan
 * on one CSS timeline, and every pin's delay is its x position on the plan, so a pin flips
 * to "checking" just before the line reaches it and stamps its verdict as the line passes.
 * Under reduced motion nothing moves: the line is hidden and every verdict is shown.
 */

type Sev = "high" | "mid" | "low";

const W = 640;
const H = 560;
/** Seconds for one pass of the sweep. The CSS reads it through --sweep. */
const SWEEP_S = 10;

const PINS: {
  x: number;
  y: number;
  sev: Sev;
  name?: string;
  verdict?: string;
  side?: "left" | "right";
  /** Labels that also show on a phone. */
  phone?: boolean;
}[] = [
  { x: 110, y: 150, sev: "high", name: "Rosa's Bakery", verdict: "No website", phone: true },
  { x: 205, y: 70, sev: "low" },
  { x: 318, y: 112, sev: "mid" },
  { x: 528, y: 150, sev: "mid", name: "Eastside Barbers", verdict: "Loads in 6.2 s", side: "left" },
  { x: 92, y: 252, sev: "mid" },
  { x: 300, y: 230, sev: "high", name: "Holt Plumbing", verdict: "Broken, HTTP 503", phone: true },
  { x: 422, y: 196, sev: "low" },
  { x: 566, y: 262, sev: "high" },
  { x: 150, y: 330, sev: "low" },
  { x: 214, y: 410, sev: "high", name: "Luz Tacos", verdict: "Facebook page only" },
  { x: 334, y: 380, sev: "mid" },
  { x: 520, y: 410, sev: "low", name: "Kim Dental", verdict: "Fine, skip", side: "left" },
  { x: 424, y: 462, sev: "high" },
  { x: 60, y: 452, sev: "mid" },
  { x: 600, y: 352, sev: "low" },
  { x: 292, y: 482, sev: "high" },
];

const LEGEND: { sev: Sev; label: string }[] = [
  { sev: "high", label: "No site or broken" },
  { sev: "mid", label: "Slow or dated" },
  { sev: "low", label: "Fine" },
];

const COUNTS = PINS.reduce<Record<Sev, number>>(
  (acc, p) => ({ ...acc, [p.sev]: acc[p.sev] + 1 }),
  { high: 0, mid: 0, low: 0 }
);

/** Negative delay that puts a pin's verdict stamp at the moment the line crosses x. */
const delayFor = (x: number) => `${((x / W) * SWEEP_S - SWEEP_S).toFixed(2)}s`;

export default function HeroSurvey() {
  const ref = useRef<HTMLElement>(null);
  const [paused, setPaused] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  // Pressed legend chip, and the one under the pointer or focus (which wins while present).
  const [pinned, setPinned] = useState<Sev | null>(null);
  const [preview, setPreview] = useState<Sev | null>(null);
  const focus = preview ?? pinned;

  // The sweep is the hero's idle state; it stops whenever the plan leaves the screen.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure
      ref={ref}
      id="example"
      className="survey relative scroll-mt-20"
      data-focus={focus ?? undefined}
      data-paused={paused || offscreen ? "" : undefined}
      style={{ ["--sweep" as string]: `${SWEEP_S}s` }}
    >
      <div className="survey-panel relative overflow-hidden rounded-2xl border border-line bg-bg-deep">
        <div className="flex items-center justify-between gap-4 px-4 h-11 border-b border-line">
          <span className="text-meta font-mono text-fg-muted truncate">
            Example audit<span className="hidden sm:inline">, downtown</span> Austin
          </span>
          <button
            type="button"
            onClick={() => setPaused((v) => !v)}
            aria-pressed={paused}
            className="survey-toggle shrink-0 whitespace-nowrap -mr-2 h-8 px-2 rounded-md flex items-center gap-2 text-meta text-fg-secondary"
          >
            {paused ? <Play size={12} strokeWidth={2} /> : <Pause size={12} strokeWidth={2} />}
            {paused ? "Play sweep" : "Pause sweep"}
          </button>
        </div>

        <div className="relative">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="block w-full h-auto"
            role="img"
            aria-label={`Street plan with ${PINS.length} businesses being audited. ${COUNTS.high} have no website or a broken one, ${COUNTS.mid} are slow or dated, ${COUNTS.low} are fine.`}
          >
            {/* River and park, one surface step each */}
            <path
              d={`M0 520 C 140 500, 220 548, 340 532 S 540 506, ${W} 524 L${W} ${H} L0 ${H} Z`}
              fill="#161618"
            />
            <rect x="372" y="242" width="86" height="76" rx="6" fill="#171719" />

            {/* Street grid */}
            <g stroke="rgba(237,237,237,0.06)" strokeWidth="1">
              {[70, 150, 230, 410, 490].map((y) => (
                <line key={`h${y}`} x1="0" y1={y} x2={W} y2={y} />
              ))}
              {[50, 150, 360, 470, 580].map((x) => (
                <line key={`v${x}`} x1={x} y1="0" x2={x} y2={H} />
              ))}
            </g>
            {/* Main roads */}
            <g stroke="rgba(237,237,237,0.12)" strokeWidth="7" strokeLinecap="round" fill="none">
              <line x1="0" y1="330" x2={W} y2="330" />
              <line x1="260" y1="0" x2="260" y2={H} />
              <path d={`M0 118 L ${W} 474`} />
            </g>
            <g stroke="#0f0f10" strokeWidth="1.5" strokeDasharray="6 8" fill="none">
              <line x1="0" y1="330" x2={W} y2="330" />
              <line x1="260" y1="0" x2="260" y2={H} />
            </g>

            <g fill="#6f6f75" fontFamily="var(--font-mono), monospace" fontSize="9" letterSpacing="0.04em">
              <text x="476" y="322">E 6TH ST</text>
              <text x="268" y="18">CONGRESS AVE</text>
              <text x="380" y="286">WALLER PARK</text>
              <text x="24" y="548">COLORADO RIVER</text>
            </g>

            {/* Pins: pending outline, verdict marker, and a ring that stamps the verdict */}
            {PINS.map((p) => (
              <g
                key={`${p.x}-${p.y}`}
                className="survey-pin"
                data-sev={p.sev}
                style={{ ["--d" as string]: delayFor(p.x) }}
              >
                <circle className="pin-ring" cx={p.x} cy={p.y} r="9" fill="none" stroke="#f5a524" strokeWidth="1.5" />
                <circle cx={p.x} cy={p.y} r="11" fill="rgba(237,237,237,0.04)" />
                <rect
                  className="pin-pending"
                  x={p.x - 4.5}
                  y={p.y - 4.5}
                  width="9"
                  height="9"
                  rx="2"
                  fill="none"
                  stroke="#85858b"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                <rect
                  className="pin-verdict"
                  x={p.x - 4.5}
                  y={p.y - 4.5}
                  width="9"
                  height="9"
                  rx="2"
                  fill={p.sev === "high" ? "#e5484d" : p.sev === "mid" ? "#a1a1a6" : "none"}
                  stroke={p.sev === "low" ? "#85858b" : "none"}
                  strokeWidth="1.5"
                />
              </g>
            ))}
          </svg>

          {/* The audit line. It travels the plan's full width once per --sweep. */}
          <div className="survey-sweep" aria-hidden="true" />

          {/* Labels in HTML so they stay sharp and real */}
          {PINS.filter((p) => p.name).map((p) => (
            <div
              key={p.name}
              aria-hidden="true"
              className={clsx("survey-label absolute", !p.phone && "hidden sm:block")}
              data-sev={p.sev}
              style={{
                left: `${(p.x / W) * 100}%`,
                top: `${(p.y / H) * 100}%`,
                transform:
                  p.side === "left"
                    ? "translate(calc(-100% - 18px), -50%)"
                    : "translate(18px, -50%)",
                ["--d" as string]: delayFor(p.x),
              }}
            >
              <div className="bg-bg-raised/95 border border-line-strong rounded-lg px-2.5 py-1.5 shadow-float whitespace-nowrap">
                <div className="text-meta text-fg">{p.name}</div>
                <div className="grid text-meta font-mono">
                  <span className="label-verdict col-start-1 row-start-1 text-fg-secondary">{p.verdict}</span>
                  <span className="label-checking col-start-1 row-start-1 text-accent">Checking</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <figcaption className="mt-3 flex flex-wrap items-center gap-2">
        <span className="sr-only">Highlight one kind of result on the example map:</span>
        {LEGEND.map((l) => {
          const on = pinned === l.sev;
          return (
            <button
              key={l.sev}
              type="button"
              aria-pressed={on}
              onClick={() => setPinned(on ? null : l.sev)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setPreview(l.sev)}
              onPointerLeave={() => setPreview(null)}
              onFocus={() => setPreview(l.sev)}
              onBlur={() => setPreview(null)}
              className={clsx("legend-chip h-8 px-3 rounded-lg border flex items-center gap-2 text-caption", on && "is-on")}
            >
              <StatusMarker severity={l.sev} />
              {l.label}
              <span className="font-mono text-fg-muted">{COUNTS[l.sev]}</span>
            </button>
          );
        })}
      </figcaption>
    </figure>
  );
}
