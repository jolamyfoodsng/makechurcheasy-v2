/**
 * designPackage.ts — turns an uploaded zip (or one HTML file) into a design the app can show:
 * one page with every picture, font, style and script inside it, and the fields and cameras found in it.
 * Runs in the admin's browser. The server checks the result again (api/src/lib/uploadedDesigns.ts).
 */
import { DESIGN_BRIDGE } from "./designBridge";

export type DesignKind = "multiview" | "countdown";
export interface DesignField { key: string; label: string; sample: string; long?: boolean; required?: boolean }
export interface DesignCamera { id: string; label: string; x: number; y: number; width: number; height: number; circle?: boolean; radius?: number; behind?: boolean }
/** The lowest plan that can use a Multi-View design. */
export type DesignPlan = "basic" | "growth";
export interface Design { id?: string; kind: DesignKind; /** Multi-View only. */ plan?: DesignPlan; name: string; description: string; fields: DesignField[]; live: string[]; cameras: DesignCamera[]; html: string }
export type Files = Map<string, Uint8Array>;

export const MAX_DESIGN_BYTES = 6_000_000;
const MAX_UNPACKED_BYTES = 40_000_000;
const BIG_PICTURE_BYTES = 300_000;

/** Words the app fills by itself. The same names as in the desktop app. */
export const LIVE_WORDS: Record<DesignKind, string[]> = {
  multiview: [
    "bible-text", "bible-reference", "bible-version", "bible-reference-version",
    "worship-title", "worship-lyrics", "worship-section", "notes-heading", "notes-text", "notes-footer",
  ],
  countdown: ["time", "hours", "minutes", "seconds", "status"],
};

// ── Zip ────────────────────────────────────────────────────────────────────

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZip(buffer: ArrayBuffer): Promise<Files> {
  const view = new DataView(buffer);
  const broken = () => new Error("The zip file is damaged. Make it again and upload it.");
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw broken();
  const files: Files = new Map();
  let at = view.getUint32(end + 16, true), total = 0;
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    if (at + 46 > buffer.byteLength || view.getUint32(at, true) !== 0x02014b50) throw broken();
    const flags = view.getUint16(at + 8, true), method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true), header = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength)).replace(/\\/g, "/");
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (name.endsWith("/") || /(^|\/)(__MACOSX\/|\.)/.test(name)) continue;
    if (flags & 1) throw new Error("The zip file has a password. Make it again without one.");
    if (method !== 0 && method !== 8) throw new Error(`"${name}" is packed in a way that cannot be read. Make an ordinary zip file.`);
    total += size;
    if (total > MAX_UNPACKED_BYTES) throw new Error(`The files are more than ${MAX_UNPACKED_BYTES / 1e6} MB unpacked.`);
    if (header + 30 > buffer.byteLength) throw broken();
    const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
    if (start + packed > buffer.byteLength) throw broken();
    const data = new Uint8Array(buffer, start, packed);
    const bytes = method === 8 ? await inflate(data).catch(() => { throw broken(); }) : data;
    if (bytes.length !== size) throw broken();
    files.set(name, bytes);
  }
  return files;
}

// ── One page with everything in it ─────────────────────────────────────────

const TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", avif: "image/avif",
  woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav",
};
const extension = (path: string) => path.split(".").pop()!.toLowerCase();
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const isOutside = (ref: string) => /^(https?:)?\/\//i.test(ref);
const isInside = (ref: string) => !ref || /^(data:|blob:|#|about:|javascript:|mailto:)/i.test(ref);

/** "../img/a.png" from "css/main.css" is "img/a.png". */
export function resolvePath(from: string, ref: string): string {
  let clean = ref.split(/[?#]/)[0];
  try { clean = decodeURIComponent(clean); } catch { /* Used as it is written. */ }
  const parts = clean.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const part of clean.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/");
}

/** Large photos become WebP no larger than the screen, which also keeps weak laptops comfortable. */
async function smaller(bytes: Uint8Array, type: string): Promise<Blob> {
  const original = new Blob([bytes as BlobPart], { type });
  if (bytes.length < BIG_PICTURE_BYTES || !/png|jpeg|webp/.test(type)) return original;
  try {
    const picture = await createImageBitmap(original);
    const scale = Math.min(1, 1920 / picture.width, 1920 / picture.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const next = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.86));
    return next && next.type === "image/webp" && next.size < original.size ? next : original;
  } catch {
    return original;
  }
}

const dataUrl = (blob: Blob) => new Promise<string>((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(String(reader.result));
  reader.onerror = () => fail(new Error("A file could not be read."));
  reader.readAsDataURL(blob);
});

class Packer {
  readonly missing = new Set<string>();
  readonly outside = new Set<string>();
  readonly used = new Set<string>();
  private urls = new Map<string, Promise<string>>();

  constructor(private files: Files) {}

  text(from: string, ref: string): string | null {
    const path = resolvePath(from, ref);
    const bytes = this.files.get(path);
    if (!bytes) { this.missing.add(path); return null; }
    this.used.add(path);
    return decode(bytes);
  }

  /** The file as an address that holds its contents. A file that is missing becomes empty. */
  async url(from: string, ref: string): Promise<string> {
    const clean = ref.trim();
    if (isInside(clean)) return ref;
    if (isOutside(clean)) { this.outside.add(clean); return ref; }
    const path = resolvePath(from, clean);
    const bytes = this.files.get(path);
    if (!bytes) { this.missing.add(path); return "data:,"; }
    this.used.add(path);
    if (!this.urls.has(path)) this.urls.set(path, smaller(bytes, TYPES[extension(path)] ?? "application/octet-stream").then(dataUrl));
    return this.urls.get(path)!;
  }

  async css(from: string, css: string, depth = 0): Promise<string> {
    const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const imported = await replaceAsync(plain, /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/g, async (whole, ref, media) => {
      if (isOutside(ref)) { this.outside.add(ref); return whole; }
      const text = depth < 5 ? this.text(from, ref) : null;
      if (text === null) return "";
      const inner = await this.css(resolvePath(from, ref), text, depth + 1);
      return media.trim() ? `@media ${media.trim()}{${inner}}` : inner;
    });
    return replaceAsync(imported, /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/g, async (_whole, double, single, bare) => `url("${await this.url(from, double ?? single ?? bare)}")`);
  }
}

async function replaceAsync(text: string, pattern: RegExp, replace: (...groups: string[]) => Promise<string>): Promise<string> {
  let result = "", at = 0;
  for (const match of text.matchAll(pattern)) {
    result += text.slice(at, match.index) + await replace(...(match as unknown as string[]));
    at = match.index + match[0].length;
  }
  return result + text.slice(at);
}

async function packPage(doc: Document, path: string, packer: Packer): Promise<void> {
  const each = <T extends Element>(selector: string, work: (el: T) => Promise<void> | void) => Promise.all([...doc.querySelectorAll<T>(selector)].map(work));
  await each<HTMLLinkElement>('link[rel~="stylesheet"][href]', async (link) => {
    const ref = link.getAttribute("href")!;
    if (isOutside(ref)) { packer.outside.add(ref); return; }
    const css = packer.text(path, ref);
    if (css === null) return;
    const style = doc.createElement("style");
    if (link.media) style.media = link.media;
    style.textContent = (await packer.css(resolvePath(path, ref), css)).replace(/<\/style/gi, "<\\/style");
    link.replaceWith(style);
  });
  // Only what was written in the page: the files above are done.
  await each<HTMLStyleElement>("style", async (style) => { if (/url\(|@import/.test(style.textContent ?? "")) style.textContent = await packer.css(path, style.textContent!); });
  await each<HTMLElement>("[style]", async (el) => {
    const css = el.getAttribute("style")!;
    if (css.includes("url(")) el.setAttribute("style", await packer.css(path, css));
  });
  await each<HTMLScriptElement>("script[src]", (script) => {
    const ref = script.getAttribute("src")!;
    if (isOutside(ref)) { packer.outside.add(ref); return; }
    const code = packer.text(path, ref);
    if (code === null) return;
    // Written into the page a script runs at once, so one that asked to wait goes to the end.
    if (script.defer || script.async) doc.body.append(script);
    for (const name of ["src", "defer", "async", "integrity", "crossorigin"]) script.removeAttribute(name);
    script.textContent = code.replace(/<\/script/gi, "<\\/script");
  });
  for (const attribute of ["src", "poster", "href", "xlink:href"]) {
    const selector = attribute === "src" ? "img[src],video[src],audio[src],source[src]" : attribute === "poster" ? "video[poster]" : "image,feImage";
    await each<Element>(selector, async (el) => {
      const ref = el.getAttribute(attribute);
      if (!ref) return;
      const url = await packer.url(path, ref);
      // Without an address a picture shows nothing; with a wrong one it shows a broken icon.
      if (url === "data:,") el.removeAttribute(attribute); else el.setAttribute(attribute, url);
    });
  }
  // One size is enough at 1920×1080.
  await each("img[srcset],source[srcset]", (el) => { if (el.tagName === "IMG") el.removeAttribute("srcset"); else el.remove(); });
  await each('link[rel~="icon"],link[rel~="preload"],link[rel~="manifest"],base', (el) => el.remove());
}

// ── Fields ─────────────────────────────────────────────────────────────────

const slug = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
const labelOf = (key: string) => { const words = key.replace(/-/g, " "); return words.charAt(0).toUpperCase() + words.slice(1); };

interface Settings { kind?: string; name?: string; description?: string; fields: Array<Partial<DesignField>> }

/** design.json (everything) or fields.json (only the fields). Both may be left out. */
function readSettings(files: Files, folder: string): Settings {
  for (const name of ["design.json", "fields.json"]) {
    const bytes = files.get(folder + name);
    if (!bytes) continue;
    let value: unknown;
    try { value = JSON.parse(decode(bytes)); } catch { throw new Error(`${name} has a mistake in it, so it cannot be read.`); }
    const settings = (Array.isArray(value) ? { fields: value } : value) as Partial<Settings> | null;
    if (!settings || typeof settings !== "object") throw new Error(`${name} should hold a list of fields.`);
    if (settings.fields !== undefined && !Array.isArray(settings.fields)) throw new Error(`"fields" in ${name} should be a list.`);
    return { ...settings, fields: settings.fields ?? [] };
  }
  return { fields: [] };
}

function findFields(doc: Document, kind: DesignKind, listed: Settings["fields"]): { fields: DesignField[]; live: string[]; unused: string[] } {
  const live = new Set<string>();
  const found = new Map<string, DesignField>();
  for (const el of doc.querySelectorAll("[data-field]")) {
    const key = slug(el.getAttribute("data-field")!);
    if (!key) continue;
    el.setAttribute("data-field", key);
    // Line breaks are only where the page has <br>, not where its code goes to a new line.
    for (const end of el.querySelectorAll("br")) end.replaceWith("\u0001");
    const sample = (el.textContent ?? "").replace(/\s+/g, " ").split("\u0001").map((line) => line.trim()).join("\n").trim();
    el.textContent = sample;
    if (LIVE_WORDS[kind].includes(key)) { live.add(key); continue; }
    if (found.has(key)) continue;
    found.set(key, { key, label: el.getAttribute("data-label") || labelOf(key), sample, ...(el.hasAttribute("data-long") ? { long: true } : {}), ...(el.hasAttribute("data-required") ? { required: true } : {}) });
  }
  for (const el of doc.querySelectorAll("[data-show-with]")) {
    const key = slug(el.getAttribute("data-show-with")!);
    el.setAttribute("data-show-with", key);
    if (LIVE_WORDS[kind].includes(key)) live.add(key);
  }
  // The file decides the order and the names; the page decides which fields there are.
  const unused: string[] = [];
  const ordered: DesignField[] = [];
  for (const entry of listed) {
    const key = slug(String(entry.key ?? entry.label ?? ""));
    const field = found.get(key);
    if (!field) { if (key && !live.has(key)) unused.push(key); continue; }
    found.delete(key);
    ordered.push({ ...field, ...(entry.label ? { label: String(entry.label) } : {}), ...(typeof entry.sample === "string" ? { sample: entry.sample } : {}), ...(entry.long ? { long: true } : {}), ...(entry.required ? { required: true } : {}) });
  }
  return { fields: [...ordered, ...found.values()], live: [...live], unused };
}

// ── Cameras ────────────────────────────────────────────────────────────────

type MeasuredBox = Omit<DesignCamera, "id">;

/** Opens the page out of sight, closed off from the dashboard, and asks it where its cameras are. */
function measureCameras(html: string): Promise<MeasuredBox[]> {
  return new Promise((done, fail) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText = "position:fixed;left:-4000px;top:0;width:1920px;height:1080px;border:0;visibility:hidden";
    const close = () => { clearTimeout(timer); window.removeEventListener("message", listen); frame.remove(); };
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      // Pages often move things into place as they open.
      if (event.data?.type === "mce-design-ready") setTimeout(() => {
        frame.contentWindow?.postMessage({ type: "mce-design", values: {}, still: true }, "*");
        frame.contentWindow?.postMessage({ type: "mce-design-measure" }, "*");
      }, 300);
      if (event.data?.type === "mce-design-boxes") { close(); done(event.data.boxes as MeasuredBox[]); }
    };
    const timer = setTimeout(() => { close(); fail(new Error("The page did not open within 15 seconds. Check its scripts and any links to other websites.")); }, 15_000);
    window.addEventListener("message", listen);
    frame.srcdoc = html;
    document.body.append(frame);
  });
}

// ── All together ───────────────────────────────────────────────────────────

export interface PackedDesign { design: Design; warnings: string[] }
const list = (items: Iterable<string>) => { const all = [...items]; return all.slice(0, 4).join(", ") + (all.length > 4 ? ` and ${all.length - 4} more` : ""); };

export async function packDesign(files: Files, fallbackName: string, chosen?: DesignKind): Promise<PackedDesign> {
  const pages = [...files.keys()].filter((path) => /\.html?$/i.test(path)).sort((a, b) => a.split("/").length - b.split("/").length);
  const path = pages.find((page) => /(^|\/)index\.html?$/i.test(page)) ?? pages[0];
  if (!path) throw new Error("There is no HTML page in this file. Put an index.html in the zip.");
  const folder = path.slice(0, path.lastIndexOf("/") + 1);
  const settings = readSettings(files, folder);
  const doc = new DOMParser().parseFromString(decode(files.get(path)!), "text/html");
  const counts = [...doc.querySelectorAll("[data-field]")].some((el) => ["time", "minutes", "seconds"].includes(slug(el.getAttribute("data-field")!)));
  const kind: DesignKind = chosen ?? (settings.kind === "countdown" || settings.kind === "multiview" ? settings.kind : counts ? "countdown" : "multiview");
  const { fields, live, unused } = findFields(doc, kind, settings.fields);

  const packer = new Packer(files);
  await packPage(doc, path, packer);
  const script = doc.createElement("script");
  script.textContent = DESIGN_BRIDGE;
  doc.head.append(script);
  const html = `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
  const size = new Blob([html]).size;
  if (size > MAX_DESIGN_BYTES) throw new Error(`The design is ${(size / 1e6).toFixed(1)} MB with its pictures and fonts. The limit is ${MAX_DESIGN_BYTES / 1e6} MB. Use smaller pictures or a shorter video.`);

  const ids = new Set<string>();
  const cameras = kind === "countdown" ? [] : (await measureCameras(html)).map((box, index): DesignCamera => {
    const label = box.label || `Camera ${index + 1}`;
    let id = slug(label) || `camera-${index + 1}`;
    while (ids.has(id)) id += "-2";
    ids.add(id);
    const [x, y, width, height] = [box.x, box.y, box.width, box.height].map(Math.round);
    return { id, label, x, y, width, height, ...(box.circle ? { circle: true } : box.radius ? { radius: Math.round(box.radius) } : {}), ...(box.behind ? { behind: true } : {}) };
  });

  const known = new Set([...packer.used, path, `${folder}design.json`, `${folder}fields.json`]);
  const unusedFiles = [...files.keys()].filter((file) => !known.has(file) && TYPES[extension(file)]);
  const warnings = [
    packer.missing.size ? `Not in the zip: ${list(packer.missing)}. These parts will be empty.` : "",
    packer.outside.size ? `From other websites: ${list(packer.outside)}. These will not show without internet. Put the files in the zip instead.` : "",
    unusedFiles.length ? `In the zip but not used by the page: ${list(unusedFiles)}. Files named only inside a script are not found.` : "",
    unused.length ? `In the fields file but not in the page: ${list(unused)}. Add data-field="${unused[0]}" to an element.` : "",
    fields.length + live.length === 0 ? 'No fields found. Add data-field="title" to the words people should be able to change.' : "",
    kind === "multiview" && !cameras.length ? 'No camera found. Add data-camera="Main camera" to the box where a camera goes.' : "",
    kind === "countdown" && !live.some((key) => key !== "status") ? 'The time is not on the page. Add data-field="time" to an element.' : "",
  ].filter(Boolean);
  const title = doc.title.trim();
  return { design: { kind, name: String(settings.name || title || fallbackName).slice(0, 80), description: String(settings.description ?? "").slice(0, 300), fields, live, cameras, html }, warnings };
}

export async function readDesignFile(file: File, chosen?: DesignKind): Promise<PackedDesign> {
  const buffer = await file.arrayBuffer();
  const isZip = buffer.byteLength > 4 && new DataView(buffer).getUint32(0, true) === 0x04034b50;
  if (!isZip && !/\.html?$/i.test(file.name)) throw new Error("Choose a .zip file, or one .html file.");
  return packDesign(isZip ? await readZip(buffer) : new Map([["index.html", new Uint8Array(buffer)]]), labelOf(slug(file.name.replace(/\.[^.]+$/, ""))), chosen);
}
