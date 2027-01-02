import { describe, expect, it } from "vitest";
import { dotsPath, tornPaths } from "./screenArt";
import { startingWords, templateFields } from "./screenFields";
import { liveItems } from "./screenLook";
import { screenPlan, startingItems } from "./screenModel";
import { clockEnd, countdownText, countdownWords, idleFrames } from "./screenMotion";

const length = { mode: "length" as const, minutes: 5, at: "09:00" };

describe("countdowns", () => {
  it("waits at its full length, counts down and stops at zero", () => {
    expect(countdownWords(length, undefined, 0)).toBe("05:00");
    expect(countdownWords(length, 61_000, 0)).toBe("01:01");
    expect(countdownWords(length, 0, 9000)).toBe("00:00");
    expect(countdownWords({ ...length, done: "Welcome" }, 0, 9000)).toBe("Welcome");
    expect(countdownText(3_725_000)).toBe("1:02:05");
  });

  it("counts to a time of day, and to tomorrow's once today's is long gone", () => {
    const at = (hours: number, minutes: number) => new Date(2027, 0, 3, hours, minutes).getTime();
    expect(countdownWords({ ...length, mode: "clock" }, undefined, at(8, 50))).toBe("10:00");
    expect(clockEnd("09:00", at(9, 20))).toBe(at(9, 0));
    expect(clockEnd("09:00", at(20, 0))).toBe(new Date(2027, 0, 4, 9, 0).getTime());
  });
});

describe("gentle movement", () => {
  it.each(["float", "drift", "pulse", "sway", "spin"] as const)("%s ends where it began, and never stops", (kind) => {
    const { frames, options } = idleFrames({ kind, seconds: 6, amount: 20 });
    const numbers = (frame: Keyframe) => Number(/-?[\d.]+/.exec(String(frame.transform))![0]);
    expect((numbers(frames[frames.length - 1]) - numbers(frames[0])) % 360).toBeCloseTo(0);
    expect(options).toMatchObject({ duration: 6000, iterations: Infinity });
  });
});

describe("templates that move", () => {
  const ids = ["service-countdown", "this-week", "live-questions", "sermon-point", "hymn", "giving", "giving-card"] as const;

  it.each(ids)("%s is not still", (id) => {
    const live = liveItems(startingItems(id));
    expect(live.some((item) => item.idle)).toBe(true);
    expect(live.some((item) => item.enter)).toBe(true);
  });

  it("shows two cameras for live questions, and none needs more than Basic", () => {
    expect(startingItems("live-questions").filter((item) => item.kind === "camera")).toHaveLength(2);
    for (const id of ids) expect(screenPlan(startingItems(id))).toBe("basic");
    expect(startingItems("hymn").some((item) => item.kind === "field" && item.field === "worship-lyrics")).toBe(true);
  });

  it("brings its own fields once, and their words reach OBS before anyone types", () => {
    const items = startingItems("this-week");
    const fields = templateFields(items, []);
    expect(fields).toHaveLength(9);
    expect(templateFields(startingItems("this-week"), fields)).toEqual([]);
    expect(startingWords(items)["custom:mce-event-1"]).toBe("Bible Study");
    expect(liveItems(items).filter((item) => item.kind === "field" && item.start)).toHaveLength(9);
  });

  it("asks for the giving account once for both giving screens", () => {
    const fields = templateFields(startingItems("giving"), []);
    expect(fields.map((field) => field.name)).toEqual(["Account number", "Bank name", "Account name", "Giving verse"]);
    expect(templateFields(startingItems("giving-card"), fields)).toEqual([]);
  });
});

it("draws the same torn edge every time, and dots that fit in an address", () => {
  expect(tornPaths(1920, 400)).toEqual(tornPaths(1920, 400));
  expect(dotsPath(760, 760).length).toBeLessThan(400_000);
});
