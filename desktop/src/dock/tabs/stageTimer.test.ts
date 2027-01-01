import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLayoutCountdown } from "../../countdowns/countdownDefaults";
import { COUNTDOWN_PRESETS } from "../../countdowns/layouts/presets";
import { attachLayoutMode } from "../../countdowns/layoutMode";
import { createDefaultCountdown } from "../../countdowns/countdownDefaults";
import {
  STAGE_TIMER_ID, applyTimerChoices, bottomTextOf, changeTimerChoices, formatTimer, parseTimer, readLiveTimer, showsMessage, timerPhase, writeLiveTimer,
} from "./stageTimer";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

describe("reading and writing times", () => {
  it.each([[300, "05:00"], [0, "00:00"], [-1, "-00:01"], [-32, "-00:32"], [3725, "01:02:05"], [-3601, "-01:00:01"]])("%s shows as %s", (s, text) => {
    expect(formatTimer(s)).toBe(text);
  });
  it.each([["5:30", 330], ["05:00", 300], ["5", 300], ["1:00:00", 3600], [" 0:45 ", 45]])("%s is %s seconds", (text, s) => {
    expect(parseTimer(text)).toBe(s);
  });
  it.each(["", "abc", "0:00", "-5", "5:", "1:2:3:4", "99:00:00"])("refuses %j", (text) => {
    expect(parseTimer(text)).toBeNull();
  });
});

describe("timerPhase", () => {
  const base = { live: true, running: true, remaining: 100, durationSeconds: 300, overtime: true };
  it("names every state", () => {
    expect(timerPhase({ ...base, live: false })).toBe("idle");
    expect(timerPhase(base)).toBe("running");
    expect(timerPhase({ ...base, remaining: 0 })).toBe("running");
    expect(timerPhase({ ...base, remaining: -1 })).toBe("overtime");
    expect(timerPhase({ ...base, running: false })).toBe("paused");
    expect(timerPhase({ ...base, running: false, remaining: -5 })).toBe("paused");
    expect(timerPhase({ ...base, running: false, remaining: 300 })).toBe("ready");
    expect(timerPhase({ ...base, running: false, remaining: 0, overtime: false })).toBe("finished");
  });
});

describe("choices kept in the Dock", () => {
  const saved = { ...createLayoutCountdown("stage-timer", "mine"), updatedAt: "v1" };

  it("counts overtime by default only on the stage timer", () => {
    expect(applyTimerChoices(saved, undefined).overtime).toBe(false);
    expect(applyTimerChoices({ ...saved, id: STAGE_TIMER_ID }, undefined).overtime).toBe(true);
  });

  it("keeps the time and scene until the timer is saved again in the app; overtime stays", () => {
    let all = changeTimerChoices({}, saved, { durationSeconds: 3600 });
    all = changeTimerChoices(all, saved, { overtime: true, autoSwitch: { autoSwitchEnabled: true, autoSwitchScene: "Main" } });
    const now = applyTimerChoices(saved, all.mine);
    expect(now.timer).toMatchObject({ durationSeconds: 3600, showHours: true });
    expect(now.obs.autoSwitchScene).toBe("Main");
    const resaved = applyTimerChoices({ ...saved, updatedAt: "v2" }, all.mine);
    expect(resaved.timer.durationSeconds).toBe(300);
    expect(resaved.obs.autoSwitchScene).toBeUndefined();
    expect(resaved.overtime).toBe(true);
  });

  it("keeps ready-made timers' choices although they are rebuilt on every open", () => {
    const first = { ...saved, id: STAGE_TIMER_ID, updatedAt: "today" };
    const all = changeTimerChoices({}, first, { durationSeconds: 600 });
    expect(applyTimerChoices({ ...first, updatedAt: "tomorrow" }, all[STAGE_TIMER_ID]).timer.durationSeconds).toBe(600);
  });
});

