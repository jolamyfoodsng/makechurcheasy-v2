/** Categories, sorting and picture helpers for the Broadcast Graphics page. */
import i18n from "../../i18n";
import { graphicAddedAt, isNewGraphic, splitNewGraphics } from "../../lowerthirds/graphicCategory";
import type { BroadcastTheme } from "../../lowerthirds/broadcastPreviewHtml";
import { offloadImageToDisk, type SavedBroadcastGraphic } from "../../services/broadcastGraphicsStorage";

export type GraphicCategory = SavedBroadcastGraphic["category"];
export type CategoryFilter = "all" | GraphicCategory;
export type LibrarySort = "mixed" | "newest" | "oldest" | "name-asc" | "name-desc";
export type SavedSort = "recent" | "stale" | "name-asc" | "name-desc";

/** Small seeded random generator, so the mixed order stays put while the page is open. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * "All" view: mix the library so it doesn't open on a wall of one kind (e.g. 25 speaker
 * straps). Each category is shuffled, then categories take turns (speaker, giving, quote,
 * welcome, …) in a shuffled order, so every kind shows up near the top.
 */
function mixAcrossCategories<T>(items: T[], categoryOf: (item: T) => string, seed: number): T[] {
  const rand = seededRandom(seed);
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = categoryOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  const queues = shuffled([...groups.values()], rand).map((group) => shuffled(group, rand));
  const out: T[] = [];
  while (queues.some((q) => q.length)) {
    for (const q of queues) {
      const next = q.shift();
      if (next !== undefined) out.push(next);
    }
  }
  return out;
}
// Every category a graphic can be filed under. The library only shows the pills that
// have graphics in them (see visibleCategoryTabs), so empty categories never appear.
export const CATEGORY_TABS: { key: CategoryFilter; label: string }[] = [
  { key: "all", get label() { return i18n.t("ui.all"); } },
  { key: "speaker", get label() { return i18n.t("ui.speaker"); } },
  { key: "service", get label() { return i18n.t("ui.service"); } },
  { key: "welcome", get label() { return i18n.t("ui.welcome"); } },
  { key: "giving", get label() { return i18n.t("ui.giving"); } },
  { key: "subscribe", get label() { return i18n.t("ui.subscribe"); } },
  { key: "announcements", get label() { return i18n.t("ui.announcements"); } },
  { key: "countdown", get label() { return i18n.t("ui.countdown"); } },
  { key: "social", get label() { return i18n.t("ui.socialMedia"); } },
  { key: "branding", get label() { return i18n.t("ui.logoBranding"); } },
  { key: "scripture", get label() { return i18n.t("ui.scripture"); } },
  { key: "quotes", get label() { return i18n.t("ui.quotes"); } },
  { key: "others", get label() { return i18n.t("ui.others"); } },
];

const CATEGORY_KEYS = new Set<string>(CATEGORY_TABS.map((c) => c.key).filter((k) => k !== "all"));

export function getTemplateCategory(theme: BroadcastTheme): GraphicCategory {
  // Graphics that name their own library category (e.g. the Sunday graphics) use it as-is.
  const own = String((theme as { graphicCategory?: string }).graphicCategory || "").toLowerCase();
  if (CATEGORY_KEYS.has(own)) return own as GraphicCategory;
  const tags = (theme.tags || []).map((t) => t.toLowerCase());
  const id = theme.id.toLowerCase();
  const name = theme.name.toLowerCase();

  if (tags.includes("speaker") || theme.category === "speaker") return "speaker";
  if (
    tags.includes("welcome") ||
    name.includes("welcome") ||
    id.includes("join") ||
    id.includes("guest") ||
    id.includes("connect")
  )
    return "welcome";
  if (
    tags.includes("giving") ||
    name.includes("giving") ||
    id.includes("give") ||
    id.includes("tithe") ||
    id.includes("offering")
  )
    return "giving";
  if (tags.includes("subscribe") || id.includes("sub-") || id.includes("subscribe"))
    return "subscribe";
  if (
    tags.includes("announcement") ||
    name.includes("announcement") ||
    id.includes("service-times") ||
    id.includes("kids-checkin") ||
    id.includes("event") ||
    id.includes("baptism")
  )
    return "announcements";
  if (tags.includes("countdown") || name.includes("countdown") || id.includes("countdown"))
    return "countdown";
  if (
    tags.includes("social") ||
    name.includes("social") ||
    id.includes("handle") ||
    id.includes("website")
  )
    return "social";
  if (tags.includes("scripture") || theme.category === "bible" || id.includes("prayer"))
    return "scripture";
  if (tags.includes("quote") || name.includes("quote") || id.includes("quote"))
    return "quotes";
  return "others";
}

/** Read an uploaded logo / picture as a data URL, downscaled so saved graphics stay light. */
export function readImageForGraphic(file: File, maxSide = 600): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error || new Error(i18n.t("ui.unableToReadImage")));
    reader.onload = () => {
      const src = String(reader.result || "");
      if (file.type === "image/svg+xml") { void offloadImageToDisk(src).then(resolve); return; }
      const img = new Image();
      img.onerror = () => reject(new Error(i18n.t("ui.unableToLoadImage")));
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * k));
        canvas.height = Math.max(1, Math.round(img.height * k));
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(src); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        void offloadImageToDisk(canvas.toDataURL("image/png")).then(resolve);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function categoryLabel(category: string): string {
  return CATEGORY_TABS.find((c) => c.key === category)?.label ?? "Others";
}

/** The library after search, category and sorting. `closed` graphics (plan full, not in the Dock) go last. */
export function arrangeTemplates(
  templates: BroadcastTheme[],
  { category, query, sort, seed, closed }: { category: CategoryFilter; query: string; sort: LibrarySort; seed: number; closed: (id: string) => boolean },
): BroadcastTheme[] {
  const q = query.trim().toLowerCase();
  let list = templates.filter((t) => category === "all" || getTemplateCategory(t) === category);
  if (q) {
    list = list.filter((t) =>
      t.name.toLowerCase().includes(q)
      || (t.description?.toLowerCase().includes(q) ?? false)
      || (t.tags?.some((tag) => tag.toLowerCase().includes(q)) ?? false)
      || ("new".startsWith(q) && isNewGraphic(t)));
  }
  if (sort === "name-asc" || sort === "name-desc") {
    list.sort((a, b) => (sort === "name-asc" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)));
  } else if (sort === "newest" || sort === "oldest") {
    // Graphics with a date (the newest additions) by date; the rest keep the library order.
    list = list
      .map((t, i) => ({ t, i, at: graphicAddedAt(t) }))
      .sort((a, b) => (b.at - a.at) || (a.i - b.i))
      .map((d) => d.t);
    if (sort === "oldest") list.reverse();
  } else {
    // Recent additions first, then the rest. "All" is mixed across categories.
    const { fresh, rest } = splitNewGraphics(list, (t) => t);
    list = category === "all" && !q
      ? [...mixAcrossCategories(fresh, getTemplateCategory, seed), ...mixAcrossCategories(rest, getTemplateCategory, seed)]
      : [...fresh, ...rest];
  }
  return [...list.filter((t) => !closed(t.id)), ...list.filter((t) => closed(t.id))];
}
