/**
 * liveEntry.ts — the page OBS shows for a Multi-View screen (public/mce-multiview-screen.html).
 * Built into public/multiview-screen.js by scripts/build-theme-renderer.mjs.
 *
 * The screen itself is in the address, and the words come from the local relay every overlay uses.
 * It draws only when something changes, so it costs almost nothing while it waits.
 */

import { packetWords, withoutFooter, type LiveWords } from "./livePacket";
import type { LiveItem, LiveScreen } from "./screenLook";
import type { FieldId, FieldSource } from "./screenModel";
import { panelStyle, pictureStyle, rulesPass, type PlayAnimation } from "./screenShapes";
import { fitWords, lyricParts, splitsLyrics, wordFont, wordParts, wordsClass, wordsStyle, type WordsItem } from "./screenWords";

declare const __SCREEN_CSS__: string;

const CHANNELS: FieldSource[] = ["bible", "worship", "notes"];
/** Words tested in the app are only for the service they were tested for. */
const SEED_MS = 6 * 60 * 60 * 1000;
const FIELD_VALUES_KEY = "mce-multiview-field-values-v1";
const stage = document.getElementById("stage")!;

let seeds: LiveWords = {};
const live: Partial<Record<FieldSource, LiveWords>> = {};
let typed: LiveWords = {};
let typedAt = 0;
let part: { text: string; index: number } | null = null;
const revisions: Record<string, number> = {};

interface Drawn { item: LiveItem; el: HTMLElement; box?: HTMLElement; video?: HTMLVideoElement; text?: string; shown?: boolean; moving?: Animation }
let drawn: Drawn[] = [];

const style = document.createElement("style");
style.textContent = __SCREEN_CSS__;
document.head.append(style);

const wordsOf = (field: FieldId): string => {
  const source = field.slice(0, field.indexOf("-")) as FieldSource;
  // Once the Dock has spoken, a field it left empty stays empty.
  const words = field.startsWith("custom:") ? (typedAt ? typed : { ...seeds, ...typed }) : live[source] ?? seeds;
  return words[field] ?? "";
};

function textFor(item: LiveItem): string {
  if (item.kind === "text") return item.text;
  if (item.kind !== "field") return "";
  const text = wordsOf(item.field);
  if (item.noFooter) return withoutFooter(text);
  if (!splitsLyrics(item)) return text;
  const parts = lyricParts(text, item.maxLines);
  return parts[part?.text === text ? Math.min(part.index, parts.length - 1) : 0];
}

function fillWords(box: HTMLElement, item: WordsItem, text: string): void {
  const block = document.createElement("div");
  for (const line of text.split("\n")) {
    const row = document.createElement("p");
    for (const piece of wordParts(line, item.highlight)) {
      const el = document.createElement(piece.strong ? "em" : "span");
      el.textContent = piece.text;
      if (piece.color) el.style.color = piece.color;
      row.append(el);
    }
    block.append(row);
  }
  box.replaceChildren(block);
  fitWords(box, item);
}

function play(entry: Drawn, animation: PlayAnimation, leaving: boolean): Animation {
  entry.moving?.cancel();
  entry.el.style.transformOrigin = animation.origin;
  const rest = { opacity: 1, transform: "none" };
  const away = { ...rest, ...animation.away };
  const moving = entry.el.animate(leaving ? [rest, away] : [away, rest], { ...animation.options, fill: leaving ? "both" : "backwards" });
  entry.moving = moving;
  return moving;
}

