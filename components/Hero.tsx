import type { ReactNode } from "react";
import clsx from "clsx";
import HeroSurvey from "@/components/HeroSurvey";

const STEPS = [
  {
    title: "Map a city",
    desc: "Every bakery, barber, plumber and dentist OpenStreetMap knows about, plotted on one map.",
  },
  {
    title: "Audit each site",
    desc: "Speed, phone layout, HTTPS and dated tech are checked, then ranked worst first.",
  },
  {
    title: "Send the pitch",
    desc: "Outreach written from what the audit found on that business's own site.",
  },
];

/** The headline. Its period is the map's hot-lead marker, so type and map share one key. */
function Headline({ compact }: { compact: boolean }) {
  return (
    <h1
      className={clsx(
        "font-display font-semibold text-fg",
        compact ? "hero-title-compact" : "hero-title"
      )}
    >
      <span className="rise">
        <span style={{ ["--i" as string]: 0 }}>Your next client</span>
      </span>
      <span className="rise">
        <span style={{ ["--i" as string]: 1 }}>
          has no website
          <span className="sr-only">.</span>
          <span aria-hidden="true" className="hero-dot" />
        </span>
      </span>
    </h1>
  );
}

export default function Hero({
  compact,
  search,
}: {
  /** After a search: headline and search only, so results start high on the page. */
  compact: boolean;
  search: ReactNode;
}) {
  if (compact) {
    return (
      <section id="search" className="space-y-6 scroll-mt-20" aria-label="Search">
        <Headline compact />
        <div className="bg-bg-card border border-line rounded-2xl p-5 max-w-3xl">{search}</div>
      </section>
    );
  }

  return (
    <section id="search" className="scroll-mt-20" aria-label="Search">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-10 lg:gap-y-12">
        <div className="lg:col-span-6 lg:pt-6 lg:pb-14 flex flex-col">
          <Headline compact={false} />

          <p className="hero-fade mt-6 sm:mt-8 max-w-[34rem] text-[16px] sm:text-[17px] leading-[1.55] text-fg-secondary" style={{ ["--i" as string]: 3 }}>
            LeadHunter maps every business in a city, audits each website it finds, and ranks
            the ones that need a web designer most. Then it writes the first email for you.
          </p>

          <div className="hero-fade mt-8 lg:mt-auto bg-bg-card border border-line rounded-2xl p-5 shadow-highlight" style={{ ["--i" as string]: 4 }}>
            {search}
          </div>
          <p className="hero-fade mt-3 lg:mb-0 text-meta text-fg-muted" style={{ ["--i" as string]: 5 }}>
            No account or API key. Business data from OpenStreetMap.
          </p>
        </div>

        <div className="lg:col-span-6 xl:col-start-7 survey-reveal -mx-4 sm:mx-0">
          <div className="px-4 sm:px-0">
            <HeroSurvey />
          </div>
        </div>

        <ol id="how" className="lg:col-span-12 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8 pt-8 border-t border-line scroll-mt-20" aria-label="How it works">
          {STEPS.map((step, i) => (
            <li key={step.title} className="hero-fade flex gap-4" style={{ ["--i" as string]: 6 + i }}>
              <span className="font-mono text-meta text-accent pt-[3px] tabular-nums" aria-hidden="true">
                0{i + 1}
              </span>
              <div className="space-y-1.5">
                <h2 className="text-[15px] leading-5 font-medium text-fg">{step.title}</h2>
                <p className="text-caption text-fg-secondary max-w-[22rem]">{step.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
