import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeImportedVideos } from "./importTarget.ts";

const video = (id: string, extra: object = {}) => ({
  videoId: `video-${id}`, youtubeUrl: `https://www.youtube.com/watch?v=${id}`, title: id, sortOrder: 0, enabled: true, ...extra,
});

test("sync keeps the admin's choices and hand-added videos, and only appends new ones", () => {
  const current = [
    video("aaaaaaaaaaa", { enabled: false, title: "My title" }),
    { ...video("x"), youtubeUrl: "https://example.com/manual", videoId: "manual" },
    { ...video("x"), youtubeUrl: "", title: "", videoId: "" },
  ];
  const merged = mergeImportedVideos(current, [video("aaaaaaaaaaa"), video("bbbbbbbbbbb")]);
  assert.deepEqual(merged.map((v) => v.title), ["My title", "x", "bbbbbbbbbbb"]);
  assert.equal(merged[0].enabled, false);
  assert.deepEqual(merged.map((v) => v.sortOrder), [0, 1, 2]);
});
