import { describe, expect, it } from "vitest";
import { noteFooter, packetWords, withoutFooter } from "./livePacket";
import { fieldsOnScreen, missingFields, type CustomField } from "./screenFields";
import { addVersion, type ScreenVersion } from "./screenHistory";
import { arrangeLayers, clickTargets, copyStyle, dropLayers, duplicateLayers, groupLayers, groupOf, layerRows, pasteStyle, removeLayers, reshape, ungroup } from "./screenLayers";
import { fieldItem, livePartCount, pullBox, readScreens, screenPlan, type ScreenDesign, type ScreenItem } from "./screenModel";
import { itemAnimation, maskPath, rulesPass, showRules } from "./screenShapes";
import { DEFAULT_SNAP, snapMove, snapResize } from "./screenSnap";
import { lyricParts } from "./screenWords";

const box = (id: string, x = 0, y = 0, width = 100, height = 100, more: object = {}): ScreenItem =>
  ({ id, kind: "panel", label: id, fill: "#000000", line: "#ffffff", lineSide: "none", x, y, width, height, ...more }) as ScreenItem;
const order = (design: ScreenDesign) => design.items.map((item) => item.id).join("");
const abcd: ScreenDesign = { items: [box("a"), box("b"), box("c"), box("d")], groups: [] };

describe("smart snapping", () => {
  it("stops in the middle of the screen, and says so", () => {
    const { box: next, guides } = snapMove({ x: 505, y: 300, width: 900, height: 200 }, [], DEFAULT_SNAP);
    expect(next.x).toBe(510);
    expect(guides).toEqual([{ axis: "x", at: 960, label: "center" }]);
  });
  it("lines up with another layer's edge, and lets go further away", () => {
    const other = { x: 300, y: 700, width: 200, height: 50 };
    expect(snapMove({ x: 306, y: 100, width: 90, height: 90 }, [other], DEFAULT_SNAP).box.x).toBe(300);
    expect(snapMove({ x: 320, y: 100, width: 90, height: 90 }, [other], DEFAULT_SNAP).box.x).toBe(320);
  });
  it("finds equal gaps between neighbours", () => {
    const row = [{ x: 100, y: 200, width: 100, height: 100 }, { x: 700, y: 200, width: 100, height: 100 }];
    const { box: next } = snapMove({ x: 404, y: 230, width: 100, height: 30 }, row, { ...DEFAULT_SNAP, center: false, edges: false, objects: false });
    expect(next.x).toBe(400);
  });
  it("does nothing when it is off, and only moves the pulled side", () => {
    expect(snapMove({ x: 3, y: 3, width: 90, height: 90 }, [], { ...DEFAULT_SNAP, on: false })).toMatchObject({ box: { x: 3, y: 3 }, guides: [] });
    expect(snapResize({ x: 100, y: 100, width: 856, height: 90 }, "e", [], DEFAULT_SNAP).box).toEqual({ x: 100, y: 100, width: 860, height: 90 });
  });
});

