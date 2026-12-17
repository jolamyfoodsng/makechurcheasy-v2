/**
 * A laptop drawn in CSS around a real screenshot of the app. Decorative only (hidden from
 * assistive tech). Used on the dashboard home and the Devices page.
 */
export function StudioLaptop({ className = "" }: { className?: string }) {
  return (
    <div className={`relative ${className}`} aria-hidden="true">
      <div className="relative [transform:perspective(1100px)_rotateY(-16deg)_rotateX(5deg)_rotateZ(-3deg)]">
        <div className="rounded-t-xl border border-slate-700 bg-slate-900 p-[3%] shadow-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/homepage/new-landing/hero-poster.jpg" alt="" loading="lazy" className="aspect-video w-full rounded-sm object-cover" />
        </div>
        <div className="mx-[-4%] h-3 rounded-b-xl bg-gradient-to-b from-slate-300 to-slate-400 shadow-lg" />
      </div>
    </div>
  );
}

/** Laptop plus wave lines for the right side of a hero card. Decorative; shown from the lg breakpoint up. */
export function HeroLaptop() {
  return (
    <div className="pointer-events-none absolute right-10 top-1/2 hidden w-[240px] -translate-y-1/2 lg:block xl:w-[270px]" aria-hidden="true">
      <svg className="absolute -left-24 top-1/2 h-48 w-[140%] -translate-y-1/2 text-brand-blue/20" viewBox="0 0 600 200" fill="none">
        <path d="M0 150C120 150 160 40 300 60s200 80 300-10" stroke="currentColor" strokeWidth="1.5" />
        <path d="M0 175C130 170 180 70 310 85s190 70 290 0" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <StudioLaptop />
    </div>
  );
}
