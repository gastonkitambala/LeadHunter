"use client";

import { ArrowUpRight, Search } from "lucide-react";
import { focusSearch, type NavLink } from "@/components/SiteNav";

export default function SiteFooter({ links }: { links: NavLink[] }) {
  return (
    <footer className="mt-auto border-t border-line bg-bg-deep">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-8 pt-16 sm:pt-20 pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-12">
          <div className="lg:col-span-6">
            <p className="font-display font-semibold text-fg text-[clamp(2rem,1.2rem+3.4vw,4rem)] leading-[1] tracking-[-0.035em] max-w-[14ch]">
              Pick a city. Someone on it needs a site.
            </p>
            <button
              type="button"
              onClick={focusSearch}
              className="btn-sweep mt-8 h-11 px-5 rounded-lg inline-flex items-center gap-2 text-body font-medium bg-accent text-accent-ink shadow-button"
            >
              <Search size={16} strokeWidth={2} />
              Search a city
            </button>
          </div>

          <nav aria-label="Footer" className="lg:col-span-2 lg:col-start-8">
            <h2 className="text-meta text-fg-muted mb-4">On this page</h2>
            <ul className="space-y-2.5">
              {links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className="nav-link text-caption text-fg-secondary hover:text-fg">
                    {l.label}
                  </a>
                </li>
              ))}
              <li>
                <a href="#top" className="nav-link text-caption text-fg-secondary hover:text-fg">
                  Back to top
                </a>
              </li>
            </ul>
          </nav>

          <div className="lg:col-span-3 lg:col-start-10">
            <h2 className="text-meta text-fg-muted mb-4">Where the data comes from</h2>
            <ul className="space-y-2.5 text-caption text-fg-secondary">
              <li>
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-ext inline-flex items-center gap-1 underline underline-offset-4 decoration-fg-muted/50 hover:decoration-fg hover:text-fg"
                >
                  Business data © OpenStreetMap contributors
                  <ArrowUpRight size={12} strokeWidth={2} aria-hidden="true" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
              <li>Websites fetched and audited by LeadHunter itself</li>
              <li>Contacted leads are saved in this browser only</li>
            </ul>
          </div>
        </div>

        {/* Drawn as SVG so the wordmark fills the content width exactly at every size */}
        <svg
          className="footer-mark mt-16 sm:mt-24 block w-full h-auto select-none"
          viewBox="0 0 1000 180"
          aria-hidden="true"
          focusable="false"
        >
          <text x="0" y="150" textLength="1000" lengthAdjust="spacingAndGlyphs">
            LeadHunter
          </text>
        </svg>
        <div className="mt-6 pt-6 border-t border-line flex flex-col sm:flex-row gap-2 justify-between text-meta text-fg-muted">
          <span>LeadHunter, a lead finder for web designers</span>
          <span>Built on open map data</span>
        </div>
      </div>
    </footer>
  );
}
