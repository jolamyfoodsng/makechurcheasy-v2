/**
 * uploadedDesigns.ts — Multi-View screens and countdowns uploaded in the admin dashboard.
 *
 * The app (not the Dock, which cannot write files) downloads each design's page once per version,
 * saves it as /uploads/mce-design-<id>.html for OBS, and only then lists it in the file the Dock
 * reads. So a design that shows in the Dock always works, also offline.
 */
import { createDefaultCountdown } from "../countdowns/countdownDefaults";
import type { CountdownConfig } from "../countdowns/types";
import { FIELD_IDS, SCREEN_H, SCREEN_W, type CameraItem, type FieldId, type FieldItem, type MultiviewScreen, type PageItem, type ScreenPlan } from "../multiview/screens/screenModel";
import { getEnvConfig } from "../services/envConfig";

export interface DesignField { key: string; label: string; sample: string; long?: boolean; required?: boolean }
export interface DesignCamera { id: string; label: string; x: number; y: number; width: number; height: number; circle?: boolean; radius?: number; behind?: boolean }
export interface UploadedDesign {
  id: string;
  kind: "multiview" | "countdown";
  name: string;
  version: number;
  fields: DesignField[];
  live: string[];
  cameras: DesignCamera[];
  /** Multi-View only. Without a mark it needs Growth. */
  plan?: ScreenPlan;
  /** No longer offered. Kept for a church that still uses it. */
  retired?: boolean;
}

const LIST_NAME = "uploaded-designs";
const REFRESH_EVERY_MS = 30 * 60 * 1000;
const FOCUS_REFRESH_MIN_MS = 5 * 60 * 1000;
const fileName = (id: string) => `mce-design-${id}`;
export const designPage = ({ id, version }: Pick<UploadedDesign, "id" | "version">) => `/uploads/${fileName(id)}.html?v=${version}`;

const isField = (value: unknown): value is DesignField => {
  const field = value as Partial<DesignField> | null;
  return typeof field?.key === "string" && typeof field.label === "string" && typeof field.sample === "string";
};
const isCamera = (value: unknown): value is DesignCamera => {
  const camera = value as Partial<DesignCamera> | null;
  return typeof camera?.id === "string" && typeof camera.label === "string" && [camera.x, camera.y, camera.width, camera.height].every(Number.isFinite);
};

/** The designs in an answer or file, leaving out anything damaged. */
export function readDesigns(value: unknown): UploadedDesign[] {
  const list = (value as { designs?: unknown } | null)?.designs;
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry) => {
    const { id, kind, name, version, fields, live, cameras, plan, retired } = (entry ?? {}) as Partial<UploadedDesign>;
    if (typeof id !== "string" || !/^[a-z0-9-]+$/.test(id) || typeof name !== "string" || typeof version !== "number" || (kind !== "multiview" && kind !== "countdown")) return [];
    return [{
      id, kind, name, version,
      fields: Array.isArray(fields) ? fields.filter(isField) : [], live: Array.isArray(live) ? live.filter((key) => typeof key === "string") : [],
      cameras: Array.isArray(cameras) ? cameras.filter(isCamera) : [], ...(kind === "multiview" ? { plan: plan === "basic" ? "basic" as const : "growth" as const } : {}), ...(retired ? { retired: true } : {}),
    }];
  });
}

// ── The app's side ─────────────────────────────────────────────────────────

/** What the sync needs from outside, so it can be tested. */
export interface DesignStore {
  fetchJson: (path: string) => Promise<unknown>;
  /** Null when it could not be read. */
  read: () => Promise<UploadedDesign[] | null>;
  savePage: (name: string, html: string) => Promise<void>;
  saveList: (designs: UploadedDesign[]) => Promise<void>;
}

/** Brings the saved designs up to date. One that cannot be downloaded keeps its last version. */
export async function syncDesigns(store: DesignStore): Promise<void> {
  const answer = await store.fetchJson("/api/designs");
  if (!Array.isArray((answer as { designs?: unknown } | null)?.designs)) throw new Error("The list of designs could not be read.");
  const wanted = readDesigns(answer);
  const saved = await store.read();
  if (!saved) throw new Error("The saved designs could not be read.");
  const next: UploadedDesign[] = [];
  for (const design of wanted) {
    const old = saved.find((entry) => entry.id === design.id);
    if (old?.version === design.version) { next.push(design); continue; }
    try {
      const page = await store.fetchJson(`/api/designs/${design.id}`) as { version?: unknown; html?: unknown } | null;
      if (typeof page?.html !== "string" || page.version !== design.version) throw new Error("Another version was sent.");
      await store.savePage(fileName(design.id), page.html);
      next.push(design);
    } catch (error) {
      console.warn(`[UploadedDesigns] "${design.name}" was not downloaded:`, error);
      if (old) next.push(old);
    }
  }
  const all = [...next, ...saved.filter((old) => !wanted.some((design) => design.id === old.id)).map((old) => ({ ...old, retired: true }))];
  if (JSON.stringify(all) !== JSON.stringify(saved)) await store.saveList(all);
}