/** Shows, changes or hides everything that the words decide. */
function update(): void {
  for (const entry of drawn) {
    const { item, el, box } = entry;
    const text = textFor(item);
    const shown = (!item.rules || rulesPass(item.rules, (field) => Boolean(wordsOf(field)))) && (item.kind !== "field" || Boolean(text));
    const first = entry.shown === undefined;

    if (!shown) {
      if (entry.shown && item.exit) {
        // The old words stay while they leave.
        const moving = play(entry, item.exit, true);
        moving.onfinish = () => { el.style.visibility = "hidden"; moving.cancel(); };
      } else if (entry.shown !== false) el.style.visibility = "hidden";
      entry.shown = false;
      continue;
    }

    const changed = Boolean(box) && entry.text !== text;
    if (changed) {
      entry.text = text;
      fillWords(box!, item as WordsItem, text);
    }
    if (!entry.shown) {
      entry.moving?.cancel();
      el.style.visibility = "visible";
      if (!first) {
        if (item.enter) play(entry, item.enter, false);
        else if (item.kind === "field") box!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
      }
    } else if (changed && !first) box!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    entry.shown = true;
  }
}

function makeContent(item: LiveItem): Pick<Drawn, "box" | "video"> & { content: HTMLElement } {
  const content = document.createElement("div");
  if (item.kind === "panel") {
    content.className = "mvs-panel";
    Object.assign(content.style, panelStyle(item, item));
  } else if (item.kind === "frame") {
    content.className = "mvs-panel";
    content.style.backgroundImage = item.image;
  } else if (item.kind === "image" || item.kind === "video") {
    content.className = "mvs-picture";
    const media = document.createElement(item.kind === "video" ? "video" : "img");
    media.className = "mvs-media";
    Object.assign(media.style, pictureStyle(item));
    if (media instanceof HTMLVideoElement) {
      const muted = item.muted !== false;
      Object.assign(media, { muted, loop: item.loop !== false, autoplay: true, playsInline: true, volume: (item.volume ?? 100) / 100 });
    }
    // A picture that was deleted leaves its place empty instead of a broken-picture sign.
    media.onerror = () => { media.style.display = "none"; };
    media.src = item.url;
    content.append(media);
    return { content, video: media instanceof HTMLVideoElement ? media : undefined };
  } else if (item.kind === "field" || item.kind === "text") {
    content.className = wordsClass(item);
    Object.assign(content.style, wordsStyle(item, item.weight));
    return { content, box: content };
  }
  return { content };
}

/** Wraps an item in the cut-outs of the cameras in front of it, each over the whole screen. */
function cutOut(el: HTMLElement, item: LiveItem): HTMLElement {
  let outer = el;
  const wrap = (values: Record<string, string>) => {
    const layer = document.createElement("div");
    layer.className = "mvs-cut";
    for (const [name, value] of Object.entries(values)) layer.style.setProperty(name, value);
    layer.append(outer);
    outer = layer;
  };
  for (const clip of item.clips ?? []) wrap({ "clip-path": clip });
  for (const cut of item.cuts ?? []) {
    wrap({
      "-webkit-mask-image": `url("${encodeURI(cut.url)}"), linear-gradient(#000, #000)`,
      "-webkit-mask-size": `${cut.width}px ${cut.height}px, 100% 100%`, "-webkit-mask-position": `${cut.x}px ${cut.y}px, 0 0`,
      "-webkit-mask-repeat": "no-repeat", "-webkit-mask-composite": "xor",
    });
  }
  return outer;
}

function draw(items: LiveItem[]): void {
  const layers: HTMLElement[] = [];
  drawn = items.map((item) => {
    const el = document.createElement("div");
    el.className = "mvs-item";
    Object.assign(el.style, { left: `${item.x}px`, top: `${item.y}px`, width: `${item.width}px`, height: `${item.height}px` });
    const { content, box, video } = makeContent(item);
    if (item.opacity !== undefined) content.style.opacity = String(item.opacity);
    el.append(content);
    layers.push(cutOut(el, item));
    return { item, el, box, video };
  });
  stage.replaceChildren(...layers);
  update();

  // The words are measured again once their own font has arrived.
  const current = drawn;
  for (const entry of drawn) {
    const { item, box } = entry;
    if (!box || (item.kind !== "field" && item.kind !== "text")) continue;
    document.fonts.load(`${item.italic ? "italic " : ""}${item.weight} 40px ${wordFont(item)}`).then(() => {
      if (drawn === current) fitWords(box, item);
    }, () => undefined);
  }
}

