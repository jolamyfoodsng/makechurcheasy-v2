import { describe, expect, it, vi } from "vitest";
import { isCountdownLocked } from "../countdowns/timeLocks";
import { fieldsOnScreen, missingFields } from "../multiview/screens/screenFields";
import { planHasScreen } from "../multiview/screens/screenModel";
import { designMessage } from "./designTime";
import { designCountdown, designScreen, readDesigns, syncDesigns, type DesignStore, type UploadedDesign } from "./uploadedDesigns";

const design = (over: Partial<UploadedDesign> = {}): UploadedDesign => ({
  id: "guest", kind: "multiview", name: "Guest", version: 1, live: ["bible-reference"],
  fields: [{ key: "speaker", label: "Speaker", sample: "John", required: true }, { key: "title", label: "Title", sample: "Light", long: true }],
  cameras: [{ id: "main", label: "Main", x: 0, y: 0, width: 800, height: 600 }, { id: "back", label: "Back", x: 0, y: 0, width: 1920, height: 1080, behind: true }], ...(over.kind === "countdown" ? {} : { plan: "growth" as const }), ...over,
});
function store(list: UploadedDesign[], saved: UploadedDesign[] | null, page: (id: string) => unknown = (id) => ({ version: list.find((d) => d.id === id)!.version, html: "<p>" })) {
  return {
    fetchJson: vi.fn(async (path: string) => (path === "/api/designs" ? { designs: list } : page(path.split("/").pop()!))),
    read: async () => saved && readDesigns({ designs: saved }), savePage: vi.fn(async () => {}), saveList: vi.fn(async (_: UploadedDesign[]) => {}),
  } satisfies DesignStore;
}

describe("uploaded designs", () => {
  it("downloads a new version once, and nothing when up to date", async () => {
    const first = store([design()], []);
    await syncDesigns(first);
    expect(first.savePage).toHaveBeenCalledWith("mce-design-guest", "<p>");
    expect(first.saveList).toHaveBeenCalledWith([design()]);
    const second = store([design()], [design()]);
    await syncDesigns(second);
    expect(second.savePage).not.toHaveBeenCalled();
    expect(second.saveList).not.toHaveBeenCalled();
  });

  it("keeps the old version when a download fails, and never lists a page it does not have", async () => {
    const fails = store([design({ version: 2 }), design({ id: "fresh" })], [design()], () => { throw new Error("offline"); });
    await syncDesigns(fails);
    expect(fails.saveList).not.toHaveBeenCalled();
  });

  it("retires a design that is gone, and changes nothing when the saved list or answer is unreadable", async () => {
    const gone = store([], [design()]);
    await syncDesigns(gone);
    expect(gone.saveList).toHaveBeenCalledWith([{ ...design(), retired: true }]);
    await expect(syncDesigns(store([], null))).rejects.toThrow();
    await expect(syncDesigns({ ...gone, fetchJson: async () => ({ error: "x" }) })).rejects.toThrow();
  });

  it("leaves out damaged entries and unsafe ids", () => {
    expect(readDesigns({ designs: [null, { id: "../x", kind: "multiview", name: "a", version: 1 }, design()] })).toEqual([design()]);
  });

  it("becomes a screen with its cameras, fields and live words", () => {
    const screen = designScreen(design());
    expect(screen.items.slice(0, 3).map(({ kind, name }) => name ?? kind)).toEqual(["Back", "page", "Main"]);
    const fields = fieldsOnScreen(screen.items, []);
    expect(fields.map(({ name, type, required }) => [name, type, required])).toEqual([["Speaker", "short", true], ["Title", "long", false]]);
    expect(missingFields(screen.items, [], {})).toHaveLength(0);
    expect(missingFields(screen.items, [], { "custom:design-guest-speaker": " " })).toHaveLength(1);
  });

  it("follows the plan the admin chose, whatever is on the screen", () => {
    const has = (plan: string, over: Partial<UploadedDesign>) => planHasScreen(plan, designScreen(design(over)).items);
    expect([has("free", { plan: "basic" }), has("basic", { plan: "basic" }), has("basic", { plan: "growth" }), has("growth", { plan: "growth" })]).toEqual([false, true, false, true]);
    expect(readDesigns({ designs: [{ ...design(), plan: undefined }] })[0].plan).toBe("growth");
  });

  it("saves a changed plan without downloading the page again", async () => {
    const changed = store([design({ plan: "basic" })], [design()]);
    await syncDesigns(changed);
    expect(changed.savePage).not.toHaveBeenCalled();
    expect(changed.saveList.mock.calls[0][0][0].plan).toBe("basic");
  });

  it("becomes a timer that is open only on plans with every design", () => {
    const cd = designCountdown(design({ kind: "countdown" }));
    expect(cd.design).toMatchObject({ page: "/uploads/mce-design-guest.html?v=1", words: { speaker: "John", title: "Light" } });
    expect([isCountdownLocked(cd, 3), isCountdownLocked(cd, -1)]).toEqual([true, false]);
  });

  it("tells the page the time", () => {
    const base = { duration: 600, warning: 60, danger: 10, paused: false, overLabel: "OVER", timeUp: false };
    expect(designMessage({ a: "b" }, { ...base, seconds: 300 })).toMatchObject({ state: "running", progress: 0.5, values: { a: "b", time: "05:00", status: "" } });
    expect(designMessage({}, { ...base, seconds: 5 }).state).toBe("danger");
    expect(designMessage({}, { ...base, seconds: -65 })).toMatchObject({ state: "over", progress: 1, values: { time: "-01:05", status: "OVER" } });
    expect(designMessage({}, { ...base, seconds: 0, timeUp: true }).state).toBe("over");
    expect(designMessage({}, { ...base, seconds: 3661 }).values.time).toBe("1:01:01");
  });
});