const inApp = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function fetchFromApi(path: string): Promise<unknown> {
  const { apiBaseUrl, authApiUrl } = getEnvConfig();
  let failure: unknown = new Error("No address to download from.");
  for (const base of new Set([apiBaseUrl, authApiUrl].filter(Boolean).map((url) => url.replace(/\/+$/, "")))) {
    try {
      const answer = await fetch(`${base}${path}`, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
      if (answer.ok) return await answer.json();
      failure = new Error(`The server answered ${answer.status}.`);
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

let syncing: Promise<void> | null = null;
function refresh(): Promise<void> {
  if (!navigator.onLine) return Promise.resolve();
  syncing ??= (async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    await syncDesigns({
      fetchJson: fetchFromApi,
      read: loadDesigns,
      savePage: (name, html) => invoke("save_dock_html", { name, html }),
      saveList: (designs) => invoke("save_dock_data", { name: LIST_NAME, data: JSON.stringify({ designs }) }),
    });
  })().catch((error) => console.warn("[UploadedDesigns] Not updated:", error)).finally(() => { syncing = null; });
  return syncing;
}

let started = false;
/** Keeps the designs up to date while the app is open. Only the app can save them. */
export function startUploadedDesigns(): void {
  if (started || !inApp()) return;
  started = true;
  let last = Date.now();
  const again = () => { last = Date.now(); void refresh(); };
  again();
  window.addEventListener("online", again);
  window.addEventListener("focus", () => { if (Date.now() - last > FOCUS_REFRESH_MIN_MS) again(); });
  window.setInterval(again, REFRESH_EVERY_MS);
}

// ── The Dock's side ────────────────────────────────────────────────────────

/** Null when they could not be read just now, so nothing in use is taken away. */
export async function loadDesigns(): Promise<UploadedDesign[] | null> {
  try {
    if (inApp()) {
      const { invoke } = await import("@tauri-apps/api/core");
      const text = await invoke<string>("load_dock_data", { name: LIST_NAME });
      return text ? readDesigns(JSON.parse(text)) : [];
    }
    const answer = await fetch(`/uploads/${LIST_NAME}.json?_=${Date.now()}`, { cache: "no-store" });
    if (answer.status === 404) return [];
    return answer.ok ? readDesigns(await answer.json()) : null;
  } catch {
    return null;
  }
}

const isLiveField = (key: string): key is Extract<FieldId, string> => (FIELD_IDS as string[]).includes(key);
const WHOLE = { x: 0, y: 0, width: SCREEN_W, height: SCREEN_H };

/**
 * A Multi-View design as a screen, so cameras, fields, moments and plans all work as they do for the
 * church's own. The page draws every word itself; the hidden field items say which words it needs.
 */
export function designScreen(design: UploadedDesign): MultiviewScreen {
  const id = `design-${design.id}`;
  const wordsOf = (key: string): FieldId => (isLiveField(key) ? key : `custom:${id}-${key}`);
  const live = design.live.filter(isLiveField);
  const fields: FieldItem[] = [
    ...design.fields.map((field): FieldItem => ({
      ...WHOLE, id: `${id}-${field.key}`, kind: "field", field: wordsOf(field.key), name: field.label, sample: field.sample, starts: true, hidden: true,
      size: 40, align: "left", color: "#FFFFFF", whenEmpty: "keep", ...(field.long ? { long: true } : {}), ...(field.required ? { required: true } : {}),
    })),
    ...live.map((key): FieldItem => ({ ...WHOLE, id: `${id}-${key}`, kind: "field", field: key, hidden: true, size: 40, align: "left", color: "#FFFFFF", whenEmpty: "keep" })),
  ];
  const page: PageItem = {
    ...WHOLE, id, kind: "page", page: designPage(design), plan: design.plan ?? "growth",
    words: [...design.fields.map(({ key, sample }) => ({ key, field: wordsOf(key), sample })), ...live.map((key) => ({ key, field: key }))],
  };
  const camera = ({ id: key, label, x, y, width, height, circle, radius }: DesignCamera): CameraItem => ({
    id: `${id}-${key}`, kind: "camera", name: label, scene: "", x, y, width, height, ...(circle ? { mask: "circle" } : radius ? { radius } : {}),
  });
  return {
    id, name: design.name, updatedAt: String(design.version), ...(design.retired ? { retired: true } : {}),
    items: [...design.cameras.filter((entry) => entry.behind).map(camera), page, ...design.cameras.filter((entry) => !entry.behind).map(camera), ...fields],
  };
}

/** A countdown design as one of the Dock's ready-made timers. */
export function designCountdown(design: UploadedDesign): CountdownConfig {
  const base = createDefaultCountdown("custom", `hardcoded-design-${design.id}`);
  return {
    ...base, title: design.name, text: { ...base.text, title: design.name }, warnYellowSeconds: 60, warnRedSeconds: 10,
    background: { ...base.background, type: "transparent" },
    design: {
      page: designPage(design), fields: design.fields, ...(design.retired ? { retired: true } : {}),
      words: Object.fromEntries(design.fields.map(({ key, sample }) => [key, sample])),
    },
  };
}
