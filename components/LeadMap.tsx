"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Business } from "@/types";
import { STATUS_CONFIG, Severity } from "@/lib/websiteScorer";

interface LeadMapProps {
  businesses: Business[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Changes when a new search lands, so the map refits to the new results. */
  searchKey: string;
}

/** Same legend as StatusMarker, in map form. */
const MARKER_STYLE: Record<Severity, L.CircleMarkerOptions> = {
  high: { radius: 5, color: "#e5484d", fillColor: "#e5484d", fillOpacity: 0.9, weight: 1, dashArray: undefined },
  mid: { radius: 4, color: "#a1a1a6", fillColor: "#a1a1a6", fillOpacity: 0.85, weight: 1, dashArray: undefined },
  low: { radius: 4, color: "#85858b", fillColor: "#141415", fillOpacity: 1, weight: 1.5, dashArray: undefined },
  pending: {
    radius: 3.5,
    color: "#85858b",
    fillColor: "#141415",
    fillOpacity: 1,
    weight: 1,
    dashArray: "2 2",
  },
};

const SELECTED_STYLE: L.CircleMarkerOptions = { radius: 8, color: "#f5a524", weight: 2 };

/**
 * Leaflet 1.9.4's canvas renderer can leave a redraw frame queued that outlives it: a
 * synchronous redraw on moveend clears the stored frame id without cancelling the
 * frame, so removing the map (React's dev double mount, or a new search) cannot cancel
 * it, and it then draws to a context that was deleted. Skip redraws once it is gone.
 */
const SafeCanvas = L.Canvas.extend({
  _redraw(this: { _ctx?: CanvasRenderingContext2D }) {
    if (this._ctx) (L.Canvas.prototype as unknown as { _redraw: () => void })._redraw.call(this);
  },
}) as unknown as new (options?: L.RendererOptions) => L.Canvas;

interface MarkerEntry {
  marker: L.CircleMarker;
  severity: Severity;
  business: Business;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!
  );
}

function tooltipHtml(business: Business): string {
  const status = STATUS_CONFIG[business.websiteScore.status];
  return `<strong>${escapeHtml(business.name)}</strong><br><span>${escapeHtml(
    business.industry
  )} · ${escapeHtml(status.label)}</span>`;
}

/**
 * Leaflet map of the current results.
 *
 * Markers are canvas circle markers rather than DOM icons: a whole city can be several
 * thousand businesses, which DOM markers cannot pan smoothly. They are diffed, not
 * rebuilt, because audit results arrive every second or so and only restyle a few.
 * Tiles are the standard OpenStreetMap tiles, which need no key, darkened in CSS
 * (.lead-map) to sit in the graphite UI.
 */
export default function LeadMap({ businesses, selectedId, onSelect, searchKey }: LeadMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const rendererRef = useRef<L.Canvas | null>(null);
  const markersRef = useRef(new Map<string, MarkerEntry>());
  const fittedKeyRef = useRef<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const renderer = new SafeCanvas({ padding: 0.5 });
    const map = L.map(containerRef.current, {
      renderer,
      zoomControl: true,
      attributionControl: true,
    }).setView([30.2672, -97.7431], 12);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    layerRef.current = layer;
    rendererRef.current = renderer;
    mapRef.current = map;

    // The map sits in a container whose size settles after layout.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      // Remove markers while the canvas still exists. Leaflet may otherwise tear the
      // renderer down first, and each marker removal then queues a redraw of a canvas
      // that is gone (seen as a TypeError on React's dev-mode double mount).
      map.stop();
      layer.clearLayers();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      rendererRef.current = null;
      markersRef.current.clear();
      // A fresh map has not been fitted to anything yet.
      fittedKeyRef.current = null;
    };
  }, []);

  // Sync markers with the visible businesses.
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    const markers = markersRef.current;
    const located = businesses.filter(
      (b): b is Business & { lat: number; lng: number } =>
        typeof b.lat === "number" && typeof b.lng === "number"
    );
    const visible = new Set(located.map((b) => b.id));

    for (const [id, entry] of Array.from(markers)) {
      if (!visible.has(id)) {
        layer.removeLayer(entry.marker);
        markers.delete(id);
      }
    }

    for (const business of located) {
      const severity = STATUS_CONFIG[business.websiteScore.status].severity;
      const existing = markers.get(business.id);

      if (existing) {
        if (existing.business !== business) {
          existing.business = business;
          existing.marker.setTooltipContent(tooltipHtml(business));
        }
        if (existing.severity !== severity) {
          existing.severity = severity;
          if (business.id !== selectedRef.current) {
            existing.marker.setStyle(MARKER_STYLE[severity]);
          }
          // Hot leads stay drawn on top where markers overlap.
          if (severity === "high") existing.marker.bringToFront();
        }
        continue;
      }

      const marker = L.circleMarker([business.lat, business.lng], {
        ...MARKER_STYLE[severity],
        renderer: rendererRef.current ?? undefined,
      })
        .bindTooltip(tooltipHtml(business), {
          direction: "top",
          offset: [0, -6],
          className: "lead-tooltip",
        })
        .on("click", () => onSelectRef.current(business.id));
      marker.addTo(layer);
      if (business.id === selectedRef.current) marker.setStyle(SELECTED_STYLE).bringToFront();
      else if (severity === "high") marker.bringToFront();
      markers.set(business.id, { marker, severity, business });
    }

    // Fit once per search, not on every filter change, so filtering keeps the view.
    if (fittedKeyRef.current !== searchKey && located.length > 0) {
      fittedKeyRef.current = searchKey;
      const bounds = L.latLngBounds(located.map((b) => [b.lat, b.lng] as [number, number]));
      // Not animated: a map removed mid-zoom-animation (React's dev double mount) makes
      // Leaflet redraw a canvas that no longer exists.
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15, animate: false });
    }
  }, [businesses, searchKey]);

  // Highlight the selected business and bring it into view.
  useEffect(() => {
    const map = mapRef.current;
    const markers = markersRef.current;

    const previous = selectedRef.current && markers.get(selectedRef.current);
    if (previous) previous.marker.setStyle(MARKER_STYLE[previous.severity]);
    selectedRef.current = selectedId;

    const entry = selectedId ? markers.get(selectedId) : undefined;
    if (!map || !entry) return;

    entry.marker.setStyle(SELECTED_STYLE).bringToFront();
    if (!map.getBounds().contains(entry.marker.getLatLng())) {
      map.panTo(entry.marker.getLatLng());
    }
    // Only a change of selection moves the map; audit updates must not.
  }, [selectedId]);

  return (
    <div
      ref={containerRef}
      className="lead-map w-full h-full"
      role="region"
      aria-label="Map of leads"
    />
  );
}