describe("the bottom text", () => {
  const output = (cd: Parameters<typeof attachLayoutMode>[0]["config"]) => attachLayoutMode({ config: cd, baseUrl: "", timestamp: 0 }).layoutMode!;

  it("is offered only when the design draws one", () => {
    expect(bottomTextOf(createLayoutCountdown("brush-circle", "a"))).toBe("Minutes");
    expect(bottomTextOf(createLayoutCountdown("ring-blue", "a"))).toBe("");
    expect(bottomTextOf(createLayoutCountdown("flip-clock", "a"))).toBeNull();
    const classic = createDefaultCountdown("minimal", "a");
    expect(bottomTextOf({ ...classic, message: { text: "Hi", color: "#fff", position: "above" } })).toBeNull();
    expect(bottomTextOf({ ...classic, message: { text: "Hi", color: "#fff", position: "below" } })).toBe("Hi");
  });

  it("reaches the output, and can be emptied", () => {
    const cd = createLayoutCountdown("brush-circle", "a");
    let all = changeTimerChoices({}, cd, { bottomText: "See you soon", title: "Doors open" });
    expect(output(applyTimerChoices(cd, all.a))).toMatchObject({ subtitle: "See you soon", title: "Doors open" });
    all = changeTimerChoices(all, cd, { bottomText: "" });
    expect(output(applyTimerChoices(cd, all.a))).toMatchObject({ subtitle: "", title: "Doors open" });
  });

  it("fills the speaker line only once something is typed", () => {
    const cd = createLayoutCountdown("stage-timer", "a");
    expect(bottomTextOf(cd)).toBe("");
    expect(JSON.stringify(output(applyTimerChoices(cd, undefined)).layout)).toContain("{speaker}");
    const all = changeTimerChoices({}, cd, { bottomText: "Pastor John" });
    const typed = applyTimerChoices(cd, all.a);
    expect(bottomTextOf(typed)).toBe("Pastor John");
    expect(output(typed).subtitle).toBe("Pastor John");
    expect(JSON.stringify(output(typed).layout)).toContain("{subtitle}");
    expect(typed.layout).toBe(applyTimerChoices(cd, all.a).layout);
  });

  it("is the message of a classic countdown", () => {
    const cd = createDefaultCountdown("minimal", "a");
    const typed = applyTimerChoices(cd, changeTimerChoices({}, cd, { bottomText: "Welcome" }).a);
    expect(typed.message).toMatchObject({ text: "Welcome", position: "below" });
  });
});

describe("the timer on screen after a reload", () => {
  const HOUR = 3600_000;
  it("comes back, but not from an earlier service", () => {
    expect(readLiveTimer()).toBeNull();
    writeLiveTimer({ id: "a", remaining: 300, running: true, savedAt: 0 });
    expect(readLiveTimer(HOUR)?.id).toBe("a");
    expect(readLiveTimer(20 * HOUR)).toBeNull();
    writeLiveTimer({ id: "a", remaining: 300, running: false, savedAt: 0 });
    expect(readLiveTimer(20 * HOUR)?.id).toBe("a");
    expect(readLiveTimer(30 * HOUR)).toBeNull();
  });
});

describe("the Message section", () => {
  it("is hidden on every ready-made design, which has no place for the line", () => {
    expect(COUNTDOWN_PRESETS.filter((p) => showsMessage(createLayoutCountdown(p.id, p.id))).map((p) => p.id)).toEqual([]);
  });
  it("stays on classic countdowns and on designs with a message layer", () => {
    expect(showsMessage(createDefaultCountdown("minimal", "a"))).toBe(true);
    const cd = createLayoutCountdown("segment-coral", "x");
    const line = { ...cd.layout!.layers.find((l) => l.type === "text")!, content: "{message}", hidden: false };
    expect(showsMessage({ ...cd, layout: { ...cd.layout!, layers: [line] } })).toBe(true);
  });
});
