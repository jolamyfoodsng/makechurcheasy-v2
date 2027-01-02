import { beforeEach, describe, expect, it } from "vitest";
import { QUICK_LAYOUTS } from "../superSource";
import { packetWords } from "./livePacket";
import {
  applyScreen, coverTransform, followScreenCameras, isScreenPage, liveItems, moveFromScreen, moveToScreen, readPageWords, SCREEN_FRAMING, screenLayout, screenLayoutId, screenPageName, screenPageShows, screenPageUrl,
} from "./screenLook";
import { planHasScreen, type MultiviewScreen, type ScreenItem } from "./screenModel";

const full = { x: 0, y: 0, width: 1920, height: 1080 };
const camera = (id: string, scene = "", box = { x: 960, y: 0, width: 960, height: 1080 }): ScreenItem => ({ id, kind: "camera", scene, ...box });
const picture: ScreenItem = { id: "art", kind: "image", name: "Art", url: "http://127.0.0.1:45678/uploads/old.png", fit: "cover", ...full } as unknown as ScreenItem;
const verse = (extra = {}): ScreenItem => ({
  id: "verse", kind: "field", field: "bible-text", size: 60, align: "center", color: "#ffffff", whenEmpty: "keep", x: 100, y: 100, width: 700, height: 400, ...extra,
} as ScreenItem);
const screen = (items: ScreenItem[]): MultiviewScreen => ({ id: "s1", name: "Sermon", items, updatedAt: "" });

