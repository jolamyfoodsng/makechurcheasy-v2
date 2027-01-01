/**
 * The Upload tab of the theme background dialog: one big card to drop files on or
 * click to choose them, with the files being added listed under it.
 */
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { listenForNativeFileDrops } from "../../../library/mediaReferences";
import { AlertCircle, Check, Film, Image, Upload, X } from "../../../components/icons/NativeIcons";
import { formatFileSize, kindNoun, splitFilesByKind, type UploadKind, type UploadRow } from "./mediaUpload";

export interface MediaUploadPanelProps {
  kind: UploadKind;
  rows: UploadRow[];
  /** A batch is being added (also true while the system file picker is open). */
  busy: boolean;
  /** The Media Library item now used as the background, to mark its row. */
  inUseMediaId?: string;
  /** Opens the system file picker (or the browser's). Clicking the card calls it. */
  onChoose: () => void;
  /** Files dropped on the drop area, already split into ones that fit and ones that don't. */
  onDropFiles: (accepted: File[], rejected: File[]) => void;
  /**
   * Desktop app: dropped files arrive as paths through the app, not as page drop
   * events. While this tab is open, files dropped anywhere on the window are added.
   */
  onDropPaths?: (paths: string[]) => void;
  onUse: (mediaId: string) => void;
  onDismiss: (key: string) => void;
}

export default function MediaUploadPanel({ kind, rows, busy, inUseMediaId, onChoose, onDropFiles, onDropPaths, onUse, onDismiss }: MediaUploadPanelProps) {
  const { t: tr } = useTranslation();
  const [dragging, setDragging] = useState(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const onDropPathsRef = useRef(onDropPaths);
  onDropPathsRef.current = onDropPaths;
  const listensForPaths = Boolean(onDropPaths);
  useEffect(() => {
    if (!listensForPaths) return;
    let unlisten: (() => void) | null = null;
    let cancelled = false;
    void listenForNativeFileDrops({
      onHover: (hovering) => setDragging(hovering),
      onDrop: (paths) => {
        setDragging(false);
        if (!busyRef.current) onDropPathsRef.current?.(paths);
      },
    }).then((stop) => {
      if (cancelled) stop();
      else unlisten = stop;
    }).catch(() => { /* not in the desktop app */ });
    return () => {
      cancelled = true;
      unlisten?.();
      setDragging(false);
    };
  }, [listensForPaths]);
  // dragenter/dragleave fire for every child; count them so the highlight doesn't flicker.
  const depth = useRef(0);
  const noun = kindNoun(kind);
  const nouns = kindNoun(kind, true);
  const RowIcon = kind === "video" ? Film : Image;

  const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");
  const onDragEnter = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth.current += 1;
    setDragging(true);
  };
  const onDragOver = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = busy ? "none" : "copy";
  };
  const onDragLeave = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    depth.current = 0;
    setDragging(false);
    if (busy) return;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length === 0) return;
    const { accepted, rejected } = splitFilesByKind(files, kind);
    onDropFiles(accepted, rejected);
  };
  const choose = () => { if (!busy) onChoose(); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    choose();
  };

  return (
    <div className="le-upload">
      <div
        role="button"
        tabIndex={busy ? -1 : 0}
        aria-disabled={busy || undefined}
        className={`le-upload__drop${dragging ? " is-dragging" : ""}${busy ? " is-busy" : ""}`}
        onClick={choose}
        onKeyDown={onKeyDown}
        onDragEnter={onDragEnter}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        aria-label={tr("ui.dragHereOrClickToChooseA", { nouns })}
      >
        <span className="le-upload__drop-icon" aria-hidden="true"><Upload size={28} /></span>
        <span className="le-upload__drop-title">
          {busy ? tr("ui.adding", { nouns }) : dragging ? tr("ui.dropToAdd", { nouns }) : tr("ui.dragHereOrClickToChooseA", { nouns })}
        </span>
        <span className="le-upload__drop-sub">{kind === "video" ? tr("ui.mp4MovWebmAndMore") : tr("ui.jpgPngWebpGifAndMore")}</span>
      </div>

      <div className="le-upload__list" aria-live="polite">
        {rows.length > 0 && <span className="le-upload__list-title">{tr("ui.uploads")}</span>}
        {rows.length > 0 && (
          <ul className="le-upload__rows">
            {rows.map((row) => {
              const inUse = Boolean(row.mediaId) && row.mediaId === inUseMediaId;
              return (
                <li key={row.key} className={`le-upload__row le-upload__row--${row.status}`}>
                  <span className="le-upload__row-icon" aria-hidden="true"><RowIcon size={18} /></span>
                  <div className="le-upload__row-main">
                    <div className="le-upload__row-head">
                      <span className="le-upload__row-name" title={row.name}>{row.name}</span>
                      {row.size !== undefined && <span className="le-upload__row-size">{formatFileSize(row.size)}</span>}
                    </div>
                    {row.status === "adding" && (
                      <div className="le-upload__bar" role="progressbar" aria-label={tr("ui.adding2", { name: row.name })}>
                        <span className="le-upload__bar-fill" />
                      </div>
                    )}
                    <div className="le-upload__row-status">
                      {row.status === "adding" && <span>{tr("ui.addingToYourMediaLibrary")}</span>}
                      {row.status === "added" && (
                        <span className="le-upload__ok"><Check size={14} /> {inUse ? tr("ui.addedNowTheBackground") : tr("ui.added")}</span>
                      )}
                      {row.status === "failed" && (
                        <span className="le-upload__err"><AlertCircle size={14} /> {row.note ?? tr("ui.couldnTAddThis2", { noun })}</span>
                      )}
                      {row.status === "added" && row.mediaId && !inUse && (
                        <button type="button" className="le-upload__use" onClick={() => onUse(row.mediaId!)}>{tr("ui.use")}</button>
                      )}
                    </div>
                  </div>
                  {row.status !== "adding" && (
                    <button type="button" className="le-upload__dismiss" aria-label={tr("ui.removeFromThisList", { name: row.name })} onClick={() => onDismiss(row.key)}>
                      <X size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
