import { trackProblem } from "../services/activityTracking";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { open } from "@tauri-apps/plugin-dialog";
import ModalDialog, { ModalProgress } from "../components/ModalDialog";
import { AlertCircle, CheckCircle2, FolderDown, FolderOpen, Loader2, Music2 } from "../components/icons/NativeIcons";
import { useAuth } from "../contexts/AuthContext";
import {
  getRemainingImageSlots,
  getRemainingSongSlots,
  getRemainingThemeSlots,
  getRemainingVideoSlots,
  getUserPlanLimits,
} from "../services/licenseService";
import {
  ewBackgroundImporter,
  EW_IMPORT_COMPLETE_EVENT,
  EW_IMPORT_ERROR_EVENT,
  EW_IMPORT_PROGRESS_EVENT,
  findEasyWorshipLibraries,
  inspectEasyWorshipFolder,
  type EWImportProgress,
  type EWImportSummary,
  type EWLibrary,
} from "./easyWorshipBackgroundImporter";
import "./easyWorshipOneClickModal.css";

interface EasyWorshipOneClickImportModalProps {
  onClose: () => void;
  onImported?: () => void;
}

type Stage = "choose" | "running" | "completed";

export default function EasyWorshipOneClickImportModal({ onClose, onImported }: EasyWorshipOneClickImportModalProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [stage, setStage] = useState<Stage>("choose");
  const [libraries, setLibraries] = useState<EWLibrary[] | null>(null);
  const [selected, setSelected] = useState<string>("");
  const [checkingFolder, setCheckingFolder] = useState(false);
  const [progress, setProgress] = useState<EWImportProgress>({ stage: t("easyWorshipImport.preparing"), percent: 0 });
  const [summary, setSummary] = useState<EWImportSummary | null>(null);
  const [error, setError] = useState("");
  const [includeMedia, setIncludeMedia] = useState(true);

  useEffect(() => {
    if (error) trackProblem("song_import", error, { step: "Importing from EasyWorship" });
  }, [error]);

  useEffect(() => {
    const handleProgress = (event: Event) => setProgress((event as CustomEvent<EWImportProgress>).detail);
    const handleComplete = (event: Event) => {
      setSummary((event as CustomEvent<EWImportSummary>).detail);
      setStage("completed");
      onImported?.();
    };
    const handleError = (event: Event) => {
      setError(String((event as CustomEvent<string>).detail || t("easyWorshipImport.stopped")));
      setStage("choose");
    };
    window.addEventListener(EW_IMPORT_PROGRESS_EVENT, handleProgress);
    window.addEventListener(EW_IMPORT_COMPLETE_EVENT, handleComplete);
    window.addEventListener(EW_IMPORT_ERROR_EVENT, handleError);

    // Opened again while an import runs (or after it finished in the background).
    const status = ewBackgroundImporter.getStatus();
    if (status === "importing") {
      setStage("running");
      setProgress(ewBackgroundImporter.getProgress());
    } else if (status === "completed" && ewBackgroundImporter.getLastSummary()) {
      setSummary(ewBackgroundImporter.getLastSummary());
      setStage("completed");
    }

    // Look for EasyWorship's libraries on this computer.
    let cancelled = false;
    void findEasyWorshipLibraries().then((found) => {
      if (cancelled) return;
      setLibraries(found);
      if (found.length > 0) setSelected((current) => current || found[0].dataDir);
    });
    return () => {
      cancelled = true;
      window.removeEventListener(EW_IMPORT_PROGRESS_EVENT, handleProgress);
      window.removeEventListener(EW_IMPORT_COMPLETE_EVENT, handleComplete);
      window.removeEventListener(EW_IMPORT_ERROR_EVENT, handleError);
    };
  }, [onImported, t]);

  const chooseFolder = async () => {
    setError("");
    const picked = await open({ directory: true, multiple: false, title: t("easyWorshipImport.chooseTitle") }).catch(() => null);
    if (!picked || Array.isArray(picked)) return;
    setCheckingFolder(true);
    try {
      const lib = await inspectEasyWorshipFolder(picked);
      setLibraries((current) => {
        const list = current ?? [];
        return list.some((l) => l.dataDir === lib.dataDir) ? list : [...list, lib];
      });
      setSelected(lib.dataDir);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCheckingFolder(false);
    }
  };

  const chosen = libraries?.find((l) => l.dataDir === selected) ?? null;

  const startImport = async () => {
    if (!chosen) return;
    setError("");
    setStage("running");
    try {
      const who = user ?? null;
      // Importing is free, but the plan's limits still apply. If the library can't be counted,
      // a limited plan imports nothing rather than everything.
      const limits = getUserPlanLimits(who);
      const room = (slots: Promise<number>, limit: number) => slots.catch(() => (limit === -1 || limit === Infinity ? Infinity : 0));
      const [songs, images, videos, themes] = await Promise.all([
        room(getRemainingSongSlots(who), limits.songs),
        room(getRemainingImageSlots(who), limits.images),
        room(getRemainingVideoSlots(who), limits.videos),
        room(getRemainingThemeSlots(who), limits.themes),
      ]);
      await ewBackgroundImporter.startImport(chosen, { songs, images, videos, themes }, includeMedia);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStage("choose");
    }
  };

  const amount = (n: number) => n.toLocaleString(i18n.language);
  const counted = (key: string, n: number) => t(key, { count: n, amount: amount(n) });

  if (stage === "running") {
    return (
      <ModalDialog
        icon={<Loader2 size={26} className="ew-spin" />}
        title={t("easyWorshipImport.running")}
        extra={<ModalProgress label={progress.stage} value={`${progress.percent}%`} percent={progress.percent} />}
        hint={t("easyWorshipImport.runningHint")}
        actions={[{ label: t("easyWorshipImport.closeKeep"), onClick: onClose, variant: "ghost" }]}
        onClose={onClose}
      >{t("easyWorshipImport.order")}</ModalDialog>
    );
  }

  if (stage === "completed" && summary) {
    const assets = summary.assets;
    const anything = summary.importedCount + (assets?.mediaImported ?? 0) + (assets?.themesImported ?? 0) > 0;
    const overLimit = summary.overLimitCount + (assets ? assets.mediaOverLimit + assets.themesOverLimit : 0);
    const finish = () => { ewBackgroundImporter.reset(); onClose(); };
    return (
      <ModalDialog
        tone="success"
        icon={<CheckCircle2 size={26} />}
        title={anything ? t("easyWorshipImport.imported") : t("easyWorshipImport.nothingNew")}
        extra={
          <>
            <dl className="ew-summary">
              <div><dt>{t("easyWorshipImport.songsAdded")}</dt><dd>{summary.importedCount.toLocaleString(i18n.language)}</dd></div>
              <div><dt>{t("easyWorshipImport.songsAlready")}</dt><dd>{summary.alreadyInLibraryCount.toLocaleString(i18n.language)}</dd></div>
              {assets && <div><dt>{t("easyWorshipImport.mediaAdded")}</dt><dd>{assets.mediaImported.toLocaleString(i18n.language)}</dd></div>}
              {assets && <div><dt>{t("easyWorshipImport.themesCreated")}</dt><dd>{assets.themesImported.toLocaleString(i18n.language)}</dd></div>}
            </dl>
            {summary.assetsError && (
              <p className="ew-note ew-note--warn">{t("easyWorshipImport.assetsError", { error: summary.assetsError })}</p>
            )}
            {overLimit > 0 && (
              <p className="ew-note ew-note--warn">
                {counted("easyWorshipImport.overLimit", overLimit)}
              </p>
            )}
          </>
        }
        actions={[{ label: t("easyWorshipImport.done"), onClick: finish, variant: "primary", autoFocus: true }]}
        onClose={finish}
      >
        {t("easyWorshipImport.from", { name: summary.libraryName })}
      </ModalDialog>
    );
  }

  return (
    <ModalDialog
      icon={<FolderDown size={26} />}
      title={t("easyWorshipImport.title")}
      width={480}
      extra={
        <div className="ew-choose">
          <div className="ew-library-list" role="radiogroup" aria-label={t("easyWorshipImport.libraries")}>
            {libraries === null && (
              <p className="ew-library-empty"><Loader2 size={14} className="ew-spin" /> {t("easyWorshipImport.looking")}</p>
            )}
            {libraries !== null && libraries.length === 0 && (
              <p className="ew-library-empty">
                {t("easyWorshipImport.notFound", { file1: "Songs.db", file2: "SongWords.db" })}
              </p>
            )}
            {libraries?.map((lib) => (
              <label key={lib.dataDir} className={`ew-library${selected === lib.dataDir ? " is-selected" : ""}`}>
                <input type="radio" name="ew-library" checked={selected === lib.dataDir} onChange={() => setSelected(lib.dataDir)} />
                <Music2 size={18} className="ew-library-icon" />
                <span className="ew-library-text">
                  <strong>{lib.name} · {counted("easyWorshipImport.songCount", lib.songCount)}</strong>
                  <span title={lib.dataDir}>{lib.dataDir}</span>
                </span>
              </label>
            ))}
          </div>
          <button type="button" className="app-btn ew-choose-folder" onClick={() => void chooseFolder()} disabled={checkingFolder}>
            {checkingFolder ? <Loader2 size={16} className="ew-spin" /> : <FolderOpen size={16} />}
            <span>{checkingFolder ? t("easyWorshipImport.checking") : t("easyWorshipImport.chooseFolder")}</span>
          </button>
          <label className="ew-option">
            <input type="checkbox" checked={includeMedia} onChange={(e) => setIncludeMedia(e.target.checked)} />
            <span>{t("easyWorshipImport.alsoMedia")}</span>
          </label>
          {error && <p className="ew-note ew-note--error" role="alert"><AlertCircle size={16} /> <span>{error}</span></p>}
        </div>
      }
      hint={t("easyWorshipImport.skipHint")}
      actions={[
        { label: t("common.cancel"), onClick: onClose, variant: "ghost" },
        {
          label: chosen ? counted(includeMedia ? "easyWorshipImport.importSongsMedia" : "easyWorshipImport.importSongs", chosen.songCount) : t("easyWorshipImport.import"),
          onClick: () => void startImport(),
          variant: "primary",
          disabled: !chosen || chosen.songCount === 0,
        },
      ]}
      onClose={onClose}
    >{t("easyWorshipImport.intro")}</ModalDialog>
  );
}
