/**
 * Runs after `vite build`. Removes files the app never loads and fonts that
 * were written twice, so the installer stays small. Nothing here is downloaded
 * later: everything the app uses stays inside it.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const dist = path.resolve(__dirname, "..", "dist");
const assets = path.join(dist, "assets");
let saved = 0;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function remove(file) {
  saved += fs.statSync(file).size;
  fs.rmSync(file);
}

// 1. Phone remote: its start-up file only asks for the "canvaskit" engine.
const canvaskit = path.join(dist, "mobile", "canvaskit");
const bootstrap = path.join(dist, "mobile", "flutter_bootstrap.js");
if (fs.existsSync(bootstrap)) {
  const renderers = new Set(
    [...fs.readFileSync(bootstrap, "utf8").matchAll(/"renderer":"([a-z]+)"/g)].map((match) => match[1]),
  );
  const onlyCanvaskit = renderers.size === 1 && renderers.has("canvaskit");
  for (const file of walk(canvaskit)) {
    const name = path.basename(file);
    if (name.endsWith(".symbols") || (onlyCanvaskit && /^(skwasm|wimp)/.test(name))) remove(file);
  }
}

// 2. The background remover loads this engine from its own address, never from here.
for (const file of walk(assets)) {
  if (/^ort-wasm-.*\.jsep-.*\.wasm$/.test(path.basename(file))) remove(file);
}

// 3. Fonts: Vite writes a second copy into assets/. Point the CSS at the
//    original in fonts/, which the overlay pages also use.
const isFont = (file) => /\.(ttf|otf|woff2?)$/i.test(file);
const digest = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const originals = new Map(walk(path.join(dist, "fonts")).filter(isFont).map((file) => [digest(file), file]));
const replacements = new Map();
for (const file of walk(assets).filter(isFont)) {
  const original = originals.get(digest(file));
  if (original) {
    const url = path.relative(dist, original).split(path.sep).map(encodeURIComponent).join("/");
    replacements.set(path.basename(file), `/${url}`);
  }
}
const textFiles = walk(assets).filter((file) => /\.(css|js|mjs)$/.test(file));
const stillNamed = new Set();
for (const file of textFiles) {
  const before = fs.readFileSync(file, "utf8");
  let after = before;
  if (file.endsWith(".css")) {
    after = before.replace(/url\((["']?)(?:\/assets\/|\.\/)?([^"')/]+)\1\)/g, (whole, _quote, name) =>
      replacements.has(name) ? `url("${replacements.get(name)}")` : whole);
    if (after !== before) fs.writeFileSync(file, after);
  }
  for (const name of replacements.keys()) if (after.includes(name)) stillNamed.add(name);
}
for (const name of replacements.keys()) {
  if (!stillNamed.has(name)) remove(path.join(assets, name));
}

console.log(`[slim-dist] Removed ${(saved / 1048576).toFixed(1)} MB of unused and repeated files; ${stillNamed.size} repeated fonts kept.`);