describe("what the page draws", () => {
  it("leaves out cameras, and cuts a camera in front of a graphic out of it", () => {
    const [art] = liveItems([picture, camera("cam")]);
    expect(art).toMatchObject({ kind: "image", url: "/uploads/old.png" });
    expect(art.clips).toEqual(['path("M0 0H960V1080H0Z")']);
    expect(liveItems([camera("cam"), picture])[0].clips).toBeUndefined();
  });

  it("keeps two overlapping cameras open where they meet", () => {
    const [art] = liveItems([picture, camera("a", "", full), camera("b")]);
    expect(art.clips).toEqual(['path("M0 0Z")']);
  });

  it("hides the graphic behind words that are set to hide when empty", () => {
    expect(liveItems([picture, verse({ whenEmpty: "hide" })])[0]).toMatchObject({ rules: { all: [], any: ["bible-text"] } });
    expect(liveItems([picture, verse()])[0].rules).toBeUndefined();
  });

  it("cuts a shaped camera out by its shape, and draws its border on top", () => {
    const circle = { ...camera("cam", "", { x: 100, y: 100, width: 400, height: 400 }), mask: "circle", border: { color: "#ffffff", width: 6 } } as ScreenItem;
    const [art, border] = liveItems([picture, circle]);
    expect(art.clips?.[0]).toMatch(/^path\(evenodd, "M0 0H1920V1080H0Z/);
    expect(border.kind).toBe("frame");
  });

  it("leaves out what is hidden, alone or with its group", () => {
    expect(liveItems([{ ...picture, hidden: true }])).toEqual([]);
    expect(liveItems([{ ...picture, groupId: "g" }], [{ id: "g", name: "Art", hidden: true }])).toEqual([]);
  });

  it("gives each layer of a group the group's rule and movement", () => {
    const group = { id: "g", name: "Scripture", showWhen: { field: "bible-text" as const, is: "filled" as const }, enter: { kind: "slide" as const, side: "left" as const, duration: 0.6, delay: 0.2, ease: "ease-out" as const } };
    const [art] = liveItems([{ ...picture, groupId: "g" }], [group]);
    expect(art.rules?.all).toEqual([group.showWhen]);
    expect(art.enter).toMatchObject({ options: { duration: 600, delay: 200 }, away: { transform: "translate(-1920px, 0px)" } });
  });
});

describe("live words", () => {
  const live = (slide: Record<string, unknown>) => ({ live: true, blanked: false, slide });

  it("splits a reference from its version", () => {
    expect(packetWords("bible", live({ text: "For God so loved", reference: "John 3:16 (KJV)" }))).toEqual({
      "bible-text": "For God so loved", "bible-reference": "John 3:16", "bible-reference-version": "John 3:16 (KJV)", "bible-version": "KJV",
    });
  });

  it("shows the song title whatever the label setting is", () => {
    expect(packetWords("worship", live({ text: "Words", reference: "", songTitle: "Way Maker", sectionLabel: "Chorus" })))
      .toEqual({ "worship-lyrics": "Words", "worship-title": "Way Maker", "worship-section": "Chorus" });
  });

  it("uses the note's title when the slide only has a number", () => {
    expect(packetWords("notes", live({ text: "Point", songTitle: "Faith", sectionLabel: "Slide 2" }))).toMatchObject({ "notes-heading": "Faith" });
    expect(packetWords("notes", live({ text: "Point", songTitle: "Faith", sectionLabel: "Trust" }))).toMatchObject({ "notes-heading": "Trust" });
  });

  it("empties on clear, and ignores a change of look", () => {
    expect(packetWords("bible", { live: false, blanked: true, slide: null })).toEqual({});
    expect(packetWords("bible", { live: true, blanked: false, slide: null })).toBeNull();
  });
});

describe("the page's name", () => {
  it("says which words the screen shows", () => {
    const name = screenPageName("card", [picture, verse()]);
    expect(name).toBe("card::Screen (bible)");
    expect([screenPageShows(name, "bible"), screenPageShows(name, "worship"), screenPageShows(name, undefined)]).toEqual([true, false, false]);
    expect(isScreenPage(screenPageName("card", [picture]))).toBe(true);
    expect(isScreenPage("card::BACKGROUND")).toBe(false);
  });
});

describe("moving a card to a screen and back", () => {
  const halves = QUICK_LAYOUTS.find((layout) => layout.id === "quick:halves")!;
  const card = {
    layoutId: halves.id, assignments: { box1: "MCE Presentation", box2: "Cam 1" }, slotModes: {}, slotThumbnails: {},
    slotFraming: { box2: { displayMode: "fit" as const, zoom: 1, focalX: 0.5, focalY: 0.5 } },
  };

  it("gives the camera window the card's camera, never the Bible scene, and keeps the rest", () => {
    const next = moveToScreen(card, halves, screen([camera("cam")]));
    expect(next).toMatchObject({ layoutId: screenLayoutId("s1"), assignments: { cam: "Cam 1" }, slotFraming: { cam: SCREEN_FRAMING } });
    expect(next.waitingScenes?.map((scene) => scene.sceneName)).toEqual(["MCE Presentation"]);
    const back = moveFromScreen(next, screenLayout(screen([camera("cam")])), halves);
    expect(back.assignments).toEqual({ box1: "Cam 1", box2: "MCE Presentation" });
    expect(back.slotFraming).toEqual({});
  });

  it("uses the scene chosen in the app first", () => {
    expect(moveToScreen(card, halves, screen([camera("a", "Wide"), camera("b")])).assignments).toEqual({ a: "Wide", b: "Cam 1" });
  });
});

describe("a camera chosen again in the app", () => {
  const card = { assignments: { cam: "Cam 1" }, slotModes: {}, slotThumbnails: { cam: "old" } };

  it("reaches the card, once", () => {
    const first = followScreenCameras(card, screen([camera("cam", "Cam 1")]))!;
    expect(first.changed).toBe(false);
    const second = followScreenCameras(first.values, screen([camera("cam", "Cam 2")]))!;
    expect(second).toMatchObject({ changed: true, values: { assignments: { cam: "Cam 2" }, slotModes: { cam: "scene" }, slotThumbnails: {} } });
    expect(followScreenCameras(second.values, screen([camera("cam", "Cam 2")]))).toBeNull();
  });

  it("leaves a camera chosen on the card alone until the app's changes", () => {
    const first = followScreenCameras({ ...card, assignments: { cam: "Wide" } }, screen([camera("cam", "Cam 1")]))!;
    expect(first).toMatchObject({ changed: false, values: { assignments: { cam: "Wide" } } });
    expect(followScreenCameras(first.values, screen([camera("cam", "Cam 1")]))).toBeNull();
  });

  it("fills a box that has no camera, and ignores one the app has not chosen", () => {
    expect(followScreenCameras({ ...card, assignments: {} }, screen([camera("cam", "Cam 1")]))?.values.assignments).toEqual({ cam: "Cam 1" });
    expect(followScreenCameras(card, screen([camera("cam")]))).toBeNull();
  });
});

it("reads back the words a page in OBS starts with", () => {
  const more = { words: { "bible-text": "Jesus wept. 100%" }, at: 5, scope: "me" };
  expect(readPageWords(screenPageUrl([verse()], [], more))).toEqual(more);
  expect(readPageWords(undefined)).toEqual({});
});

it("lets Free use one camera only, since the page is a source Free cannot add", () => {
  expect(planHasScreen("free", [camera("cam")])).toBe(true);
  expect(planHasScreen("free", [picture, camera("cam")])).toBe(false);
  expect(planHasScreen("basic", [picture, camera("cam"), verse()])).toBe(true);
});

describe("in OBS", () => {
  interface Item { sourceName: string; sceneItemId: number; sceneItemEnabled: boolean; transform?: Record<string, unknown> }
  let scenes: Record<string, Item[]>;
  let inputs: Record<string, Record<string, unknown>>;
  let calls: string[];
  let filters: Record<string, Record<string, unknown>>;
  let nextId: number;
  const obs = {
    async call(type: string, data: any = {}) {
      calls.push(type);
      const list = scenes[data.sceneName];
      const item = list?.find((entry) => entry.sceneItemId === data.sceneItemId);
      if (type === "GetSceneList") return { scenes: Object.keys(scenes).map((sceneName) => ({ sceneName })) };
      if (type === "CreateScene") { scenes[data.sceneName] = []; return {}; }
      if (type === "GetSceneItemList") return { sceneItems: list.map((entry) => ({ ...entry })) };
      if (type === "GetSceneItemTransform") return { sceneItemTransform: { sourceWidth: 1280, sourceHeight: 720 } };
      if (type === "GetInputSettings") { if (!inputs[data.inputName]) throw new Error("no input"); return { inputSettings: inputs[data.inputName] }; }
      if (type === "SetInputSettings") { Object.assign(inputs[data.inputName], data.inputSettings); return {}; }
      if (type === "CreateInput" || type === "CreateSceneItem") {
        const sourceName = data.inputName ?? data.sourceName;
        if (type === "CreateInput") inputs[sourceName] = { ...data.inputSettings };
        else if (!scenes[sourceName] && !inputs[sourceName]) throw new Error(`No source ${sourceName}`);
        list.push({ sourceName, sceneItemId: ++nextId, sceneItemEnabled: true });
        return { sceneItemId: nextId };
      }
      if (type === "RemoveSceneItem") { list.splice(list.indexOf(item!), 1); return {}; }
      if (type === "SetSceneItemIndex") { list.splice(list.indexOf(item!), 1); list.splice(data.sceneItemIndex, 0, item!); return {}; }
      if (type === "SetSceneItemTransform") { item!.transform = data.sceneItemTransform; return {}; }
      if (type === "RemoveScene") { delete scenes[data.sceneName]; return {}; }
      if (type === "GetSourceFilterList") return { filters: filters[data.sourceName] ? [filters[data.sourceName]] : [] };
      if (type === "CreateSourceFilter") { filters[data.sourceName] = { ...data }; return {}; }
      if (type === "SetSceneItemEnabled") { item!.sceneItemEnabled = data.sceneItemEnabled; return {}; }
      return {};
    },
  };
  const scene = "MV: Multiview 1";
  const apply = (items: ScreenItem[], cameraScenes: Record<string, string> = { cam: "Cam 1" }) => applyScreen(obs, {
    sceneName: scene, cardId: "card", items, cameraScenes, canvas: { width: 1280, height: 720 }, transform: (_source, rect) => ({ ...rect }),
    saveMask: async () => "/masks/circle.png",
  });
  const names = () => scenes[scene].map((item) => item.sourceName);

  beforeEach(() => { scenes = { "Cam 1": [], "Cam 2": [] }; inputs = {}; calls = []; filters = {}; nextId = 0; });

  it("puts the camera in its window at the canvas size, under the page", async () => {
    await apply([picture, camera("cam"), verse()]);
    expect(names()).toEqual(["Cam 1", "card::Screen (bible)"]);
    expect(scenes[scene][0].transform).toEqual({ x: 640, y: 0, width: 640, height: 720 });
    expect(scenes[scene][1].transform).toMatchObject({ boundsWidth: 1280, boundsHeight: 720 });
  });

  it("replaces another layout, and adds nothing twice", async () => {
    scenes[scene] = [{ sourceName: "card::BACKGROUND", sceneItemId: 90, sceneItemEnabled: true }, { sourceName: "Cam 1", sceneItemId: 91, sceneItemEnabled: false }];
    await apply([picture, camera("cam"), verse()]);
    await apply([picture, camera("cam"), verse()]);
    expect(names()).toEqual(["Cam 1", "card::Screen (bible)"]);
    expect(scenes[scene][0]).toMatchObject({ sceneItemId: 91, sceneItemEnabled: true });
    expect(calls.filter((type) => type === "CreateInput")).toHaveLength(1);
    expect(calls).not.toContain("SetInputSettings");
  });

  it("changes the page in place when the screen was edited", async () => {
    await apply([picture, camera("cam"), verse()]);
    await apply([picture, camera("cam"), verse({ size: 80 })]);
    expect(calls.filter((type) => type === "SetInputSettings")).toHaveLength(1);
    expect(names()).toHaveLength(2);
  });

  it("shows one camera scene in two windows", async () => {
    await apply([camera("a"), camera("b"), verse()], { a: "Cam 1", b: "Cam 1" });
    expect(names()).toEqual(["Cam 1", "Cam 1", "card::Screen (bible)"]);
  });

  it("leaves the old layout up when a camera scene is gone", async () => {
    scenes[scene] = [{ sourceName: "Cam 2", sceneItemId: 90, sceneItemEnabled: true }];
    await expect(apply([camera("cam")], { cam: "Gone" })).rejects.toThrow("Gone");
    expect(names()).toEqual(["Cam 2"]);
  });

  it("cuts a shaped camera in a scene of its own, and tidies up after it", async () => {
    const helper = `${scene} box - Camera 1`;
    const shaped = { ...camera("cam"), mask: "circle", fallback: { mediaId: "", url: "", filePath: "/still.png" } } as ScreenItem;
    expect(await apply([picture, shaped])).toEqual([helper]);
    expect(names()).toEqual([helper, "card::Screen ()"]);
    expect(scenes[helper].map((item) => item.sourceName)).toEqual(["card::Camera 1 picture", "Cam 1"]);
    expect(filters[helper]).toMatchObject({ filterKind: "mask_filter_v2", filterSettings: { image_path: "/masks/circle.png" } });
    expect(filters["Cam 1"]).toBeUndefined();
    expect(await apply([picture, camera("cam")])).toEqual([]);
    expect(names()).toEqual(["Cam 1", "card::Screen ()"]);
    expect(scenes[helper]).toBeUndefined();
  });

  it("mirrors a camera without moving it", async () => {
    await applyScreen(obs, {
      sceneName: scene, cardId: "card", items: [{ ...camera("cam"), flipX: true } as ScreenItem], cameraScenes: { cam: "Cam 1" }, canvas: { width: 1280, height: 720 }, transform: coverTransform,
    });
    const { positionX, scaleX, cropLeft, cropRight } = scenes[scene][0].transform as Record<string, number>;
    expect(scaleX).toBe(-1);
    expect(positionX).toBe(1280);
    expect(1280 - cropLeft - cropRight).toBe(640);
  });
});
