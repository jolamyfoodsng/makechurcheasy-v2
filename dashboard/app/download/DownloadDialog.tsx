import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Download, Play, X } from "lucide-react";
import styles from "./download.module.css";

export type SetupRequest = { name: string; email: string };

const TUTORIALS_URL = "https://www.youtube.com/playlist?list=PLVJjwjFozP1w";

export function DownloadDialog({ dismiss, start }: {
  dismiss: () => void;
  /** Starts the download. Resolves to false when the setup email could not be sent. */
  start: (request?: SetupRequest) => Promise<boolean>;
}) {
  const say = useTranslations();
  const dialog = useRef<HTMLDialogElement>(null);
  const doneTitle = useRef<HTMLHeadingElement>(null);
  const [started, setStarted] = useState(false);
  const [emailNote, setEmailNote] = useState("");

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (started) doneTitle.current?.focus();
  }, [started]);

  async function begin(request: SetupRequest) {
    setStarted(true);
    const sent = await start(request);
    setEmailNote(sent
      ? say("ui.weVeEmailedTheseStepsTo", { email: request.email })
      : say("ui.weCouldnTEmailTheStepsBut"));
  }

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="setup-title" onCancel={dismiss}
      onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
      <div className={styles.layout}>
        <div className={styles.content}>
          {!started ? (
            <form onSubmit={event => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              void begin({ name: String(data.get("name")).trim(), email: String(data.get("email")).trim() });
            }}>
              <h2 id="setup-title">{say.rich("ui.getReadyForThisSunday", { c1: (chunks) => <span>{chunks}</span> })}</h2>
              <p>{say("ui.yourDownloadStartsStraightAwayWeLl")}</p>
              <label htmlFor="setup-name">{say("ui.yourName")}</label>
              <input id="setup-name" name="name" autoComplete="name" placeholder={say("ui.samuel")} maxLength={60}
                required pattern=".*\S.*" title={say("ui.enterYourName")} />
              <label htmlFor="setup-email">{say("ui.emailAddress")}</label>
              <input id="setup-email" name="email" type="email" autoComplete="email" placeholder="you@church.org"
                maxLength={254} required pattern=".+@.+[.].+" title={say("ui.enterAFullEmailAddressLikeName")} />
              <button type="submit" className={styles.primary}>
                <Download size={18} aria-hidden /> {say("ui.downloadForFree")}
              </button>
            </form>
          ) : (
            <>
              <h2 id="setup-title" ref={doneTitle} tabIndex={-1}>{say.rich("ui.yourDownloadHasStarted", { c1: (chunks) => <span>{chunks}</span> })}</h2>
              <p>{say("ui.whileItFinishesHereSWhatTo")}</p>
              <ol>
                <li>{say("ui.openTheFileAndInstallMakechurcheazy")}</li>
                <li>{say("ui.openTheAppAndSignInWith")}</li>
                <li>{say("ui.connectObsOrVmixOrUseMakechurcheazy")}</li>
              </ol>
              <a className={styles.primary} href={TUTORIALS_URL} target="_blank" rel="noopener noreferrer">
                <Play size={18} aria-hidden /> {say("ui.watchTheTutorials")}
              </a>
              <small role="status">{emailNote}</small>
              <small>{say("ui.nothingDownloading")} <button type="button" onClick={() => void start()}>{say("ui.tryAgain")}</button></small>
            </>
          )}
        </div>
        <div className={styles.preview} aria-hidden>
          <img src="/homepage/bible-obs-live.webp" alt="" />
          <strong>{say("ui.bibleVersesLiveOnScreen")}</strong>
          <span>{say("ui.worksWithObsAndVmixOrOn")}</span>
        </div>
        <button type="button" className={styles.close} aria-label={say("ui.close")} onClick={dismiss}><X size={20} aria-hidden /></button>
      </div>
    </dialog>
  );
}
