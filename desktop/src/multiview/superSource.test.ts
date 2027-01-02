import { describe, expect, it } from "vitest";
import { buildGlideRequests, buildOwnLayout, captureMoment, closeEmptyVerse, hideVerseLayout, keepShape, makeBoxBig, scenesOnCard, showVerseLayout, snapBox, getQuickLayout, glideToLayout, moveScenesToLayout, offScreen, QUICK_LAYOUTS, type GlideTarget, type ObsRequest, type Rect, planHasMoments, planHasLayout, hasShapes, shapeClip, shapePath, squareRect } from "./superSource";

const canvas = { width: 1920, height: 1080 };
const framing = { displayMode: "fit" as const, zoom: 1, focalX: 0.5, focalY: 0.5 };
const transform = (_size: unknown, rect: Rect) => ({ ...rect });
const rectOf = (layout: string, index: number): Rect => {
  const { x, y, width, height } = getQuickLayout(`quick:${layout}`)!.slots[index];
  return { x, y, width, height };
};

type Item = { sourceName: string; sceneItemId: number; sceneItemEnabled: boolean; rect: Rect };

/** Just enough of OBS to play a batch: items are kept back to front. */
function fakeObs(items: Item[], options: { failFrameBatches?: boolean } = {}) {
  let nextId = 100;
  const batches: Array<{ requests: ObsRequest[]; type?: number }> = [];
  const byId = (id: unknown) => items.find((item) => item.sceneItemId === id)!;
  const run = ({ requestType, requestData: data = {} }: ObsRequest) => {
    const item = byId(data.sceneItemId);
    if (requestType === "SetSceneItemTransform") item.rect = data.sceneItemTransform as Rect;
    if (requestType === "SetSceneItemEnabled") item.sceneItemEnabled = data.sceneItemEnabled as boolean;
    if (requestType === "RemoveSceneItem") items.splice(items.indexOf(item), 1);
    if (requestType === "SetSceneItemIndex") {
      items.splice(items.indexOf(item), 1);
      items.splice(data.sceneItemIndex as number, 0, item);
    }
  };
  return {
    items,
    batches,
    call: async (type: string, data: Record<string, unknown> = {}) => {
      if (type === "GetVideoSettings") return { fpsNumerator: 30, fpsDenominator: 1 };
      if (type === "GetSceneItemList") {
        return {
          sceneItems: items.map((item, sceneItemIndex) => ({
            ...item, sceneItemIndex,
            sceneItemTransform: { positionX: item.rect.x, positionY: item.rect.y, width: item.rect.width, height: item.rect.height, sourceWidth: 1920, sourceHeight: 1080 },
          })),
        };
      }
      if (type === "CreateSceneItem") {
        const sceneItemId = nextId++;
        items.push({ sourceName: data.sourceName as string, sceneItemId, sceneItemEnabled: data.sceneItemEnabled as boolean, rect: { x: 0, y: 0, width: 1920, height: 1080 } });
        return { sceneItemId };
      }
      throw new Error(type);
    },
    callBatch: async (requests: ObsRequest[], type?: number) => {
      if (type === 1 && options.failFrameBatches) throw new Error("unsupported");
      batches.push({ requests, type });
      requests.forEach(run);
    },
  };
}

const target = (layout: string, scenes: string[], extra: Partial<GlideTarget> = {}): GlideTarget => ({
  sceneName: "MV",
  boxes: scenes.map((sceneName, index) => ({ sceneName, rect: rectOf(layout, index), zIndex: index + 1, framing })),
  waiting: [], removed: [], backgroundSourceName: "BG", frameSourceName: "FRAMES", shadowSourceName: "SHADOW", canvas, durationMs: 700, transform,
  ...extra,
});
const item = (sourceName: string, sceneItemId: number, rect: Rect = { x: 0, y: 0, width: 1920, height: 1080 }): Item => ({ sourceName, sceneItemId, sceneItemEnabled: true, rect });
const names = (items: Item[]) => items.map((entry) => entry.sourceName);

