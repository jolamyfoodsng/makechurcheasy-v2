import { useCallback, useEffect, useMemo, useState } from "react";
import ModalDialog, { ModalChoices, ModalChoice } from "./ModalDialog";
import { ArrowUpRight, CalendarPlus, CheckCircle, ChevronDown, ChevronUp, Headphones, HelpCircle, MessageCircle, Video } from "./icons/NativeIcons";
import { useAdminControls } from "../hooks/useAdminControls";
import { openSupportDialog } from "../services/supportDialog";
import { supportChannelHref } from "./SupportDialog";
import {
  bookLiveHelp,
  cancelLiveHelp,
  fetchLiveHelp,
  openExternalLink,
  type LiveHelpRegistration,
  type LiveHelpSession,
  type LiveHelpTopic,
  LIVE_HELP_NOTE_MAX,
} from "../services/liveHelpService";
import "./LiveHelpBanner.css";

const TOPICS: ModalChoice[] = [
  { id: "setup", title: "I'm new, help me set up" },
  { id: "problem", title: "Something isn't working" },
  { id: "question", title: "I have a question" },
  { id: "other", title: "Other" },
];

function localTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

function localDay(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" }).format(new Date(iso));
}

function zoneName(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZoneName: "long" }).formatToParts(new Date(iso));
  return parts.find((p) => p.type === "timeZoneName")?.value || "your time zone";
}

