/**
 * dial.ts — the ring and the circle of ticks that countdown designs draw as the time runs out.
 *
 * Drawn as SVG on a box layer (`style.dial`). The overlay only learns the time in whole seconds,
 * so rather than redraw on every frame the dial is handed where it will be at the END of the
 * second and lets the browser run the last stretch itself: one linear transition for a ring, one
 * short shrink for a tick. Between ticks of the clock the page does nothing.
 */
import type { DialStyle } from "./types";

const SVG_NS = "http://www.w3.org/2000/svg";

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

/**
 * Dash offset (the path is 100 long) that leaves `remaining` of a ring showing.
 * "cw": a gap opens just after 12 o'clock and the arc keeps its end at 12.
 * "ccw": the arc keeps its start at 12 and its far end is pulled back.
 */
export function ringOffset(remaining: number, direction: "cw" | "ccw" = "cw"): number {
  const gap = 100 * (1 - clamp01(remaining));
  return direction === "ccw" ? gap : -gap;
}

/**
 * The order ticks go out in, as a rank from 1 (first to go) to `count` (last).
 * The tick at 12 o'clock outlasts the rest, so the dial always ends on it.
 */
export function tickRank(index: number, count: number, direction: "cw" | "ccw" = "cw"): number {
  if (index <= 0) return count;
  return direction === "ccw" ? count - index : index;
}

/** The tick that has the given rank (the inverse of tickRank). */
export function tickIndexForRank(rank: number, count: number, direction: "cw" | "ccw" = "cw"): number {
  if (rank >= count) return 0;
  return direction === "ccw" ? count - rank : rank;
}

/** How many ticks have gone out once `elapsed` (0-1) of the timer is used up. */
export function ticksGone(elapsed: number, count: number): number {
  return Math.min(count, Math.max(0, Math.floor(clamp01(elapsed) * count + 1e-6)));
}

export interface DialHandle {
  /**
   * @param elapsed share of the timer used up right now (0-1)
   * @param step    how much of it one more second uses up
   * @param paused  held: settle where we are rather than run on
   * @param animate false for thumbnails and viewers who asked for less motion: jump, don't glide
   */
  update(elapsed: number, step: number, paused: boolean, animate: boolean): void;
}

function svgEl<K extends keyof SVGElementTagNameMap>(doc: Document, tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function newSvg(doc: Document): SVGSVGElement {
  const svg = svgEl(doc, "svg", {
    viewBox: "0 0 100 100",
    width: "100%",
    height: "100%",
    preserveAspectRatio: "xMidYMid meet",
  });
  svg.style.display = "block";
  svg.style.overflow = "visible";
  return svg;
}

function ring(doc: Document, style: DialStyle, host: HTMLElement): DialHandle {
  const direction = style.direction ?? "cw";
  const stroke = Math.min(49, Math.max(1, style.thickness ?? 19));
  const r = 50 - stroke / 2;
  const svg = newSvg(doc);
  if (style.trackColor) {
    svg.appendChild(svgEl(doc, "circle", { cx: "50", cy: "50", r: String(r), fill: "none", stroke: style.trackColor, "stroke-width": String(stroke) }));
  }
  // Starts at 3 o'clock by default; the turn puts the start of the path at 12.
  const arc = svgEl(doc, "circle", {
    cx: "50", cy: "50", r: String(r), fill: "none", stroke: style.color, "stroke-width": String(stroke),
    pathLength: "100", "stroke-dasharray": "100 100", transform: "rotate(-90 50 50)",
  });
  svg.appendChild(arc);
  host.appendChild(svg);

  let shown: number | null = null;
  const set = (offset: number, transition: string) => {
    arc.style.transition = transition;
    arc.style.strokeDashoffset = String(+offset.toFixed(3));
  };

  return {
    update(elapsed, step, paused, animate) {
      const now = 1 - clamp01(elapsed);
      const target = paused || !animate ? now : Math.max(0, now - Math.max(0, step));
      if (shown === null) {
        // First draw: sit where the display says, then run to the end of the second.
        set(ringOffset(now, direction), "none");
        shown = now;
        if (target !== now) {
          void arc.getBoundingClientRect();
          set(ringOffset(target, direction), "stroke-dashoffset 1000ms linear");
          shown = target;
        }
        return;
      }
      if (target === shown) return;
      shown = target;
      // Held: ease to a stop. Running: a straight run, so it never looks like it hesitates.
      set(ringOffset(target, direction), !animate ? "none" : paused ? "stroke-dashoffset 250ms ease-out" : "stroke-dashoffset 1000ms linear");
    },
  };
}

function ticks(doc: Document, style: DialStyle, host: HTMLElement): DialHandle {
  const count = Math.min(240, Math.max(4, Math.round(style.count ?? 60)));
  const direction = style.direction ?? "cw";
  const width = Math.max(0.2, style.thickness ?? 2);
  const length = Math.min(48, Math.max(2, style.length ?? 19));
  const hold = Math.max(0, style.holdMs ?? 330);
  const fade = Math.max(1, style.fadeMs ?? 570);
  const cap = style.round ? width / 2 : 0;
  const svg = newSvg(doc);
  const lines: SVGLineElement[] = [];
  for (let i = 0; i < count; i++) {
    const g = svgEl(doc, "g", { transform: `rotate(${+((i * 360) / count).toFixed(3)} 50 50)` });
    const line = svgEl(doc, "line", {
      x1: "50", x2: "50", y1: String(+cap.toFixed(3)), y2: String(+(cap + length).toFixed(3)),
      stroke: style.color, "stroke-width": String(width), "stroke-linecap": style.round ? "round" : "butt",
    });
    // A tick shrinks towards the rim, which is where it is anchored.
    line.style.transformBox = "fill-box";
    line.style.transformOrigin = "50% 0%";
    g.appendChild(line);
    svg.appendChild(g);
    lines.push(line);
  }
  host.appendChild(svg);

  const gone = `scale(${style.taper ? 0.35 : 1}, 0)`;
  const lineForRank = (rank: number) => lines[tickIndexForRank(rank, count, direction)];
  let done = -1;

  return {
    update(elapsed, step, paused, animate) {
      const nowGone = ticksGone(elapsed, count);
      const targetGone = paused || !animate ? nowGone : ticksGone(Math.min(1, elapsed + Math.max(0, step)), count);
      if (done < 0) {
        for (let rank = 1; rank <= count; rank++) {
          const line = lineForRank(rank);
          line.style.transition = "none";
          line.style.transform = rank <= nowGone ? gone : "";
        }
        done = nowGone;
        if (targetGone > done) void svg.getBoundingClientRect();
      } else if (targetGone < done) {
        // The timer went back (a reset or a nudge): bring the ticks back at once.
        for (let rank = targetGone + 1; rank <= done; rank++) {
          const line = lineForRank(rank);
          line.style.transition = "none";
          line.style.transform = "";
        }
        done = targetGone;
        return;
      }
      for (let rank = done + 1, k = 0; rank <= targetGone; rank++, k++) {
        const line = lineForRank(rank);
        // Several ticks in one second leave one after the other, not all at once.
        line.style.transition = `transform ${fade}ms ease-in ${Math.round(hold + k * fade * 0.9)}ms`;
        line.style.transform = gone;
      }
      done = Math.max(done, targetGone);
    },
  };
}

/** Builds the dial into `host` (a box layer's element) and returns the handle that moves it. */
export function createDial(doc: Document, style: DialStyle, host: HTMLElement): DialHandle {
  return style.kind === "ticks" ? ticks(doc, style, host) : ring(doc, style, host);
}
