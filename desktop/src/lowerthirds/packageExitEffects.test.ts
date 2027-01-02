import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type Step = { sel: string; fx?: string; from?: object; to?: object; at: number; d?: number };
type Call = { how: "to" | "fromTo" | "set"; vars: Record<string, unknown>; at: number };
type Runtime = { effects: string[]; buildOut: (steps: Step[], root: unknown, tl: unknown) => void };

const file = resolve(dirname(fileURLToPath(import.meta.url)), "../../public/kinetic/mce-graphic-packages.js");

function loadRuntime(): Runtime {
  const win: Record<string, unknown> = { MCEKinetic: {}, gsap: {} };
  new Function("window", "gsap", readFileSync(file, "utf8"))(win, win.gsap);
  return (win.MCEKinetic as { packages: Runtime }).packages;
}

function exit(step: Step): Call {
  const calls: Call[] = [];
  const tl = {
    to: (_e: unknown, vars: Call["vars"], at: number) => calls.push({ how: "to", vars, at }),
    set: (_e: unknown, vars: Call["vars"], at: number) => calls.push({ how: "set", vars, at }),
    fromTo: (_e: unknown, _from: unknown, vars: Call["vars"], at: number) => calls.push({ how: "fromTo", vars, at }),
  };
  loadRuntime().buildOut([step], { querySelectorAll: () => [{ getTotalLength: () => 100 }] }, tl);
  expect(calls).toHaveLength(1);
  return calls[0];
}

describe('uploaded graphics: effects named in "out"', () => {
  it.each(loadRuntime().effects)("%s never touches the graphic before the exit plays", (fx) => {
    const call = exit({ sel: ".b", fx, at: 0 });
    // A plain "to" waits for its turn; a "fromTo" draws its start at once unless told not to.
    if (call.how === "fromTo") expect(call.vars.immediateRender).toBe(false);
    else expect(call.how).toBe("to");
  });

  it("plays them as an exit", () => {
    expect(exit({ sel: ".b", fx: "fade", at: 0.2 })).toMatchObject({ how: "to", vars: { opacity: 0 }, at: 0.2 });
    expect(exit({ sel: ".b", fx: "wipeL", at: 0 }).vars.clipPath).toBe("inset(0% 0% 0% 100%)");
    expect(exit({ sel: ".b", fx: "draw", at: 0 }).vars.strokeDashoffset).toBe(100);
  });

  it("keeps from/to steps, without drawing their start early", () => {
    expect(exit({ sel: ".b", from: { x: 0 }, to: { x: 50 }, at: 0 })).toMatchObject({ how: "fromTo", vars: { x: 50, immediateRender: false } });
    expect(exit({ sel: ".b", to: { opacity: 0 }, at: 0, d: 0.3 })).toMatchObject({ how: "to", vars: { opacity: 0, duration: 0.3 } });
  });
});
