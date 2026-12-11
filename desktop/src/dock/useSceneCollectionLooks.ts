/**
 * useSceneCollectionLooks — follow OBS's scene collection and swap the Dock's
 * themes to the look saved for it (see sceneCollectionLooks.ts).
 *
 * Applying a look rewrites the theme settings and reloads the Dock, so every
 * tab starts from the new themes. A collection with no saved look keeps the
 * current themes; the Dock offers to save them to it.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { DockObsClient } from "./dockObsClient";
import {
  applyDockLookWrites,
  captureCurrentDockLook,
  computeDockLookWrites,
  detectCollectionRename,
  isCollectionAutoSaveOn,
  planCollectionSwitch,
  readCollectionThemesAutoSave,
  refreshCollectionThemesSettings,
  readLooksStore,
  renameCollectionLook,
  writeLooksStore,
  type DockCollectionLooksStore,
} from "./sceneCollectionLooks";

export interface SceneCollectionLooksState {
  /** The scene collection OBS has open, or null while not connected. */
  collection: string | null;
  /** The open collection has saved themes. */
  hasLook: boolean;
  /** When the open collection's themes were last saved. */
  savedAt: string | null;
  autoSave: boolean;
  /** Themes are being applied (the Dock reloads when done). */
  applying: boolean;
  save: () => Promise<void>;
  setAutoSave: (enabled: boolean) => Promise<void>;
}

type ReloadDock = () => void;

const defaultReload: ReloadDock = () => window.location.reload();

export function useSceneCollectionLooks(
  client: Pick<DockObsClient, "getSceneCollections" | "onSceneCollectionEvent">,
  connected: boolean,
  reloadDock: ReloadDock = defaultReload,
): SceneCollectionLooksState {
  const [collection, setCollection] = useState<string | null>(null);
  const [store, setStore] = useState<DockCollectionLooksStore>(() => readLooksStore());
  const [applying, setApplying] = useState(false);
  const namesRef = useRef<string[]>([]);
  /** One switch at a time, so fast collection changes are handled in order. */
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const commitStore = useCallback(async (next: DockCollectionLooksStore) => {
    setStore(next);
    await writeLooksStore(next);
  }, []);

  const handleCollection = useCallback((name: string) => {
    queueRef.current = queueRef.current.then(async () => {
      setCollection(name);
      await refreshCollectionThemesSettings();
      const current = readLooksStore();
      const plan = planCollectionSwitch(current, name, readCollectionThemesAutoSave());
      if (plan.unchanged) {
        setStore(current);
        return;
      }
      const looks = { ...current.looks };
      if (plan.saveCurrentAs) looks[plan.saveCurrentAs] = captureCurrentDockLook();
      if (plan.saveCarriedOverAs) looks[plan.saveCarriedOverAs] = captureCurrentDockLook();
      const next: DockCollectionLooksStore = { ...current, looks, active: name };

      if (!plan.apply) {
        // No saved look: keep the themes already in use (saved to it when auto-save is on).
        await commitStore(next);
        return;
      }

      const writes = computeDockLookWrites(plan.apply);
      if (writes.length === 0) {
        await commitStore(next);
        return;
      }
      setApplying(true);
      try {
        await applyDockLookWrites(writes);
        await commitStore(next);
        reloadDock();
      } catch (err) {
        console.warn("[SceneCollectionLooks] Could not apply the saved themes:", err);
        setApplying(false);
      }
    }).catch((err) => {
      console.warn("[SceneCollectionLooks] Scene collection switch failed:", err);
    });
  }, [commitStore, reloadDock]);

  // Read the open collection each time the Dock connects to OBS.
  useEffect(() => {
    if (!connected) {
      setCollection(null);
      return;
    }
    let cancelled = false;
    client.getSceneCollections()
      .then(({ current, all }) => {
        if (cancelled) return;
        namesRef.current = all;
        if (current) handleCollection(current);
      })
      .catch((err) => console.warn("[SceneCollectionLooks] Could not read the scene collection:", err));
    return () => {
      cancelled = true;
    };
  }, [client, connected, handleCollection]);

  useEffect(() => client.onSceneCollectionEvent((event) => {
    if (event.type === "switched") {
      handleCollection(event.name);
      return;
    }
    const rename = detectCollectionRename(readLooksStore(), namesRef.current, event.names);
    namesRef.current = event.names;
    if (rename) {
      const [oldName, newName] = rename;
      void commitStore(renameCollectionLook(readLooksStore(), oldName, newName));
      setCollection((current) => (current === oldName ? newName : current));
    }
  }), [client, commitStore, handleCollection]);

  const save = useCallback(async () => {
    if (!collection) return;
    const current = readLooksStore();
    await commitStore({
      ...current,
      looks: { ...current.looks, [collection]: captureCurrentDockLook() },
      active: collection,
    });
  }, [collection, commitStore]);

  const setAutoSave = useCallback(async (enabled: boolean) => {
    if (!collection) return;
    const current = readLooksStore();
    const autoSave = { ...current.autoSave };
    // Matching the app-wide setting clears the override, so the collection follows Settings again.
    if (enabled === readCollectionThemesAutoSave()) delete autoSave[collection];
    else autoSave[collection] = enabled;
    // Auto-save keeps a look up to date, so the collection needs one to start from.
    const looks = enabled && !current.looks[collection]
      ? { ...current.looks, [collection]: captureCurrentDockLook() }
      : current.looks;
    await commitStore({ ...current, looks, autoSave, active: collection });
  }, [collection, commitStore]);

  const look = collection ? store.looks[collection] : undefined;
  return {
    collection,
    hasLook: Boolean(look),
    savedAt: look?.savedAt ?? null,
    autoSave: Boolean(collection && isCollectionAutoSaveOn(store, collection, readCollectionThemesAutoSave())),
    applying,
    save,
    setAutoSave,
  };
}
