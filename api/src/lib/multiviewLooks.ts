/**
 * multiviewLooks.ts — the desktop app's custom Multi-View "complete looks".
 *
 * Mirrors broadcastGraphics.ts's shape, adapted for a different delivery mechanism: a Multi-View
 * look is a full standalone HTML *page* (not a DOM fragment rendered inside an existing overlay),
 * because OBS's browser source needs a real URL to point at. The desktop app downloads the
 * package, writes its `html` to a local file (see desktop/src/multiview/customLookCatalog.ts +
 * the `save_dock_html` Tauri command) and points an OBS browser source at that file.
 *
 * Every look has:
 *   status  "active" (listed and usable) · "paused" (listed, can't be used) · "hidden" (not listed)
 *
 * Looks can no longer be uploaded or picked: the admin page and the app's template list were removed.
 * This only serves the ones churches already use.
 *
 * v1 judgment call: no tiers/audience gating (unlike Broadcast Graphics) — every plan can use an
 * uploaded look once it's active. This keeps the first version simple; audience gating can be
 * added later the same way broadcastGraphics.ts does it, if ever needed.
 */
import clientPromise from "./mongodb";
import { COLLECTIONS, ensureIndexes } from "./db";

export const MULTIVIEW_LOOK_FORMAT = "mce-multiview-look@1";
export type MultiviewLookStatus = "active" | "paused" | "hidden";

type JsonRecord = Record<string, unknown>;

export interface MultiviewLookCameraSlot {
  x: number;
  y: number;
  width: number;
  height: number;
  shape?: "rect" | "circle";
}

export interface MultiviewLookPackage extends JsonRecord {
  format: string;
  id: string;
  version: number;
  name: string;
  description: string;
  html: string;
  cameraSlot: MultiviewLookCameraSlot;
}

export interface MultiviewLookDocument {
  _id?: unknown;
  lookId: string;
  name: string;
  description: string;
  status: MultiviewLookStatus;
  sortOrder: number;
  version: number;
  package: MultiviewLookPackage;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

async function collection() {
  await ensureIndexes();
  const client = await clientPromise;
  return client.db().collection<MultiviewLookDocument>(COLLECTIONS.MULTIVIEW_LOOK_PACKAGES);
}

/** Every uploaded look, uploaded ones first by sort order then name. */
export async function listMultiviewLooks(): Promise<MultiviewLookDocument[]> {
  const docs = await (await collection()).find({}).toArray();
  return docs.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
}

/** The catalog the desktop app downloads. Hidden looks are listed without their content, like
 *  broadcastGraphics.ts's serializeForApp does for hidden graphics. */
export function serializeForApp(doc: MultiviewLookDocument): JsonRecord {
  return {
    lookId: doc.lookId,
    status: doc.status,
    name: doc.name,
    description: doc.description,
    sortOrder: doc.sortOrder,
    version: doc.version,
    updatedAt: doc.updatedAt,
    ...(doc.status !== "hidden" ? { package: doc.package } : {}),
  };
}
