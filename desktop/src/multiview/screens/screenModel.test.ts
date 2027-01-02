import { describe, expect, it } from "vitest";
import {
  addItem, fieldItem, graphicBehind, keepOnScreen, livePartCount, moveBox, placeBox, planCanBuild, planHasScreen, readScreens,
  resizeBox, screenPlan, shiftLayer, startingItems, STARTING_LAYOUTS, upsertScreen, SCREEN_H, SCREEN_W,
  type ScreenItem,
} from "./screenModel";

const image = (more: Partial<ScreenItem> = {}): ScreenItem =>
  ({ id: "i", kind: "image", label: "left.png", mediaId: "m", url: "/uploads/left.png", fit: "cover", x: 0, y: 0, width: 400, height: 400, ...more }) as ScreenItem;

describe("starting layouts", () => {
  it.each(STARTING_LAYOUTS.map((layout) => layout.id))("%s stays on the screen with its own ids", (id) => {
    const items = startingItems(id);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    for (const item of items) expect(keepOnScreen(item)).toEqual({ x: item.x, y: item.y, width: item.width, height: item.height });
  });

  it("puts every field on a graphic, so its words can be read over the camera", () => {
    for (const { id } of STARTING_LAYOUTS) {
      const items = startingItems(id);
      for (const item of items) if (item.kind === "field") expect(graphicBehind(items, item.id)?.kind).toMatch(/panel|image/);
    }
  });
});

describe("templates", () => {
  it("puts the church's own logo in the logo spot, or words to replace", () => {
    for (const id of ["confession", "giving", "giving-card"] as const) {
      expect(startingItems(id).filter((item) => item.kind === "text" && item.logo)).toHaveLength(1);
      const own = startingItems(id, "/uploads/logo.png");
      expect(own.some((item) => item.kind === "text" && item.logo)).toBe(false);
      expect(own.filter((item) => item.kind === "image" && item.url === "/uploads/logo.png")).toHaveLength(1);
    }
  });

  it("keeps fixed words and their look when saved", () => {
    const items = startingItems("giving");
    expect(readScreens(JSON.parse(JSON.stringify([{ id: "s", name: "T", items, updatedAt: "" }])))[0].items).toEqual(items);
    expect(screenPlan(items)).toBe("basic");
  });
});

describe("moving and sizing", () => {
  const box = { x: 100, y: 100, width: 400, height: 200 };

  it("never leaves the screen", () => {
    expect(moveBox(box, -900, -900)).toMatchObject({ x: 0, y: 0 });
    expect(moveBox(box, 9000, 9000)).toMatchObject({ x: SCREEN_W - 400, y: SCREEN_H - 200 });
  });

  it("keeps the opposite corner still, even when pulled past it", () => {
    expect(resizeBox(box, "nw", 50, 50)).toEqual({ x: 150, y: 150, width: 350, height: 150 });
    const small = resizeBox(box, "nw", 5000, 5000);
    expect([small.x + small.width, small.y + small.height]).toEqual([500, 300]);
    expect(small.width).toBeGreaterThan(0);
    expect(resizeBox(box, "se", 9000, 9000)).toMatchObject({ x: 100, y: 100, width: 1820, height: 980 });
  });

  it("places a picture on an edge in its own shape", () => {
    expect(placeBox(image({ ratio: 0.5 } as Partial<ScreenItem>), "right")).toEqual({ x: 1380, y: 0, width: 540, height: 1080 });
    expect(placeBox(image({ ratio: 8 } as Partial<ScreenItem>), "bottom")).toEqual({ x: 0, y: 840, width: 1920, height: 240 });
    expect(placeBox(image(), "fill")).toEqual({ x: 0, y: 0, width: SCREEN_W, height: SCREEN_H });
  });
});

describe("layers", () => {
  it("moves one step and stops at the ends", () => {
    const items = [image({ id: "a" }), image({ id: "b" })];
    expect(shiftLayer(items, "a", 1).map((item) => item.id)).toEqual(["b", "a"]);
    expect(shiftLayer(items, "b", 1)).toBe(items);
    expect(shiftLayer(items, "a", -1)).toBe(items);
  });
});

describe("plans", () => {
  it("counts a source once, however many of its fields are used", () => {
    let items: ScreenItem[] = [];
    items = addItem(items, fieldItem("bible-text")).items;
    items = addItem(items, fieldItem("bible-reference")).items;
    expect(livePartCount(items)).toBe(1);
    expect(screenPlan(items)).toBe("basic");
  });

  it("asks for Basic with two live parts and Growth with three", () => {
    expect(screenPlan(startingItems("this-week").concat(addItem([], fieldItem("notes-text")).items))).toBe("basic");
    expect(screenPlan(startingItems("confession"))).toBe("growth");
    expect(planHasScreen("basic", startingItems("confession"))).toBe(false);
    expect(planHasScreen("growth", startingItems("confession"))).toBe(true);
    expect(planHasScreen("unknown", [])).toBe(false);
  });

  it("locks every screen on Free, and gives Basic all the ready-made ones but the three-part one", () => {
    const included = (plan: string) => STARTING_LAYOUTS.filter(({ id }) => id !== "empty" && planHasScreen(plan, startingItems(id))).map(({ id }) => id);
    expect(planHasScreen("free", [])).toBe(false);
    expect(included("free")).toEqual([]);
    expect(included("basic")).toEqual(["service-countdown", "this-week", "live-questions", "sermon-point", "hymn", "giving", "giving-card"]);
    expect(included("growth")).toHaveLength(8);
    expect(["", "free", "basic", "growth"].filter(planCanBuild)).toEqual(["growth"]);
  });
});

describe("saved screens", () => {
  it("reads back what was saved", () => {
    const screens = [{ id: "s", name: "Sunday worship", items: startingItems("giving-card"), updatedAt: "2026-12-28" }];
    expect(readScreens(JSON.parse(JSON.stringify(screens)))).toEqual(screens);
  });

  it("drops damaged parts instead of losing everything", () => {
    const good = image();
    const saved = [{ id: "s", name: "A", items: [good, null, { id: "x", kind: "field", field: "gone", x: 0, y: 0, width: 1, height: 1 }] }, null, { id: 4 }];
    expect(readScreens(saved)).toEqual([{ id: "s", name: "A", items: [good], updatedAt: "" }]);
    expect(readScreens("nope")).toEqual([]);
  });

  it("replaces a screen in place and adds a new one at the end", () => {
    const a = { id: "a", name: "A", items: [], updatedAt: "" }, b = { ...a, id: "b" };
    expect(upsertScreen([a, b], { ...a, name: "New" }).map((screen) => screen.name)).toEqual(["New", "A"]);
    expect(upsertScreen([a], b)).toEqual([a, b]);
  });
});