describe("quick layouts", () => {
  it("keep every box on the screen, with unique ids", () => {
    expect(new Set(QUICK_LAYOUTS.map((layout) => layout.id)).size).toBe(QUICK_LAYOUTS.length);
    for (const slot of QUICK_LAYOUTS.flatMap((layout) => layout.slots)) {
      expect(slot.x >= 0 && slot.y >= 0 && slot.x + slot.width <= 1920 && slot.y + slot.height <= 1080).toBe(true);
    }
  });

  it("carry scenes in order, and give waiting scenes their box back", () => {
    const four = getQuickLayout("quick:four")!;
    const full = getQuickLayout("quick:full")!;
    const start = {
      layoutId: four.id,
      assignments: { box1: "Bible", box2: "Camera", box3: "Choir" },
      slotModes: {}, slotFraming: { box2: { ...framing, zoom: 2 } }, slotThumbnails: { box3: "pic" },
    };
    const small = moveScenesToLayout(start, four, full);
    expect(small.assignments).toEqual({ box1: "Bible" });
    expect(small.waitingScenes?.map((scene) => scene.sceneName)).toEqual(["Camera", "Choir"]);
    const back = moveScenesToLayout(small, full, four);
    expect(back.assignments).toEqual(start.assignments);
    expect(back.slotFraming.box2.zoom).toBe(2);
    expect(back.slotThumbnails.box3).toBe("pic");
    expect(back.waitingScenes).toBeUndefined();
  });
});

describe("buildGlideRequests", () => {
  it("moves every box a little on each video frame and lands exactly", () => {
    const from = rectOf("halves", 0);
    const to = rectOf("four", 0);
    const requests = buildGlideRequests("MV", [{ sceneItemId: 1, from, to, transform: (rect) => ({ ...rect }) }], canvas, 700, 30);
    const heights = requests.filter((r) => r.requestType === "SetSceneItemTransform").map((r) => (r.requestData!.sceneItemTransform as Rect).height);
    expect(requests.filter((r) => r.requestType === "Sleep")).toHaveLength(20);
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(heights[heights.length - 1]).toBe(540);
  });

  it("sends no steps with animation off", () => {
    const requests = buildGlideRequests("MV", [{ sceneItemId: 1, from: rectOf("full", 0), to: rectOf("four", 0), transform: (rect) => ({ ...rect }) }], canvas, 0, 60);
    expect(requests).toHaveLength(1);
  });

  it("brings boxes in from the closest edge", () => {
    expect(offScreen(rectOf("lead-side", 1), canvas).x).toBe(1920);
    expect(offScreen(rectOf("lead-below", 1), canvas).y).toBe(1080);
  });
});

