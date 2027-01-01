/** screenHistory.ts — earlier versions of a Multi-View screen. Kept only by the app, so the Dock stays light. */

import { deleteRecord, getByKey, putRecord, STORES } from "../../services/db";
import type { ScreenDesign } from "./screenModel";

export type VersionKind = "saved" | "auto" | "before";
export interface ScreenVersion extends ScreenDesign { at: string; kind: VersionKind; name: string }

const MAX_VERSIONS = 30;
/** Autosaves closer together than this are one version. */
const AUTO_GAP_MS = 5 * 60_000;
const keyOf = (screenId: string) => `mce-multiview-history:${screenId}`;

const same = (a: ScreenDesign, b: ScreenDesign) => JSON.stringify([a.items, a.groups ?? []]) === JSON.stringify([b.items, b.groups ?? []]);

/** Newest first. */
export function addVersion(versions: ScreenVersion[], next: ScreenVersion): ScreenVersion[] {
  const [last, ...rest] = versions;
  if (last && same(last, next)) return next.kind === "auto" ? versions : [{ ...last, kind: next.kind, name: next.name }, ...rest];
  const merges = last?.kind === "auto" && next.kind === "auto" && versions.length > 1 && Date.parse(next.at) - Date.parse(rest[0].at) < AUTO_GAP_MS;
  return [next, ...(merges ? rest : versions)].slice(0, MAX_VERSIONS);
}

export async function loadHistory(screenId: string): Promise<ScreenVersion[]> {
  const saved = await getByKey<unknown>(STORES.APP_SETTINGS, keyOf(screenId)).catch(() => undefined);
  return Array.isArray(saved) ? saved as ScreenVersion[] : [];
}
export async function saveHistory(screenId: string, versions: ScreenVersion[]): Promise<void> {
  await putRecord(STORES.APP_SETTINGS, versions, keyOf(screenId));
}
export async function deleteHistory(screenId: string): Promise<void> {
  await deleteRecord(STORES.APP_SETTINGS, keyOf(screenId)).catch(() => undefined);
}
