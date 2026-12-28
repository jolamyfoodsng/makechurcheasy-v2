/**
 * Fails when a page uses any font other than the site's two:
 *   text = Open Sans (--font-sans), headings = Sora (--font-heading).
 *
 * Runs before every build and with `npm run lint`. To change a font, change it once in
 * app/layout.tsx and here, never on a page.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ALLOWED_FONTS = ["Open_Sans", "Sora"];

/** Not page text: these draw or store graphics shown on church screens, where fonts are a design choice. */
const SCREEN_GRAPHICS = new Set([
  "app/(dashboard)/admin/broadcast-graphics/page.tsx",
  "app/(dashboard)/admin/production-themes/page.tsx",
  "app/(dashboard)/admin/announcements/types.ts",
  "app/(dashboard)/church-profile/page.tsx",
  "src/components/announcement/CustomHtmlFrame.tsx",
  "src/components/countdowns/CountdownPreview.tsx",
  "src/components/countdowns/CountdownSettings.tsx",
  "src/lib/countdowns/obs.ts",
  "src/lib/countdowns/types.ts",
]);

const SHARED = /^(inherit|var\(--font-(sans|heading|display|serif|body|mono|open-sans)\))( *!important)?$/;

export function findFontProblems(file, source) {
  if (SCREEN_GRAPHICS.has(file)) return [];
  const problems = [];
  const add = (index, message) => problems.push({ line: source.slice(0, index).split("\n").length, message });
  const each = (pattern, check) => {
    for (const match of source.matchAll(pattern)) check(match);
  };

  each(/(?<![\w-])font-family\s*:\s*([^;}\n]+)/g, (m) => {
    if (!SHARED.test(m[1].trim())) add(m.index, `font-family: ${m[1].trim()}`);
  });
  each(/(?<![\w-])fontFamily\s*[:=]\s*\{?\s*(["'`])(.*?)\1/g, (m) => {
    if (!SHARED.test(m[2].trim())) add(m.index, `fontFamily: ${m[2]}`);
  });
  // The short form: "font: 14px/1.6 Georgia, serif"
  each(/(?<![\w-])font\s*:\s*["'`]?([^;}\n"'`]*\d(?:px|r?em|%)[^;}\n]*)/g, (m) => {
    const family = m[1].replace(/^.*?\d(?:px|r?em|%)(?:\s*\/\s*[\w.%]+)?\s*/, "").replace(/["'`,\s]+$/, "");
    if (!SHARED.test(family)) add(m.index, `font: ${m[1].trim()}`);
  });
  each(/(?<![\w-])font-\[(?!\d)([^\]]+)\]/g, (m) => {
    if (!/^(family-name:)?var\(--font-(sans|heading)\)$/.test(m[1])) add(m.index, `font-[${m[1]}]`);
  });
  each(/@font-face|fonts\.(googleapis|gstatic)\.com|next\/font\/local/g, (m) => add(m.index, `loads its own font (${m[0]})`));
  each(/import\s*\{([^}]*)\}\s*from\s*["']next\/font\/google["']/g, (m) => {
    if (file !== "app/layout.tsx") return add(m.index, "fonts are loaded only in app/layout.tsx");
    for (const name of m[1].split(",").map((part) => part.trim()).filter(Boolean)) {
      if (!ALLOWED_FONTS.includes(name)) add(m.index, `loads ${name}`);
    }
  });
  // The shared names may only point at the two fonts.
  each(/(--font-(?:sans|heading|display|serif|body|mono|open-sans))\s*:\s*([^;}\n]+)/g, (m) => {
    if (!/^var\(--font-(sans|heading|face-text|face-heading)\)(, sans-serif)?$/.test(m[2].trim())) add(m.index, `${m[1]}: ${m[2].trim()}`);
  });
  return problems;
}

function* sourceFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (/\.(css|tsx?|jsx?|mjs)$/.test(entry.name) && !/\.test\./.test(entry.name)) yield path;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let count = 0;
  for (const dir of ["app", "src"]) {
    for (const path of sourceFiles(join(ROOT, dir))) {
      const file = relative(ROOT, path).split("\\").join("/");
      for (const problem of findFontProblems(file, readFileSync(path, "utf8"))) {
        count += 1;
        console.error(`${file}:${problem.line}  ${problem.message}`);
      }
    }
  }
  if (count) {
    console.error(`\n${count} font problem${count === 1 ? "" : "s"}. Pages use two fonts only: var(--font-sans) for text and var(--font-heading) for headings.`);
    process.exit(1);
  }
  console.log("Fonts OK: Open Sans for text, Sora for headings.");
}
