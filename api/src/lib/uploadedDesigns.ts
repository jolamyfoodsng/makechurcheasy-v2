/**
 * uploadedDesigns.ts — Multi-View screens and countdowns the admin uploads as a zip.
 *
 * The dashboard turns the zip into one self-contained HTML page (dashboard/src/lib/designPackage.ts).
 * The desktop app downloads the list, then each page once per version, and keeps both for offline use
 * (desktop/src/designs/uploadedDesigns.ts).
 */
import clientPromise from "./mongodb";
import { COLLECTIONS, ensureIndexes } from "./db";

export type DesignKind = "multiview" | "countdown";
export type DesignStatus = "active" | "hidden";
/** The lowest plan that can use a Multi-View design. */
export type DesignPlan = "basic" | "growth";

export interface DesignField { key: string; label: string; sample: string; long?: boolean; required?: boolean }
/** In 1920×1080 pixels. */
export interface DesignCamera {
  id: string; label: string; x: number; y: number; width: number; height: number;
  circle?: boolean; radius?: number;
  /** The page is drawn over the camera, and leaves a see-through place for it. */
  behind?: boolean;
}
export interface DesignPackage { id: string; kind: DesignKind; /** Multi-View only: countdowns follow the plan's countdown limit. */ plan?: DesignPlan; name: string; description: string; fields: DesignField[]; /** Words the app fills by itself, such as bible-text or time. */ live: string[]; cameras: DesignCamera[]; html: string }
export interface DesignDocument extends Omit<DesignPackage, "id"> {
  designId: string; status: DesignStatus; version: number; size: number;
  createdAt: string; createdBy: string; updatedAt: string; updatedBy: string;
}

/** Everything is inside the page, so this also bounds its pictures and fonts. */
export const MAX_DESIGN_BYTES = 6_000_000;
const MAX_FIELDS = 40;
const MAX_CAMERAS = 6;
const SCREEN_W = 1920;
const SCREEN_H = 1080;

type JsonRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is JsonRecord => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
export const slug = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);

function readFields(raw: unknown): DesignField[] {
  const list = Array.isArray(raw) ? raw.filter(isRecord) : [];
  if (list.length > MAX_FIELDS) throw new Error(`A design can have ${MAX_FIELDS} fields at most.`);
  const fields = list.map((field) => {
    const key = slug(text(field.key, 64));
    if (!key) throw new Error("Every field needs a key made of letters, numbers and dashes.");
    return {
      key, label: text(field.label, 60) || key, sample: typeof field.sample === "string" ? field.sample.slice(0, 1000) : "",
      ...(field.long === true ? { long: true } : {}), ...(field.required === true ? { required: true } : {}),
    };
  });
  if (new Set(fields.map((field) => field.key)).size !== fields.length) throw new Error("Two fields have the same key.");
  return fields;
}

function readCameras(raw: unknown): DesignCamera[] {
  const list = Array.isArray(raw) ? raw.filter(isRecord) : [];
  if (list.length > MAX_CAMERAS) throw new Error(`A design can have ${MAX_CAMERAS} cameras at most.`);
  const cameras = list.map((camera, index) => {
    const label = text(camera.label, 60) || `Camera ${index + 1}`;
    const [left, top, w, h] = [camera.x, camera.y, camera.width, camera.height].map((value) => Math.round(Number(value)));
    if (![left, top, w, h].every(Number.isFinite)) throw new Error(`The camera "${label}" needs a position and a size.`);
    const x = Math.max(0, left), y = Math.max(0, top);
    const width = Math.min(SCREEN_W, left + w) - x, height = Math.min(SCREEN_H, top + h) - y;
    if (width < 20 || height < 20) throw new Error(`The camera "${label}" is off the screen or too small.`);
    const radius = Math.round(Number(camera.radius)) || 0;
    return {
      id: slug(text(camera.id, 64)) || `camera-${index + 1}`, label, x, y, width, height,
      ...(camera.circle === true ? { circle: true } : radius > 0 ? { radius } : {}), ...(camera.behind === true ? { behind: true } : {}),
    };
  });
  if (new Set(cameras.map((camera) => camera.id)).size !== cameras.length) throw new Error("Two cameras have the same id.");
  return cameras;
}

