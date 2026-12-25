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

  async function begin(request?: SetupRequest) {
    setStarted(true);
    const sent = await start(request);
    if (!request) return;
    setEmailNote(sent
      ? `We’ve emailed these steps to ${request.email}.`
      : "We couldn’t email the steps, but your download isn’t affected.");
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
              <h2 id="setup-title">Get ready for <span>this Sunday.</span></h2>
              <p>Your download starts straight away. We’ll email you the steps to set it up.</p>
              <label htmlFor="setup-name">Your name</label>
              <input id="setup-name" name="name" autoComplete="name" placeholder="Samuel" maxLength={60}
                required pattern=".*\S.*" title="Enter your name" />
              <label htmlFor="setup-email">Email address</label>
              <input id="setup-email" name="email" type="email" autoComplete="email" placeholder="you@church.org"
                maxLength={254} required pattern=".+@.+[.].+" title="Enter a full email address, like name@church.org" />
              <button type="submit" className={styles.primary}>
                <Download size={18} aria-hidden /> Download for free
              </button>
              <button type="button" className={styles.link} onClick={() => void begin()}>Skip, just download</button>
              <small>Setup tips only. Unsubscribe any time.</small>
            </form>
          ) : (
            <>
              <h2 id="setup-title" ref={doneTitle} tabIndex={-1}>Your download <span>has started.</span></h2>
              <p>While it finishes, here’s what to do next.</p>
              <ol>
                <li>Open the file and install MakeChurchEazy.</li>
                <li>Sign in with your email. We’ll send you a code.</li>
                <li>Open OBS Studio and connect it to MakeChurchEazy.</li>
              </ol>
              <a className={styles.primary} href={TUTORIALS_URL} target="_blank" rel="noopener noreferrer">
                <Play size={18} aria-hidden /> Watch the tutorials
              </a>
              <small role="status">{emailNote}</small>
              <small>Nothing downloading? <button type="button" onClick={() => void start()}>Try again</button></small>
            </>
          )}
        </div>
        <div className={styles.preview} aria-hidden>
          <img src="/homepage/bible-obs-live.webp" alt="" />
          <strong>Bible verses, live in OBS</strong>
          <span>Pick a verse and it goes straight to your screen.</span>
        </div>
        <button type="button" className={styles.close} aria-label="Close" onClick={dismiss}><X size={20} aria-hidden /></button>
      </div>
    </dialog>
  );
}