describe("glideToLayout", () => {
  it("moves the same items, adds a new one hidden, and leaves a ticker on top", async () => {
    const obs = fakeObs([item("BG", 1), item("Bible", 2), item("FRAMES", 3), item("Ticker", 4)]);
    expect(await glideToLayout(obs, target("halves", ["Bible", "Camera"]))).toBe(true);
    expect(names(obs.items)).toEqual(["BG", "Bible", "Camera", "FRAMES", "Ticker"]);
    expect(obs.items[1].sceneItemId).toBe(2);
    expect(obs.items[2].rect).toEqual(rectOf("halves", 1));
    expect(obs.items[2].sceneItemEnabled).toBe(true);
    expect(obs.items[4].rect).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
    expect(obs.batches).toHaveLength(1);
  });

  it("hides waiting scenes, removes dropped ones, then brings the waiting one back", async () => {
    const obs = fakeObs([item("Bible", 1, rectOf("thirds", 0)), item("Camera", 2, rectOf("thirds", 1)), item("Old", 3, rectOf("thirds", 2))]);
    await glideToLayout(obs, target("full", ["Bible"], { waiting: ["Camera"], removed: ["Old"] }));
    expect(names(obs.items).sort()).toEqual(["Bible", "Camera"]);
    expect(obs.items.find((entry) => entry.sourceName === "Camera")!.sceneItemEnabled).toBe(false);
    await glideToLayout(obs, target("halves", ["Bible", "Camera"]));
    expect(obs.items.find((entry) => entry.sourceName === "Camera")).toMatchObject({ sceneItemId: 2, sceneItemEnabled: true, rect: rectOf("halves", 1) });
  });

  it("never treats a background scene as a box", async () => {
    const obs = fakeObs([item("Loop", 1), item("Loop", 2, rectOf("halves", 0)), item("Bible", 3, rectOf("halves", 1))]);
    await glideToLayout(obs, target("top-bottom", ["Loop", "Bible"], { backgroundSceneName: "Loop" }));
    expect(obs.items.find((entry) => entry.sceneItemId === 1)!.rect.width).toBe(1920);
    expect(obs.items.find((entry) => entry.sceneItemId === 2)!.rect).toEqual(rectOf("top-bottom", 0));
  });

  it("goes straight to the layout when OBS cannot play the move", async () => {
    const obs = fakeObs([item("Bible", 1)], { failFrameBatches: true });
    expect(await glideToLayout(obs, target("halves", ["Bible", "Camera"]))).toBe(true);
    expect(obs.items.map((entry) => entry.rect)).toEqual([rectOf("halves", 0), rectOf("halves", 1)]);
  });

  it("swaps a plain scene for its cut-out where it stands, not from off screen", async () => {
    const obs = fakeObs([item("Bible", 1, rectOf("halves", 0)), item("Camera", 2, rectOf("halves", 1))]);
    const next = target("halves", ["Bible cut", "Camera cut"]);
    next.boxes = next.boxes.map((box, index) => ({ ...box, twinName: ["Bible", "Camera"][index] }));
    expect(await glideToLayout(obs, next)).toBe(true);
    expect(names(obs.items)).toEqual(["Bible cut", "Camera cut"]);
    // Already in place, so nothing had to travel.
    expect(obs.batches[0].requests.filter((request) => request.requestType === "Sleep")).toHaveLength(0);
  });

  it("changes nothing when the scene still has to be built", async () => {
    const obs = fakeObs([item("Ticker", 1)]);
    expect(await glideToLayout(obs, target("halves", ["Bible", "Camera"]))).toBe(false);
    expect(obs.batches).toHaveLength(0);
    expect(obs.items).toHaveLength(1);
  });
});