export function readDesignPackage(raw: unknown): DesignPackage {
  if (!isRecord(raw)) throw new Error("This is not a design.");
  if (raw.kind !== "multiview" && raw.kind !== "countdown") throw new Error("Choose Multi-View or Countdown.");
  if (raw.kind === "multiview" && raw.plan !== "basic" && raw.plan !== "growth") throw new Error("Choose Basic or Growth.");
  const name = text(raw.name, 80);
  const id = slug(text(raw.id, 120) || name);
  if (!name || !id) throw new Error("The design needs a name.");
  const html = typeof raw.html === "string" ? raw.html : "";
  if (!/<html[\s>]/i.test(html)) throw new Error("The design needs a complete HTML page.");
  const size = Buffer.byteLength(html, "utf8");
  if (size > MAX_DESIGN_BYTES) throw new Error(`The design is ${(size / 1e6).toFixed(1)} MB with its pictures and fonts. The limit is ${MAX_DESIGN_BYTES / 1e6} MB.`);
  return { id, kind: raw.kind, ...(raw.kind === "multiview" ? { plan: raw.plan as DesignPlan } : {}), name, description: text(raw.description, 300), html, fields: readFields(raw.fields),
    live: [...new Set((Array.isArray(raw.live) ? raw.live : []).map((key) => slug(text(key, 64))).filter(Boolean))].slice(0, MAX_FIELDS), cameras: raw.kind === "multiview" ? readCameras(raw.cameras) : [] };
}

async function collection() {
  await ensureIndexes();
  return (await clientPromise).db().collection<DesignDocument>(COLLECTIONS.UPLOADED_DESIGNS);
}

export type DesignSummary = Omit<DesignDocument, "html">;

/** Without the pages, which can be megabytes each. */
export async function listDesigns(filter: Partial<Pick<DesignDocument, "status">> = {}): Promise<DesignSummary[]> {
  return (await collection()).find(filter, { projection: { _id: 0, html: 0 } }).sort({ createdAt: -1 }).toArray() as Promise<DesignSummary[]>;
}

export async function getDesign(designId: string, filter: Partial<Pick<DesignDocument, "status">> = {}): Promise<DesignDocument | null> {
  return (await collection()).findOne({ designId, ...filter }, { projection: { _id: 0 } });
}

/** A new design, or with `replaceId` a new version of one. */
export async function publishDesign(raw: unknown, { status, replaceId }: { status?: unknown; replaceId?: unknown }, adminUserId: string): Promise<DesignSummary> {
  const { id, ...design } = readDesignPackage(raw);
  const designId = typeof replaceId === "string" && replaceId ? replaceId : id;
  const col = await collection();
  const existing = await col.findOne({ designId }, { projection: { html: 0 } });
  if (replaceId && !existing) throw new Error("The design to replace is no longer there.");
  if (!replaceId && existing) throw new Error(`There is already a design called "${existing.name}". Use "New version" on it, or give this one another name.`);
  if (existing && existing.kind !== design.kind) throw new Error(`"${existing.name}" is a ${existing.kind === "countdown" ? "countdown" : "Multi-View screen"}. Upload this as a new design instead.`);
  const now = new Date().toISOString();
  const doc: DesignDocument = {
    ...design, designId, status: status === "hidden" ? "hidden" : "active",
    version: (existing?.version ?? 0) + 1, size: Buffer.byteLength(design.html, "utf8"),
    createdAt: existing?.createdAt ?? now, createdBy: existing?.createdBy ?? adminUserId, updatedAt: now, updatedBy: adminUserId,
  };
  await col.replaceOne({ designId }, doc, { upsert: true });
  const { html: _html, ...summary } = doc;
  void _html;
  return summary;
}

/** Changes who sees a design, which plan it needs, or both. */
export async function changeDesign(designId: string, { status, plan }: { status?: unknown; plan?: unknown }, adminUserId: string): Promise<boolean> {
  if (status === undefined && plan === undefined) throw new Error("There is nothing to change.");
  if (status !== undefined && status !== "active" && status !== "hidden") throw new Error("Choose Shown or Hidden.");
  if (plan !== undefined && plan !== "basic" && plan !== "growth") throw new Error("Choose Basic or Growth.");
  const filter = plan ? { designId, kind: "multiview" as const } : { designId };
  const result = await (await collection()).updateOne(filter, { $set: { ...(status ? { status } : {}), ...(plan ? { plan } : {}), updatedAt: new Date().toISOString(), updatedBy: adminUserId } });
  return result.matchedCount > 0;
}

export async function deleteDesign(designId: string): Promise<boolean> {
  return (await (await collection()).deleteOne({ designId })).deletedCount > 0;
}