describe("layers", () => {
  it("groups next to the front layer, and comes apart again", () => {
    const made = groupLayers(abcd, ["a", "c"], "Pair")!;
    expect(order(made.design)).toBe("bacd");
    expect(groupOf(made.design, ["a", "c"])?.name).toBe("Pair");
    expect(layerRows(made.design).map((row) => row.kind)).toEqual(["item", "group", "item"]);
    expect(clickTargets(made.design, "a")).toEqual(["a", "c"]);
    expect(clickTargets(made.design, "a", made.id)).toEqual(["a"]);
    expect(ungroup(made.design, made.id)).toMatchObject({ groups: [] });
    expect(removeLayers(made.design, ["a"]).groups).toEqual([]);
  });
  it("moves one step, to the ends, and around a whole group", () => {
    expect(order(arrangeLayers(abcd, ["b"], "forward"))).toBe("acbd");
    expect(order(arrangeLayers(abcd, ["b"], "front"))).toBe("acdb");
    expect(order(arrangeLayers(abcd, ["c"], "back"))).toBe("cabd");
    const { design } = groupLayers(abcd, ["b", "c"], "Pair")!;
    expect(order(arrangeLayers(design, ["a"], "forward"))).toBe("bcad");
  });
  it("drops rows into place, and into a group", () => {
    expect(order(dropLayers(abcd, ["a"], "c"))).toBe("bcad");
    expect(order(dropLayers(abcd, ["d"], null))).toBe("dabc");
    const { design, id } = groupLayers(abcd, ["b", "c"], "Pair")!;
    expect(dropLayers(design, ["a"], "b", id).items.filter((item) => item.groupId === id)).toHaveLength(3);
  });
  it("copies a group as a new group", () => {
    const { design } = groupLayers(abcd, ["a", "b"], "Pair")!;
    const copied = duplicateLayers(design, ["a", "b"], (name) => `${name} copy`);
    expect(copied.design.items).toHaveLength(6);
    expect(copied.design.groups?.map((group) => group.name)).toEqual(["Pair", "Pair copy"]);
  });
  it("pastes a style only on the same kind", () => {
    const words = { ...fieldItem("bible-text"), id: "w", size: 90 } as ScreenItem;
    expect(pasteStyle(copyStyle(box("a", 0, 0, 1, 1, { fill: "#123456" })), box("b"))).toMatchObject({ id: "b", fill: "#123456" });
    expect(pasteStyle(copyStyle(words), box("b"))).toEqual(box("b"));
  });
  it("stretches a group and its words together", () => {
    const from = { x: 0, y: 0, width: 200, height: 100 }, to = { x: 100, y: 0, width: 400, height: 200 };
    expect(reshape({ ...fieldItem("bible-text", { x: 100, y: 50, width: 100, height: 50 }, { size: 20 }), id: "w" } as ScreenItem, from, to)).toMatchObject({ x: 300, y: 100, width: 200, height: 100, size: 40 });
  });
  it("keeps a picture's shape when a corner is pulled", () => {
    expect(pullBox({ x: 0, y: 0, width: 200, height: 100 }, "se", 200, 0, true)).toEqual({ x: 0, y: 0, width: 400, height: 200 });
    expect(pullBox({ x: 100, y: 100, width: 200, height: 100 }, "w", -50, 400)).toEqual({ x: 50, y: 100, width: 250, height: 100 });
  });
});

describe("showing only when", () => {
  const verse = { ...fieldItem("bible-text", { x: 10, y: 10, width: 50, height: 50 }), id: "v" } as ScreenItem;
  it("follows its own rule and its group's", () => {
    const item = box("a", 0, 0, 100, 100, { groupId: "g", showWhen: { field: "worship-lyrics", is: "empty" } });
    const rules = showRules(item, [item, verse], [{ id: "g", name: "G", showWhen: { field: "bible-text", is: "filled" } }]);
    expect(rulesPass(rules, (field) => field === "bible-text")).toBe(true);
    expect(rulesPass(rules, () => true)).toBe(false);
    expect(rulesPass(rules, () => false)).toBe(false);
  });
  it("never hides or moves a camera, which OBS draws", () => {
    const camera = { id: "c", kind: "camera", scene: "", x: 0, y: 0, width: 10, height: 10, groupId: "g" } as ScreenItem;
    const groups = [{ id: "g", name: "G", showWhen: { field: "bible-text" as const, is: "filled" as const }, enter: { kind: "fade" as const, side: "left" as const, duration: 1, delay: 0, ease: "linear" as const } }];
    expect(showRules(camera, [camera], groups).all).toEqual([]);
    expect(itemAnimation(camera, [camera], groups, "enter")).toBeUndefined();
  });
});

it("gives every camera shape its own outline", () => {
  const frame = { x: 0, y: 0, width: 400, height: 200 };
  const paths = [{ mask: "rect" as const, radius: 20 }, { mask: "circle" as const }, { mask: "angled" as const }, { mask: "custom" as const }].map((look) => maskPath(look, frame));
  expect(new Set(paths).size).toBe(4);
  expect(paths.every((path) => path.startsWith("M") && !/NaN|undefined/.test(path))).toBe(true);
});