describe("ideas built on the glide", () => {
  const own = buildOwnLayout({ id: "a", name: "Mine", boxes: [{ x: 0, y: 0, width: 800, height: 600 }, { x: 900, y: 0, width: 600, height: 400 }] });
  const find = (id: string) => (id === own.id ? own : getQuickLayout(id));
  const card = (layoutId: string, scenes: string[], extra = {}) => ({
    ...moveScenesToLayout({ layoutId, assignments: {}, slotModes: {}, slotFraming: {}, slotThumbnails: {} }, undefined, find(layoutId)!, scenes.map((sceneName) => ({ sceneName }))),
    autoVerse: { enabled: true }, ...extra,
  }) as Parameters<typeof showVerseLayout>[0];

  it("makes room for a verse and goes back to the same boxes", () => {
    const before = card("quick:full", ["Pastor", "Bible"]);
    const shown = showVerseLayout(before, find)!;
    expect(shown.layoutId).toBe("quick:lead-side");
    expect(shown.assignments).toEqual({ box1: "Bible", box2: "Pastor" });
    expect(showVerseLayout(shown, find)).toBeNull();
    const back = hideVerseLayout(shown, find)!;
    expect([back.layoutId, back.assignments, back.autoReturn]).toEqual(["quick:full", { box1: "Pastor" }, undefined]);
    expect(hideVerseLayout(back, find)).toBeNull();
  });

  it("never goes back to an empty Bible box, and stays put when off or without a Bible scene", () => {
    const back = hideVerseLayout(showVerseLayout(card("quick:halves", ["Pastor", "Bible"]), find)!, find)!;
    expect([back.layoutId, back.assignments]).toEqual(["quick:full", { box1: "Pastor" }]);
    expect(showVerseLayout(card("quick:full", ["Pastor", "Bible"], { autoVerse: { enabled: false } }), find)).toBeNull();
    expect(showVerseLayout(card("quick:full", ["Pastor", "Choir"]), find)).toBeNull();
  });

  it("closes an empty Bible box when the switch is turned on, so the next verse has something to open", () => {
    const closed = closeEmptyVerse(card("quick:lead-side", ["Bible", "Pastor"]), find)!;
    expect([closed.layoutId, closed.assignments, closed.autoReturn]).toEqual(["quick:full", { box1: "Pastor" }, undefined]);
    expect(showVerseLayout(closed, find)!.layoutId).toBe("quick:lead-side");
    expect(closeEmptyVerse(closed, find)).toBeNull();
    expect(closeEmptyVerse(card("quick:full", ["Bible"]), find)).toBeNull();
  });

  it("cuts a circle and a diagonal out of their boxes", () => {
    const [left, right] = getQuickLayout("quick:diagonal")!.slots;
    expect(shapePath(left.shape!, left)).toBe("M0 0L1344 0L576 1080L0 1080Z");
    expect(shapePath(right.shape!, right)).toBe("M1344 0L1920 0L1920 1080L576 1080Z");
    expect(shapeClip("circle", { x: 10, y: 10, width: 20, height: 20 }, { x: 0, y: 0, width: 100, height: 50 })).toBe("ellipse(10% 20% at 20% 40%)");
    expect(squareRect({ x: 0, y: 0, width: 40, height: 20 })).toEqual({ x: 10, y: 0, width: 20, height: 20 });
    expect(["quick:diagonal", "quick:circle-inset", "quick:pulpit", "own:x"].filter(hasShapes)).toEqual(["quick:diagonal", "quick:circle-inset"]);
  });

  it("falls back when the verse layout was deleted or needs more scenes", () => {
    for (const layoutId of ["own:gone", "quick:four"]) {
      expect(showVerseLayout(card("quick:full", ["Pastor", "Bible"], { autoVerse: { enabled: true, layoutId } }), find)!.layoutId).toBe("quick:lead-side");
    }
  });

  it("makes a tapped box big without losing a scene", () => {
    const two = getQuickLayout("quick:lead-two")!;
    const swapped = makeBoxBig(card(two.id, ["A", "B", "C"]), two, "box3")!;
    expect(swapped.assignments).toEqual({ box1: "C", box2: "B", box3: "A" });
    expect(makeBoxBig(swapped, two, "box1")).toBeNull();
    const four = getQuickLayout("quick:four")!;
    const lead = makeBoxBig(card(four.id, ["A", "B", "C", "D"]), four, "box3")!;
    expect([lead.layoutId, lead.assignments.box1, scenesOnCard(lead, find(lead.layoutId)).length]).toEqual(["quick:lead-three", "C", 4]);
  });

  it("saves a moment with only the scenes on screen", () => {
    expect(captureMoment("m", "Sermon", card("quick:full", ["Pastor", "Bible"]), getQuickLayout("quick:full")!))
      .toMatchObject({ layoutId: "quick:full", scenes: [{ sceneName: "Pastor" }] });
  });

  it("shows words whole and fills with cameras", () => {
    const text = keepShape("Bible", framing, 16 / 9).shape!({ x: 0, y: 0, width: 400, height: 900 });
    expect(text.width / text.height).toBeCloseTo(16 / 9);
    expect(keepShape("Pastor camera", framing, 16 / 9).framing.displayMode).toBe("custom");
    const chosen = { ...framing, displayMode: "custom" as const, zoom: 2 };
    expect(keepShape("Bible", chosen, 16 / 9)).toEqual({ framing: chosen });
  });

  it("keeps drawn boxes on the screen", () => {
    expect(snapBox({ x: -50, y: 1070, width: 5000, height: 10 })).toEqual({ x: 0, y: 980, width: 1920, height: 100 });
  });

  it.each(["smooth", "stagger", "bounce", "zoom"] as const)("lands exactly with %s", (style) => {
    const from = { x: 0, y: 0, width: 960, height: 1080 };
    const to = { x: 960, y: 0, width: 960, height: 540 };
    const requests = buildGlideRequests("MV", [
      { sceneItemId: 1, from, to, transform: (rect) => ({ ...rect }) },
      { sceneItemId: 2, to: from, transform: (rect) => ({ ...rect }) },
    ], canvas, 700, 30, style);
    const last = (id: number) => requests.filter((r) => r.requestType === "SetSceneItemTransform" && r.requestData?.sceneItemId === id).pop()!.requestData!.sceneItemTransform;
    expect([last(1), last(2)]).toEqual([to, from]);
    expect(requests.filter((r) => r.requestType === "Sleep").length).toBeLessThan(40);
  });

  it("puts a shadow under each box and hides spare ones", async () => {
    const obs = fakeObs([item("A", 1), item("SHADOW", 8), item("SHADOW", 9)]);
    await glideToLayout(obs, target("halves", ["A", "B"], { shadowFile: "/s.png" }));
    expect(names(obs.items)).toEqual(["SHADOW", "A", "SHADOW", "B"]);
    await glideToLayout(obs, target("full", ["A"], { waiting: ["B"], shadowFile: "/s.png" }));
    expect(obs.items.filter((entry) => entry.sceneItemEnabled).map((entry) => entry.sourceName).sort()).toEqual(["A", "SHADOW"]);
    await glideToLayout(obs, target("full", ["A"], { waiting: ["B"] }));
    expect(obs.items.filter((entry) => entry.sceneItemEnabled).map((entry) => entry.sourceName)).toEqual(["A"]);
  });

  it("turns a cropped box's corners back on once it lands", async () => {
    const obs = fakeObs([item("A", 1)]);
    const { boxes } = target("full", ["A"]);
    await glideToLayout(obs, target("full", ["A"], { boxes: [{ ...boxes[0], mask: { sourceName: "A", filterName: "R", file: "/m.png", cropped: true } }] }));
    const toggles = obs.batches[0].requests.filter((r) => r.requestType === "SetSourceFilterEnabled").map((r) => r.requestData!.filterEnabled);
    expect(toggles).toEqual([false, true]);
  });
});

describe("layouts on each plan", () => {
  const included = (plan: string) => QUICK_LAYOUTS.filter((layout) => planHasLayout(plan, layout.id)).map((layout) => layout.name);

  it("gives Free nothing, Basic one scene and the pairs, and Growth everything", () => {
    expect(included("free")).toEqual([]);
    expect(included("basic")).toEqual(["Full", "Halves", "Large + side", "Inset", "Top and bottom"]);
    expect(included("growth")).toHaveLength(QUICK_LAYOUTS.length);
    expect(["free", "basic", "growth"].filter((plan) => planHasLayout(plan, "own:abc"))).toEqual(["growth"]);
  });

  it("keeps moments and verse room for Growth", () => {
    expect(["", "free", "basic", "growth"].filter(planHasMoments)).toEqual(["growth"]);
  });

  it("keeps an older template working on Basic, and locks everything for an unknown plan", () => {
    expect([planHasLayout("free", "some-template"), planHasLayout("basic", "some-template")]).toEqual([false, true]);
    expect(included("")).toEqual([]);
  });
});
