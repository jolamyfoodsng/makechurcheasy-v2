import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  describeFieldVersion,
  loadFieldVersions,
  recordFieldVersion,
  saveFieldVersions,
  type FieldVersion,
} from "../fieldVersionHistory";

const SAVE_AFTER_PAUSE_MS = 1500;

interface Props {
  /** Unique per graphic and box, so each text box has its own history. */
  storageKey: string;
  value: string;
  onRestore: (text: string) => void;
}

/** A small dropdown that lists the earlier versions of a text box and puts one back. */
export function DockFieldVersionHistory({ storageKey, value, onRestore }: Props) {
  const { t } = useTranslation();
  const [versions, setVersions] = useState<FieldVersion[]>(() => loadFieldVersions(storageKey));
  const latest = useRef({ versions, value });
  latest.current = { versions, value };

  // A different graphic or box means a different history.
  useEffect(() => {
    setVersions(loadFieldVersions(storageKey));
  }, [storageKey]);

  const commit = (text: string) => {
    const next = recordFieldVersion(latest.current.versions, text, Date.now());
    if (next.length === latest.current.versions.length && next[0]?.text === latest.current.versions[0]?.text) return;
    saveFieldVersions(storageKey, next);
    setVersions(next);
  };

  // Save a version once typing pauses.
  useEffect(() => {
    const timer = window.setTimeout(() => commit(value), SAVE_AFTER_PAUSE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, storageKey]);

  const older = versions.filter((version) => version.text !== value);
  const now = Date.now();
  return (
    <select
      className="dock-lt-field-input dock-field-history"
      value=""
      disabled={older.length === 0}
      aria-label={t("dock.fieldHistory.label", "Earlier versions of this text")}
      title={t("dock.fieldHistory.title", "Put an earlier version of this text back")}
      onChange={(event) => {
        const picked = versions[Number(event.target.value)];
        if (!picked) return;
        commit(latest.current.value); // keep what is there now, so the change can be undone
        onRestore(picked.text);
      }}
    >
      <option value="">
        {older.length === 0
          ? t("dock.fieldHistory.empty", "History (edit the text to start)")
          : t("dock.fieldHistory.placeholder", "History ({{count}})", { count: older.length })}
      </option>
      {versions.map((version, index) => version.text === value ? null : (
        <option key={`${version.at}-${index}`} value={index}>{describeFieldVersion(version, now)}</option>
      ))}
    </select>
  );
}
