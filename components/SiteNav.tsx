"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { LogoMark } from "./LogoMark";
import clsx from "clsx";

export interface NavLink {
  href: string;
  label: string;
}

/** Scrolls to the search panel and puts the caret in the city field. */
export function focusSearch() {
  const input = document.getElementById("city") as HTMLInputElement | null;
  document.getElementById("search")?.scrollIntoView({ behavior: "smooth", block: "start" });
  input?.focus({ preventScroll: true });
}

export default function SiteNav({ links }: { links: NavLink[] }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  // While the phone menu is open: Escape closes it, Tab stays inside, the page doesn't scroll.
  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const focusables = () =>
      Array.from(menu?.querySelectorAll<HTMLElement>("a, button") ?? []);
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      } else if (e.key === "Tab") {
        const items = [buttonRef.current!, ...focusables()];
        const at = items.indexOf(document.activeElement as HTMLElement);
        const next = (at + (e.shiftKey ? -1 : 1) + items.length) % items.length;
        e.preventDefault();
        items[next]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, close]);

  const findLeads = () => {
    close(false);
    focusSearch();
  };

  return (
    <>
    <header className="sticky top-0 z-50 bg-bg-base/85 backdrop-blur-md border-b border-line">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[60] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-bg-raised focus:text-fg"
      >
        Skip to content
      </a>
      <nav
        aria-label="Main"
        className="max-w-[1600px] mx-auto h-14 px-4 sm:px-8 flex items-center gap-6"
      >
        <a href="#top" className="wordmark flex items-center gap-2 -ml-1 px-1 h-9 rounded-md">
          <LogoMark size={20} className="wordmark-icon" />
          <span className="font-display text-base font-semibold tracking-[-0.02em] text-fg">LeadHunter</span>
        </a>

        <ul className="hidden md:flex items-center gap-6 ml-4">
          {links.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="nav-link text-caption text-fg-secondary hover:text-fg">
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={findLeads}
            className="btn-sweep hidden sm:flex h-9 px-4 rounded-lg items-center gap-2 text-caption font-medium bg-accent text-accent-ink shadow-button"
          >
            <Search size={14} strokeWidth={2} />
            Find leads
          </button>
          <button
            ref={buttonRef}
            type="button"
            onClick={() => (open ? close(false) : setOpen(true))}
            aria-expanded={open}
            aria-controls="site-menu"
            className="md:hidden h-9 px-3 rounded-lg border border-line text-caption text-fg flex items-center gap-2"
          >
            <span className={clsx("menu-icon", open && "is-open")} aria-hidden="true">
              <span />
              <span />
            </span>
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </nav>
    </header>

      {/* Outside the header: its backdrop-filter would make it the box a fixed child sizes to */}
      <div
        id="site-menu"
        ref={menuRef}
        hidden={!open}
        className={clsx(
          "site-menu md:hidden fixed z-40 inset-x-0 top-14 bottom-0 bg-bg-base border-t border-line px-4 pt-8 pb-10 flex-col",
          open ? "flex" : "hidden"
        )}
      >
        <ul className="space-y-1">
          {links.map((l, i) => (
            <li key={l.href} className="menu-item" style={{ ["--i" as string]: i }}>
              <a
                href={l.href}
                onClick={() => close(false)}
                className="block py-3 font-display font-semibold text-[40px] leading-none tracking-[-0.03em] text-fg"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={findLeads}
          className="btn-sweep menu-item mt-auto h-12 rounded-xl flex items-center justify-center gap-2 text-body font-medium bg-accent text-accent-ink shadow-button"
          style={{ ["--i" as string]: links.length }}
        >
          <Search size={16} strokeWidth={2} />
          Find leads in a city
        </button>
      </div>
    </>
  );
}
