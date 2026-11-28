import { describe, expect, it, vi } from "vitest";
import { isReferenceUploadName } from "./libraryDb";
import { dispatchNativeFileDropEvent, isReferenceMediaItem, mediaKindForPath, registerNativeFileDropHandlers } from "./mediaReferences";

const REF_NAME = "ref_0123456789abcdef0123456789abcdef.mp4";

describe("referenced media", () => {
  it("recognises virtual reference upload names only", () => {
    expect(isReferenceUploadName(REF_NAME)).toBe(true);
    expect(isReferenceUploadName("ref_123.mp4")).toBe(false);
    expect(isReferenceUploadName("media_1787647609533_intro.mp4")).toBe(false);
    expect(isReferenceUploadName("ref_0123456789abcdef0123456789abcdef")).toBe(false);
    expect(isReferenceUploadName(undefined)).toBe(false);
  });

  it("treats items with a reference source or name as referenced", () => {
    expect(isReferenceMediaItem({ source: "reference", diskFileName: REF_NAME })).toBe(true);
    expect(isReferenceMediaItem({ source: undefined, diskFileName: REF_NAME })).toBe(true);
    expect(isReferenceMediaItem({ source: "local", diskFileName: "media_1_intro.mp4" })).toBe(false);
  });

  it("detects the media kind from Windows and macOS paths", () => {
    expect(mediaKindForPath("C:\\Users\\pc\\Videos\\Sunday Intro.MP4")).toBe("video");
    expect(mediaKindForPath("/Users/pc/Pictures/welcome.jpeg")).toBe("image");
    expect(mediaKindForPath("D:\\Music\\hymn.flac")).toBe("audio");
    expect(mediaKindForPath("C:\\Docs\\sermon.pdf")).toBeNull();
    expect(mediaKindForPath("C:\\folder.v2\\noextension")).toBeNull();
  });
});

describe("native file drops with more than one screen listening", () => {
  it("gives a drop only to the screen on top", () => {
    const page = { onHover: vi.fn(), onDrop: vi.fn() };
    const editor = { onHover: vi.fn(), onDrop: vi.fn() };
    const stopPage = registerNativeFileDropHandlers(page);
    const stopEditor = registerNativeFileDropHandlers(editor);

    dispatchNativeFileDropEvent({ type: "enter", paths: ["/a.png"] });
    dispatchNativeFileDropEvent({ type: "drop", paths: ["/a.png"] });
    expect(editor.onHover).toHaveBeenCalledWith(true);
    expect(editor.onDrop).toHaveBeenCalledWith(["/a.png"]);
    expect(page.onDrop).not.toHaveBeenCalled();
    expect(page.onHover).not.toHaveBeenCalledWith(true);

    // Closing the editor hands drops back to the page.
    stopEditor();
    dispatchNativeFileDropEvent({ type: "drop", paths: ["/b.png"] });
    expect(page.onDrop).toHaveBeenCalledWith(["/b.png"]);
    stopPage();
  });

  it("turns off the highlight underneath when a new screen starts listening", () => {
    const page = { onHover: vi.fn(), onDrop: vi.fn() };
    const stopPage = registerNativeFileDropHandlers(page);
    dispatchNativeFileDropEvent({ type: "over" });
    const stopEditor = registerNativeFileDropHandlers({ onDrop: vi.fn() });
    expect(page.onHover).toHaveBeenLastCalledWith(false);
    stopEditor();
    stopPage();
  });

  it("turns the highlight off when the drag leaves", () => {
    const editor = { onHover: vi.fn(), onDrop: vi.fn() };
    const stop = registerNativeFileDropHandlers(editor);
    dispatchNativeFileDropEvent({ type: "over" });
    dispatchNativeFileDropEvent({ type: "leave" });
    expect(editor.onHover).toHaveBeenLastCalledWith(false);
    stop();
  });
});
