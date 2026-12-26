import assert from "node:assert/strict";
import { test } from "node:test";
import { findFontProblems } from "./check-fonts.mjs";

const problems = (source, file = "app/x.css") => findFontProblems(file, source).length;

test("blocks other fonts however they are written", () => {
  for (const source of [
    'a { font-family: "Inter", sans-serif; }',
    "a { font-family: monospace; }",
    "a { font: 21px/1.85 Georgia, serif; }",
    'style={{ fontFamily: "Inter" }}',
    'className="font-[Georgia]"',
    '@import url("https://fonts.googleapis.com/css2?family=Inter");',
    '@font-face { src: url("/x.ttf"); }',
    "--font-mono: Menlo, monospace;",
  ]) assert.ok(problems(source) > 0, source);
  assert.equal(problems('import { Inter, Sora } from "next/font/google";', "app/layout.tsx"), 1);
  assert.equal(problems('import { Sora } from "next/font/google";', "app/page.tsx"), 1);
});

test("allows the two shared fonts", () => {
  for (const source of [
    "a { font-family: var(--font-sans); }",
    "h1 { font-family: var(--font-heading); }",
    "button { font: inherit; font-family: inherit; }",
    "p { font: 18px/1.8 var(--font-sans); }",
    'className="font-mono font-bold font-[650]"',
  ]) assert.equal(problems(source), 0, source);
  assert.equal(problems('import { Open_Sans, Sora } from "next/font/google";', "app/layout.tsx"), 0);
});