function startsIn(iso: string, now: number): string {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "happening now";
  const mins = Math.floor(ms / 60_000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  if (days > 0) return `in ${days} day${days === 1 ? "" : "s"} ${hours} h`;
  if (hours > 0) return `in ${hours} h ${mins % 60} min`;
  return `in ${mins} min`;
}

/**
 * Weekly live help on Google Meet. Open by default every time the Dashboard loads;
 * minimizing folds it into one line until the next visit.
 */
export default function LiveHelpBanner() {
  const [sessions, setSessions] = useState<LiveHelpSession[]>([]);
  const [registration, setRegistration] = useState<LiveHelpRegistration | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [topic, setTopic] = useState<LiveHelpTopic | "">("");
  const [note, setNote] = useState("");
  const [slotId, setSlotId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const whatsapp = useAdminControls().support.channels.find((c) => c.kind === "whatsapp" && c.enabled && c.value);

  useEffect(() => {
    let cancelled = false;
    fetchLiveHelp()
      .then((state) => {
        if (cancelled) return;
        setSessions(state.sessions);
        setRegistration(state.registration);
        setLoaded(true);
      })
      .catch(() => {
        // Optional feature: stay quiet when offline.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const openModal = useCallback(() => {
    setDone(false);
    setError(null);
    if (registration) {
      setTopic(registration.topic);
      setNote(registration.note || "");
      setSlotId(registration.slotId);
    }
    setModalOpen(true);
  }, [registration]);

  const minimize = useCallback(() => {
    setModalOpen(false);
    setMinimized(true);
  }, []);

  const sessionChoices = useMemo<ModalChoice[]>(
    () =>
      sessions.map((s) => ({
        id: s.slotId,
        title: `${localDay(s.startsAt)} · ${localTime(s.startsAt)}`,
        meta: `${s.watTime} Nigerian time`,
      })),
    [sessions],
  );

  async function book() {
    if (!topic) return setError("Tell us what you need help with.");
    if (topic === "other" && !note.trim()) return setError("Tell us a little about what you need.");
    if (!slotId) return setError("Pick a session time.");
    setBusy(true);
    setError(null);
    try {
      setRegistration(await bookLiveHelp({ slotId, topic, note: topic === "other" ? note.trim() : undefined, weekly: false }));
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not book. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelBooking() {
    setBusy(true);
    setError(null);
    try {
      await cancelLiveHelp();
      setRegistration(null);
      setTopic("");
      setNote("");
      setSlotId("");
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // Support is always there. The live class half only appears once the sessions have loaded.
  const liveClass = loaded && sessions.length > 0;
  const booked = liveClass ? registration : null;
  const bookedWat = booked ? sessions.find((s) => s.slotId === booked.slotId)?.watTime : undefined;

  const contactButton = (
    <button type="button" className="app-btn" onClick={openSupportDialog} title="Open Support">
      <HelpCircle size={16} aria-hidden="true" />
      Contact support
    </button>
  );
  const whatsappLink = whatsapp ? (
    <a className="help-card__link" href={supportChannelHref(whatsapp)} target="_blank" rel="noopener noreferrer" title={whatsapp.label}>
      <MessageCircle size={16} aria-hidden="true" />
      WhatsApp
    </a>
  ) : null;

  return (
    <>
      {minimized ? (
        <section className={`help-card help-card--min${booked ? " help-card--booked" : ""}`} aria-label="Help">
          <div className="help-card__line">
            <span className="help-card__min-title">
              <Headphones size={18} aria-hidden="true" />
              <strong>Having issues?</strong>
            </span>
            <span className="help-card__min-actions">
              {contactButton}
              {whatsappLink}
            </span>
          </div>
          {liveClass && (
            <>
              <span className="help-card__divider" aria-hidden="true" />
              <div className="help-card__line">
                {booked ? <CheckCircle size={18} aria-hidden="true" /> : <Video size={18} aria-hidden="true" />}
                {booked ? (
                  <span>
                    <strong>Live class booked:</strong> {localDay(booked.startsAt)}, {localTime(booked.startsAt)} · starts {startsIn(booked.startsAt, now)}
                  </span>
                ) : (
                  <strong>Need a walkthrough?</strong>
                )}
                <button type="button" className="help-card__join" onClick={openModal}>
                  {booked ? "Change" : "Join live class"}
                </button>
              </div>
            </>
          )}
          <button type="button" className="help-card__fold" onClick={() => setMinimized(false)} aria-label="Show the full help card" title="Show the full help card">
            <ChevronDown size={16} />
          </button>
        </section>
      ) : (
        <section className={`help-card${booked ? " help-card--booked" : ""}${liveClass ? "" : " help-card--single"}`} aria-label="Help">
          <div className="help-card__col">
            <div className="help-card__head">
              <Headphones size={32} className="help-card__icon" aria-hidden="true" />
              <div>
                <h2 className="help-card__title">Having issues?</h2>
                <p className="help-card__text">We will be more than happy to help. We respond in seconds.</p>
              </div>
            </div>
            <div className="help-card__actions">
              {contactButton}
              {whatsappLink}
            </div>
          </div>

          {liveClass && (
            <>
              <span className="help-card__divider" aria-hidden="true" />
              <div className="help-card__col">
                <div className="help-card__head">
                  {booked ? (
                    <CheckCircle size={32} className="help-card__icon help-card__icon--ok" aria-hidden="true" />
                  ) : (
                    <Video size={32} className="help-card__icon" aria-hidden="true" />
                  )}
                  <div>
                    <h2 className="help-card__title">{booked ? "Live class booked" : "Need a walkthrough?"}</h2>
                    <p className="help-card__text">
                      {booked
                        ? `${localDay(booked.startsAt)} at ${localTime(booked.startsAt)} · starts ${startsIn(booked.startsAt, now)}`
                        : "Join a live class for step-by-step help."}
                    </p>
                  </div>
                </div>
                <div className="help-card__actions">
                  {booked ? (
                    <>
                      <button type="button" className="app-btn" onClick={openModal}>
                        Change
                      </button>
                      {booked.meetUrl && (
                        <button type="button" className="help-card__join" onClick={() => void openExternalLink(booked.meetUrl!)}>
                          Open Meet link
                          <ArrowUpRight size={16} aria-hidden="true" />
                        </button>
                      )}
                    </>
                  ) : (
                    <button type="button" className="help-card__join" onClick={openModal}>
                      Join live class
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          <button type="button" className="help-card__fold" onClick={() => setMinimized(true)} aria-label="Minimize" title="Minimize">
            <ChevronUp size={16} />
          </button>
        </section>
      )}

      {modalOpen && done && booked ? (
        <ModalDialog
          tone="success"
          icon={<CheckCircle size={26} />}
          title="Your help session is booked"
          onClose={() => setModalOpen(false)}
          extra={
            <div className="live-help-modal__summary">
              <strong>
                {localDay(booked.startsAt)} · {localTime(booked.startsAt)}
              </strong>
              <span>
                {bookedWat ? `${bookedWat} Nigerian time · ` : ""}60 min · Google Meet · starts {startsIn(booked.startsAt, now)}
              </span>
            </div>
          }
          actions={[
            { label: "Add to calendar", variant: "ghost", icon: <CalendarPlus size={14} />, onClick: () => void openExternalLink(booked.calendarUrl) },
            { label: "Done", variant: booked.meetUrl ? "ghost" : "primary", onClick: () => setModalOpen(false) },
            ...(booked.meetUrl
              ? [{ label: "Open Meet link", variant: "primary" as const, onClick: () => void openExternalLink(booked.meetUrl!) }]
              : []),
          ]}
        >
          We sent the Google Meet link to your email. Open it a few minutes early, with the problem on screen so we can fix it together.
        </ModalDialog>
      ) : null}

      {modalOpen && !(done && booked) ? (
        <ModalDialog
          tone="brand"
          icon={<Video size={26} />}
          title="Get live help"
          width={520}
          onClose={minimize}
          closeLabel="Minimize"
          extra={
            <div className="live-help-modal__scroll">
              <ModalChoices label="What do you need help with?" choices={TOPICS} value={topic} onChange={(id) => setTopic(id as LiveHelpTopic)} />
              {topic === "other" ? (
                <label className="live-help-modal__note">
                  <span className="live-help-modal__note-label">Tell us what you need</span>
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={LIVE_HELP_NOTE_MAX}
                    rows={4}
                    placeholder="For example: I want help setting up my church screens for Sunday."
                    autoFocus
                  />
                  <span className="live-help-modal__note-count">{note.length} / {LIVE_HELP_NOTE_MAX}</span>
                </label>
              ) : null}
              <ModalChoices label="Pick a session" choices={sessionChoices} value={slotId} onChange={setSlotId} />
              {error ? <p className="live-help-modal__error">{error}</p> : null}
            </div>
          }
          hint="We email you the Google Meet link now and a reminder an hour before. Tell us the problem and we come ready to fix it."
          actions={[
            ...(booked ? [{ label: "Cancel my booking", variant: "dangerGhost" as const, disabled: busy, onClick: () => void cancelBooking() }] : []),
            { label: "Minimize", variant: "ghost", onClick: minimize },
            { label: booked ? "Save change" : "Book my help session", variant: "primary", disabled: busy, onClick: () => void book() },
          ]}
        >
          Tell us what you need, then pick a time. Times are in your time zone: {zoneName(sessions[0].startsAt)}.
        </ModalDialog>
      ) : null}
    </>
  );
}
