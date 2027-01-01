import { useCallback, useEffect, useMemo, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import ModalDialog, { ModalChoices, ModalChoice } from "./ModalDialog";
import { ArrowUpRight, CalendarPlus, CheckCircle, Headphones, Video } from "./icons/NativeIcons";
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

const TOPIC_IDS: LiveHelpTopic[] = ["setup", "problem", "question", "other"];

function localTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

function localDay(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "long", month: "short", day: "numeric" }).format(new Date(iso));
}

function zoneName(iso: string, locale: string): string {
  const parts = new Intl.DateTimeFormat(locale, { timeZoneName: "long" }).formatToParts(new Date(iso));
  return parts.find((p) => p.type === "timeZoneName")?.value || Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function startsIn(iso: string, now: number, t: TFunction): string {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return t("home.help.startsNow");
  const mins = Math.floor(ms / 60_000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  if (days > 0) return t("home.help.startsInDays", { count: days, hours });
  if (hours > 0) return t("home.help.startsInHours", { hours, minutes: mins % 60 });
  return t("home.help.startsInMinutes", { minutes: mins });
}

/** One quiet row under the Dashboard features: support on the left, the weekly live class on the right. */
export default function LiveHelpBanner() {
  const { t: tr } = useTranslation();
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const topics = useMemo<ModalChoice[]>(() => TOPIC_IDS.map((id) => ({ id, title: t(`home.help.topic.${id}`) })), [t]);
  const [sessions, setSessions] = useState<LiveHelpSession[]>([]);
  const [registration, setRegistration] = useState<LiveHelpRegistration | null>(null);
  const [loaded, setLoaded] = useState(false);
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

  const sessionChoices = useMemo<ModalChoice[]>(
    () =>
      sessions.map((s) => ({
        id: s.slotId,
        title: `${localDay(s.startsAt, locale)} · ${localTime(s.startsAt, locale)}`,
        meta: t("home.help.nigerianTime", { time: s.watTime }),
      })),
    [sessions, locale, t],
  );

  async function book() {
    if (!topic) return setError(t("home.help.errorTopic"));
    if (topic === "other" && !note.trim()) return setError(t("home.help.errorNote"));
    if (!slotId) return setError(t("home.help.errorSession"));
    setBusy(true);
    setError(null);
    try {
      setRegistration(await bookLiveHelp({ slotId, topic, note: topic === "other" ? note.trim() : undefined, weekly: false }));
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("home.help.errorBook"));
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
      setError(err instanceof Error ? err.message : t("home.help.errorCancel"));
    } finally {
      setBusy(false);
    }
  }

  // Support is always there. The live class half only appears once the sessions have loaded.
  const liveClass = loaded && sessions.length > 0;
  const booked = liveClass ? registration : null;
  const bookedWat = booked ? sessions.find((s) => s.slotId === booked.slotId)?.watTime : undefined;

  return (
    <>
      <section className="help-strip" aria-label={t("home.help.region")}>
        <div className="help-strip__part">
          <Headphones size={20} className="help-strip__icon" aria-hidden="true" />
          <strong className="help-strip__title">{t("home.help.havingIssues")}</strong>
          <button type="button" className="help-strip__link" onClick={openSupportDialog} title={t("home.help.openSupport")}>
            {t("home.help.contactSupport")}
          </button>
          {whatsapp && (
            <a className="help-strip__link" href={supportChannelHref(whatsapp)} target="_blank" rel="noopener noreferrer" title={whatsapp.label}>
              {tr("ui.whatsapp")}
            </a>
          )}
        </div>

        {liveClass && (
          <div className="help-strip__part help-strip__part--class">
            {booked ? (
              <CheckCircle size={20} className="help-strip__icon help-strip__icon--ok" aria-hidden="true" />
            ) : (
              <Video size={20} className="help-strip__icon" aria-hidden="true" />
            )}
            <span className="help-strip__copy">
              <strong className="help-strip__title">{booked ? t("home.help.classBooked") : t("home.help.needWalkthrough")}</strong>
              {booked && (
                <span className="help-strip__when">
                  {t("home.help.dayAtTime", { day: localDay(booked.startsAt, locale), time: localTime(booked.startsAt, locale) })} · {startsIn(booked.startsAt, now, t)}
                </span>
              )}
            </span>
            {booked?.meetUrl && (
              <button type="button" className="help-strip__link" onClick={openModal}>
                {t("home.help.change")}
              </button>
            )}
            <button
              type="button"
              className="help-strip__btn"
              onClick={booked?.meetUrl ? () => void openExternalLink(booked.meetUrl!) : openModal}
            >
              {booked ? (booked.meetUrl ? t("home.help.openMeet") : t("home.help.change")) : t("home.help.joinClass")}
              {(!booked || booked.meetUrl) && <ArrowUpRight size={16} aria-hidden="true" />}
            </button>
          </div>
        )}
      </section>

      {modalOpen && done && booked ? (
        <ModalDialog
          tone="success"
          icon={<CheckCircle size={26} />}
          title={t("home.help.bookedTitle")}
          onClose={() => setModalOpen(false)}
          extra={
            <div className="live-help-modal__summary">
              <strong>
                {localDay(booked.startsAt, locale)} · {localTime(booked.startsAt, locale)}
              </strong>
              <span>
                {bookedWat ? `${t("home.help.nigerianTime", { time: bookedWat })} · ` : ""}{tr("ui.60MinGoogleMeet")} {startsIn(booked.startsAt, now, t)}
              </span>
            </div>
          }
          actions={[
            { label: t("home.help.addToCalendar"), variant: "ghost", icon: <CalendarPlus size={14} />, onClick: () => void openExternalLink(booked.calendarUrl) },
            { label: t("home.help.done"), variant: booked.meetUrl ? "ghost" : "primary", onClick: () => setModalOpen(false) },
            ...(booked.meetUrl
              ? [{ label: t("home.help.openMeet"), variant: "primary" as const, onClick: () => void openExternalLink(booked.meetUrl!) }]
              : []),
          ]}
        >
          {t("home.help.bookedText")}
        </ModalDialog>
      ) : null}

      {modalOpen && !(done && booked) ? (
        <ModalDialog
          tone="brand"
          icon={<Video size={26} />}
          title={t("home.help.getLiveHelp")}
          width={520}
          onClose={() => setModalOpen(false)}
          closeLabel={t("common.close")}
          extra={
            <div className="live-help-modal__scroll">
              <ModalChoices label={t("home.help.topicQuestion")} choices={topics} value={topic} onChange={(id) => setTopic(id as LiveHelpTopic)} />
              {topic === "other" ? (
                <label className="live-help-modal__note">
                  <span className="live-help-modal__note-label">{t("home.help.noteLabel")}</span>
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={LIVE_HELP_NOTE_MAX}
                    rows={4}
                    placeholder={t("home.help.notePlaceholder")}
                    autoFocus
                  />
                  <span className="live-help-modal__note-count">{note.length} / {LIVE_HELP_NOTE_MAX}</span>
                </label>
              ) : null}
              <ModalChoices label={t("home.help.pickSession")} choices={sessionChoices} value={slotId} onChange={setSlotId} />
              {error ? <p className="live-help-modal__error">{error}</p> : null}
            </div>
          }
          hint={t("home.help.hint")}
          actions={[
            ...(booked ? [{ label: t("home.help.cancelBooking"), variant: "dangerGhost" as const, disabled: busy, onClick: () => void cancelBooking() }] : []),
            { label: t("common.close"), variant: "ghost", onClick: () => setModalOpen(false) },
            { label: booked ? t("home.help.saveChange") : t("home.help.bookSession"), variant: "primary", disabled: busy, onClick: () => void book() },
          ]}
        >
          {t("home.help.intro", { zone: zoneName(sessions[0].startsAt, locale) })}
        </ModalDialog>
      ) : null}
    </>
  );
}