/** Words typed in the Dock are saved, so they are back after OBS or the app restarts. */
async function readTyped(scope: string): Promise<void> {
  try {
    const answer = await fetch(`/api/dock-settings?scope=${encodeURIComponent(scope)}`, { cache: "no-store" });
    if (!answer.ok) return;
    let saved = (await answer.json() as { values?: Record<string, unknown> }).values?.[FIELD_VALUES_KEY];
    if (typeof saved === "string") saved = JSON.parse(saved);
    const values = (saved as { values?: LiveWords } | undefined)?.values;
    if (values && !typedAt) { typed = values; update(); }
  } catch { /* The Dock sends them too. */ }
}

function readScreen(): void {
  try {
    const raw = location.hash.replace(/^#screen=/, "");
    const screen = raw ? JSON.parse(decodeURIComponent(raw)) as LiveScreen : { items: [] };
    seeds = screen.words && Date.now() - (screen.at ?? 0) < SEED_MS ? screen.words : {};
    draw(screen.items);
    if (screen.items.some((item) => (item.kind === "field" && item.field.startsWith("custom:")) || item.rules)) void readTyped(screen.scope ?? "device");
  } catch (error) {
    console.warn("[MultiviewScreen] The screen could not be read:", error);
  }
}

function receive(raw: string): void {
  let packet: { channel?: unknown; type?: unknown; revision?: unknown; data?: Record<string, unknown> };
  try { packet = JSON.parse(raw); } catch { return; }
  if (packet?.type !== "overlay-update" || !packet.data) return;
  const channel = String(packet.channel);
  const source = CHANNELS.find((entry) => entry === channel);
  const next = source ? packetWords(source, packet.data) : null;
  if (!next && channel !== "multiview-fields" && channel !== "multiview-part") return;
  // A late message must never replace a newer one.
  const revision = Number(packet.data.revision ?? packet.revision ?? packet.data.timestamp ?? 0);
  if (revision && revision < (revisions[channel] ?? 0)) return;
  if (revision) revisions[channel] = revision;
  if (source && next) live[source] = next;
  else if (channel === "multiview-fields") { typed = (packet.data.values ?? {}) as LiveWords; typedAt = revision || 1; }
  else part = { text: String(packet.data.text ?? ""), index: Number(packet.data.index) || 0 };
  update();
}

function connect(attempt = 0): void {
  const again = () => setTimeout(() => connect(attempt + 1), Math.min(10_000, 500 * 2 ** Math.min(attempt, 5)));
  try {
    const socket = new WebSocket("ws://127.0.0.1:17891");
    socket.onopen = () => { attempt = 0; };
    socket.onmessage = (event) => receive(String(event.data));
    socket.onclose = again;
  } catch {
    again();
  }
}

// Going live plays the entrances, and starts again the videos set to do so.
addEventListener("obsSourceActiveChanged", (event) => {
  if (!(event as CustomEvent<{ active?: boolean }>).detail?.active) return;
  for (const entry of drawn) {
    if (entry.video && "restart" in entry.item && entry.item.restart) { entry.video.currentTime = 0; void entry.video.play().catch(() => undefined); }
    if (entry.shown && entry.item.enter) play(entry, entry.item.enter, false);
  }
});
// A video nobody can see does not use the computer.
addEventListener("obsSourceVisibleChanged", (event) => {
  const visible = (event as CustomEvent<{ visible?: boolean }>).detail?.visible;
  for (const { video, item } of drawn) {
    if (!video) continue;
    if (visible === false) video.pause();
    else if (!video.ended || ("loop" in item && item.loop !== false)) void video.play().catch(() => undefined);
  }
});

// OBS shares one browser zoom between the Dock and this page: always fill the page's own size.
function fitStage(): void {
  stage.style.transform = `scale(${innerWidth / 1920}, ${innerHeight / 1080})`;
}

fitStage();
addEventListener("resize", fitStage);
readScreen();
addEventListener("hashchange", readScreen);
connect();
