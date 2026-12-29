/** Marks for the apps a church can connect: decoration beside a written name. OBS uses its own picture. */

const SQUARES = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** The vMix grid. `brand` uses vMix's own colours (a logo, so it does not follow the theme). */
export function VmixMark({ size, brand = false }: { size: number; brand?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      {SQUARES.map((i) => (
        <rect
          key={i}
          x={1 + (i % 3) * 7.75}
          y={1 + Math.floor(i / 3) * 7.75}
          width="6.5"
          height="6.5"
          fill={brand ? (i === 6 ? "#F9A825" : "#3B82CB") : undefined}
        />
      ))}
    </svg>
  );
}

/** The MakeChurchEazy church, drawn in the current text colour. */
export function ChurchMark({ height }: { height: number }) {
  return (
    <svg viewBox="0 0 48 56" width={(height * 48) / 56} height={height} fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
      <path d="M24 2v18M18 8h12M2 38 24 20l22 18M8 34v20h9v-8a7 7 0 0 1 14 0v8h9V34" />
    </svg>
  );
}
