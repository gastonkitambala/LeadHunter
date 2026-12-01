import StatusMarker from "@/components/StatusMarker";
import type { Severity } from "@/lib/websiteScorer";

/**
 * Pre-search illustration: a few blocks of street grid with results plotted on it,
 * so the empty page already shows what a search returns. Drawn in code, in the ramp.
 */

const PINS: {
  x: number;
  y: number;
  name: string;
  verdict: string;
  severity: Severity;
  side?: "left" | "right";
}[] = [
  { x: 132, y: 92, name: "Rosa's Bakery", verdict: "No website", severity: "high" },
  { x: 384, y: 148, name: "Eastside Barbers", verdict: "Loads in 6.2s", severity: "mid", side: "left" },
  { x: 236, y: 228, name: "Holt Plumbing", verdict: "Broken, HTTP 503", severity: "high" },
  { x: 452, y: 250, name: "Kim Dental", verdict: "Decent", severity: "low", side: "left" },
];

export default function MapSketch() {
  return (
    <figure className="relative bg-bg-card border border-line rounded-2xl overflow-hidden">
      <svg
        viewBox="0 0 560 300"
        className="block w-full h-auto"
        role="img"
        aria-label="Street map with four businesses marked by how badly they need a website"
      >
        {/* Park and river, one surface step each */}
        <rect x="296" y="192" width="100" height="56" rx="4" fill="#1e1e20" />
        <path
          d="M0 272 C 120 258, 180 292, 300 282 S 480 258, 560 272 L560 300 L0 300 Z"
          fill="#1c1c1e"
        />

        {/* Street grid */}
        <g stroke="rgba(237,237,237,0.07)" strokeWidth="1">
          {[40, 112, 184, 256].map((y) => (
            <line key={`h${y}`} x1="0" y1={y} x2="560" y2={y} />
          ))}
          {[60, 176, 292, 408, 524].map((x) => (
            <line key={`v${x}`} x1={x} y1="0" x2={x} y2="300" />
          ))}
        </g>
        {/* Main roads */}
        <g stroke="rgba(237,237,237,0.16)" strokeWidth="6" strokeLinecap="round" fill="none">
          <line x1="0" y1="184" x2="560" y2="184" />
          <line x1="176" y1="0" x2="176" y2="300" />
          <path d="M0 40 L 560 250" />
        </g>
        <g stroke="#19191b" strokeWidth="2" strokeDasharray="6 8" fill="none">
          <line x1="0" y1="184" x2="560" y2="184" />
          <line x1="176" y1="0" x2="176" y2="300" />
        </g>

        {/* Street names */}
        <g
          fill="#85858b"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="8"
          letterSpacing="0.02em"
        >
          <text x="420" y="176">E 6th St</text>
          <text x="184" y="16">Congress Ave</text>
          <text x="304" y="206">Waller Park</text>
        </g>

        {/* Plotted leads */}
        {PINS.map((p) => (
          <g key={p.name}>
            <circle cx={p.x} cy={p.y} r="10" fill="rgba(237,237,237,0.06)" />
            <rect
              x={p.x - 4}
              y={p.y - 4}
              width="8"
              height="8"
              rx="2"
              fill={p.severity === "high" ? "#e5484d" : p.severity === "mid" ? "#a1a1a6" : "none"}
              stroke={p.severity === "low" ? "#85858b" : "none"}
              strokeWidth="1.5"
            />
          </g>
        ))}
      </svg>

      {/* Labels in HTML so they stay sharp and real */}
      {PINS.map((p) => (
        <div
          key={p.name}
          className="absolute hidden sm:block"
          style={{
            left: `${(p.x / 560) * 100}%`,
            top: `${(p.y / 300) * 100}%`,
            transform:
              p.side === "left"
                ? "translate(calc(-100% - 16px), -50%)"
                : "translate(16px, -50%)",
          }}
        >
          <div className="bg-bg-raised border border-line rounded-lg px-2 py-1 shadow-float whitespace-nowrap">
            <div className="text-meta text-fg">{p.name}</div>
            <div className="text-meta font-mono text-fg-muted">{p.verdict}</div>
          </div>
        </div>
      ))}

      <figcaption className="flex items-center justify-between gap-4 px-4 py-3 border-t border-line text-meta">
        <span className="font-mono text-fg-muted">Example results, Austin, TX</span>
        <span className="hidden sm:flex items-center gap-4 text-fg-muted">
          <span className="flex items-center gap-2"><StatusMarker severity="high" />None or broken</span>
          <span className="flex items-center gap-2"><StatusMarker severity="mid" />Dated or slow</span>
          <span className="flex items-center gap-2"><StatusMarker severity="low" />Fine</span>
        </span>
      </figcaption>
    </figure>
  );
}
