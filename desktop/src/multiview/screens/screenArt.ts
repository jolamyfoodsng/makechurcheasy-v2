/**
 * screenArt.ts — the decorative shapes of a Multi-View screen. They are drawn from their colour and size,
 * so a church can recolour and resize them like any other shape. Keep it free of React and app imports.
 */

const n = (value: number) => Number(value.toFixed(1));
const join = (points: Array<[number, number]>) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;

/** The same "random" numbers every time, so a torn edge never changes between the app and OBS. */
function steady(seed: number): () => number {
  let state = seed;
  return () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
}

/** A twinkle with four long points and four short ones. */
export function starPath(width: number, height: number): string {
  const reach = [1, 0.13, 0.52, 0.13];
  return join(Array.from({ length: 16 }, (_, index) => {
    const turn = (index / 16) * Math.PI * 2 - Math.PI / 2, far = reach[index % 4];
    return [width / 2 * (1 + Math.cos(turn) * far), height / 2 * (1 + Math.sin(turn) * far)];
  }));
}

/** A hand-cut asterisk: seven arms, wider at the end. */
export function burstPath(width: number, height: number): string {
  return Array.from({ length: 7 }, (_, arm) => {
    const turn = (arm / 7) * Math.PI * 2 - Math.PI / 2 + 0.06;
    const at = (along: number, across: number): [number, number] => [
      width / 2 * (1 + Math.cos(turn) * along - Math.sin(turn) * across), height / 2 * (1 + Math.sin(turn) * along + Math.cos(turn) * across),
    ];
    return join([at(-0.05, -0.1), at(0.97, -0.17), at(0.97, 0.17), at(-0.05, 0.1)]);
  }).join("");
}

/** Two brush strokes that sweep up from the left. */
export function swooshPath(width: number, height: number): string {
  const p = (x: number, y: number) => `${n(x * width)} ${n(y * height)}`;
  return `M${p(0, 0.55)}C${p(0.12, 0.42)} ${p(0.22, 0.2)} ${p(0.3, 0)}L${p(0.53, 0)}C${p(0.38, 0.35)} ${p(0.2, 0.75)} ${p(0, 0.92)}Z`
    + `M${p(0.15, 1)}C${p(0.28, 0.62)} ${p(0.55, 0.18)} ${p(0.79, 0)}L${p(1, 0)}C${p(0.65, 0.2)} ${p(0.34, 0.62)} ${p(0.2, 1)}Z`;
}

/** Paper torn along the top: its outline, and the thin white fibres that show along the tear. */
export function tornPaths(width: number, height: number): { outline: string; fibres: string } {
  const random = steady(4711);
  const deep = Math.min(64, height * 0.3);
  const outer: Array<[number, number]> = [], inner: Array<[number, number]> = [];
  let drop = 10;
  for (let x = 0; x <= width + 9; x += 9) {
    const at = Math.min(x, width);
    const wave = 0.5 + 0.28 * Math.sin(at / 131) + 0.2 * Math.sin(at / 57 + 2);
    const y = Math.max(0, deep * 0.72 * wave + (random() - 0.5) * 8);
    drop = Math.min(20, Math.max(5, drop + (random() - 0.5) * 7));
    outer.push([at, y]);
    inner.push([at, y + drop]);
    if (at === width) break;
  }
  return { outline: join([...outer, [width, height], [0, height]]), fibres: join([...outer, ...inner.reverse()]) };
}

/** Printed dots that grow towards the bottom right corner, and run together there. */
export function dotsPath(width: number, height: number): string {
  const step = 17, short = Math.min(width, height);
  let path = "";
  for (let row = 0, y = 0; y <= height + step; row += 1, y += step / 2) {
    for (let x = row % 2 ? step / 2 : 0; x <= width + step; x += step) {
      const away = Math.hypot(width - x, height - y) / short;
      const r = step * 0.56 * Math.min(1, 1.04 - away * 1.04);
      if (r < 0.9) continue;
      const size = n(r);
      path += `M${n(x - r)} ${n(y)}a${size} ${size} 0 1 0 ${n(r * 2)} 0a${size} ${size} 0 1 0 ${n(-r * 2)} 0`;
    }
  }
  return path;
}

/** A box that leans to the right, the same way at any length. */
export function slantPath(width: number, height: number): string {
  const lean = Math.min(width * 0.96, height * 0.17);
  return join([[lean, 0], [width, 0], [width - lean, height], [0, height]]);
}

/** A band that starts as a point at the bottom left and sweeps out to the top right. */
export function ribbonPath(width: number, height: number): string {
  const p = (x: number, y: number) => `${n(x * width)} ${n(y * height)}`;
  return `M${p(0, 1)}C${p(0.2, 0.62)} ${p(0.4, 0.2)} ${p(0.64, 0)}L${p(1, 0)}L${p(1, 0.42)}C${p(0.72, 0.2)} ${p(0.34, 0.46)} ${p(0, 1)}Z`;
}