it("splits long lyrics into parts", () => {
  expect(lyricParts("one\ntwo\n\nthree\nfour\nfive", 2)).toEqual(["one\ntwo", "three\nfour", "five"]);
  expect(lyricParts("one\ntwo", 2)).toEqual(["one\ntwo"]);
  expect(lyricParts("one\ntwo\nthree", 0)).toEqual(["one\ntwo\nthree"]);
});

describe("a note's footer", () => {
  it("is a last line that is only a Scripture reference", () => {
    expect(noteFooter("Pray for leaders\n1 Timothy 2:1–2")).toBe("1 Timothy 2:1–2");
    expect(noteFooter("Pray at 6:30\nCome to the hall")).toBe("");
    expect(noteFooter("John 3:16")).toBe("");
    expect(withoutFooter("Pray for leaders\n1 Timothy 2:1–2")).toBe("Pray for leaders");
    expect(packetWords("notes", { live: true, blanked: false, slide: { text: "Pray\n(James 5:16)", songTitle: "Prayer", sectionLabel: "Slide 1" } })).toMatchObject({ "notes-text": "Pray\n(James 5:16)", "notes-footer": "James 5:16" });
  });
});

describe("custom fields", () => {
  const speaker: CustomField = { id: "s", name: "Speaker Name", type: "short", sample: "Pastor John", helper: "", required: true };
  const item = { ...fieldItem("custom:s", undefined, { name: "Speaker Name", sample: "Pastor John" }), id: "1" } as ScreenItem;
  it("are asked for once, and required ones must be filled", () => {
    expect(fieldsOnScreen([item, { ...item, id: "2" } as ScreenItem], [speaker])).toEqual([speaker]);
    expect(missingFields([item], [speaker], {})).toEqual(["Speaker Name"]);
    expect(missingFields([item], [speaker], { "custom:s": "Ada" })).toEqual([]);
  });
  it("still work after the field is deleted from the list, and are no live part", () => {
    expect(fieldsOnScreen([item], [])[0]).toMatchObject({ id: "s", name: "Speaker Name", required: false });
    expect(livePartCount([item])).toBe(0);
  });
});

describe("version history", () => {
  const version = (minute: number, kind: ScreenVersion["kind"], id: string): ScreenVersion => ({ at: new Date(Date.UTC(2027, 0, 1, 9, minute)).toISOString(), kind, name: "S", items: [box(id)] });
  it("joins autosaves close together, and keeps the one before a layout change", () => {
    let list = addVersion([], version(0, "saved", "a"));
    list = addVersion(list, version(1, "auto", "b"));
    list = addVersion(list, version(2, "auto", "c"));
    expect(list.map((entry) => entry.items[0].id)).toEqual(["c", "a"]);
    list = addVersion(list, version(3, "before", "c"));
    list = addVersion(list, version(4, "auto", "d"));
    expect(list.map((entry) => `${entry.items[0].id}:${entry.kind}`)).toEqual(["d:auto", "c:before", "a:saved"]);
  });
  it("adds nothing when nothing changed, and stays small", () => {
    const list = [version(0, "saved", "a")];
    expect(addVersion(list, version(9, "auto", "a"))).toBe(list);
    let many: ScreenVersion[] = [];
    for (let at = 0; at < 50; at += 1) many = addVersion(many, version(at, "saved", String(at)));
    expect(many).toHaveLength(30);
  });
});

it("keeps groups when a screen is read back, and asks more than Free for a shaped camera", () => {
  const camera = { id: "c", kind: "camera", scene: "", x: 0, y: 0, width: 400, height: 400, groupId: "g" };
  const [screen] = readScreens([{ id: "1", name: "S", items: [camera], groups: [{ id: "g", name: "G" }, { id: "gone", name: "X" }], updatedAt: "" }]);
  expect(screen.groups).toEqual([{ id: "g", name: "G" }]);
  expect(screenPlan(screen.items)).toBe("free");
  expect(screenPlan([{ ...screen.items[0], mask: "circle" } as ScreenItem])).toBe("basic");
});
