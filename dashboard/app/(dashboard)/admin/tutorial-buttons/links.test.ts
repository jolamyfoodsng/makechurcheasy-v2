import assert from "node:assert/strict";
import { test } from "node:test";
import { isHttpsLink } from "./links.ts";

test("accepts https links and an empty box", () => {
  assert.equal(isHttpsLink("https://youtu.be/AbC_123-xYz?t=16"), true);
  assert.equal(isHttpsLink("  "), true);
});

test("rejects everything else", () => {
  for (const bad of ["http://youtu.be/a", "youtu.be/a", "javascript:alert(1)", "https://localhost/a", "https://youtu.be/a b"]) {
    assert.equal(isHttpsLink(bad), false, bad);
  }
});
