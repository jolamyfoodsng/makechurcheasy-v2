import { describe, expect, it, vi } from "vitest";
import { createStableHandlers } from "./memoHandlers";

describe("handlers that do not cause a redraw", () => {
  it("stay the same function while the page passes new ones", () => {
    const swap = createStableHandlers();
    const first = swap({ onPick: () => 1, verse: 4 });
    const second = swap({ onPick: () => 2, verse: 4 });
    expect(second.onPick).toBe(first.onPick);
    expect(second.verse).toBe(4);
  });

  it("always call the newest one, with its arguments and answer", () => {
    const swap = createStableHandlers();
    const old = vi.fn();
    const handler = swap({ onPick: old }).onPick as (...args: unknown[]) => unknown;
    const newest = vi.fn(() => "sent");
    swap({ onPick: newest });
    expect(handler(5, true)).toBe("sent");
    expect(newest).toHaveBeenCalledWith(5, true);
    expect(old).not.toHaveBeenCalled();
  });

  it("do nothing once the page stops passing one, and keep other values as they are", () => {
    const swap = createStableHandlers();
    const handler = swap({ onPick: () => 1, look: null }).onPick as () => unknown;
    const verses = [1, 2];
    expect(swap({ verses })).toEqual({ verses });
    expect(swap({ verses }).verses).toBe(verses);
    expect(handler()).toBeUndefined();
  });
});
