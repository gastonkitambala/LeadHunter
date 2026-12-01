"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Copy, Check, RefreshCw } from "lucide-react";
import { Business } from "@/types";
import { generatePitch } from "@/lib/pitchGenerator";
import { STATUS_CONFIG } from "@/lib/websiteScorer";
import StatusMarker from "@/components/StatusMarker";
import clsx from "clsx";

interface PitchModalProps {
  business: Business;
  onClose: () => void;
}

const ICON = { size: 16, strokeWidth: 1.5 } as const;

export default function PitchModal({ business, onClose }: PitchModalProps) {
  const [pitch, setPitch] = useState(() => generatePitch(business));
  const [copied, setCopied] = useState(false);
  const status = STATUS_CONFIG[business.websiteScore.status];

  const regenerate = () => setPitch(generatePitch(business));

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(pitch);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Portalled to <body>: the results section animates in with a transform, which
  // would otherwise become the containing block for this fixed overlay.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="absolute inset-0 bg-black/60 animate-fade pointer-events-none" />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pitch-title"
        className="relative w-full max-w-lg bg-bg-card border border-line rounded-2xl shadow-float animate-enter overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4">
          <div className="min-w-0">
            <h3 id="pitch-title" className="text-[15px] leading-5 font-medium text-fg">
              Cold pitch
            </h3>
            <p className="text-caption text-fg-secondary truncate">{business.name}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-2 -m-1 rounded-lg text-fg-muted hover:text-fg hover:bg-bg-raised transition-colors duration-150 ease-out"
          >
            <X {...ICON} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-5 pb-4 text-meta font-mono text-fg-muted">
          <span>{business.industry}</span>
          <span>·</span>
          <span>{business.city}</span>
          <span>·</span>
          <span className="flex items-center gap-2 text-fg-secondary">
            <StatusMarker severity={status.severity} />
            {status.label}
          </span>
          {business.rating !== undefined && (
            <>
              <span>·</span>
              <span>{business.rating.toFixed(1)} rating</span>
            </>
          )}
        </div>

        <div className="px-5">
          <textarea
            value={pitch}
            onChange={(e) => setPitch(e.target.value)}
            aria-label="Pitch text"
            className={clsx(
              "w-full h-60 bg-bg-base border border-line rounded-lg p-4",
              "text-body leading-[22px] text-fg resize-none",
              "hover:border-line-strong focus:outline-none focus:border-accent/60",
              "transition-colors duration-150 ease-out"
            )}
          />
          <p className="mt-2 text-meta text-fg-muted">
            Fill in the [brackets] before sending
          </p>
        </div>

        <div className="flex gap-2 p-5">
          <button
            onClick={regenerate}
            className={clsx(
              "h-10 px-4 flex items-center gap-2 rounded-lg",
              "text-body text-fg-secondary bg-bg-raised border border-line",
              "hover:text-fg hover:border-line-strong transition-colors duration-150 ease-out"
            )}
          >
            <RefreshCw {...ICON} />
            Regenerate
          </button>

          <button
            onClick={copyToClipboard}
            className={clsx(
              "flex-1 h-10 flex items-center justify-center gap-2 rounded-lg",
              "text-body font-medium bg-accent text-accent-ink shadow-button",
              "hover:bg-accent-hover active:scale-[0.98]",
              "transition-[background-color,transform] duration-150 ease-out"
            )}
          >
            {copied ? <Check {...ICON} /> : <Copy {...ICON} />}
            {copied ? "Copied" : "Copy pitch"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
