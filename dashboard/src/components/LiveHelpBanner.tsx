"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CalendarPlus, CheckCircle2, Headphones, Loader2, MessageCircle, Video, X } from "lucide-react";
import Link from "next/link";

interface LiveSession {
  slotId: string;
  day: string;
  watTime: string;
  startsAt: string;
  durationMin: number;
}

interface LiveRegistration {
  slotId: string;
  startsAt: string;
  topic: Topic;
  note?: string;
  weekly: boolean;
  meetUrl: string | null;
  calendarUrl: string;
}

type Topic = "setup" | "problem" | "question" | "other";

const NOTE_MAX = 500;

const TOPICS: { id: Topic; label: string }[] = [
  { id: "setup", label: "I'm new, help me set up" },
  { id: "problem", label: "Something isn't working" },
  { id: "question", label: "I have a question" },
  { id: "other", label: "Other" },
];

async function call<T>(method: string, body?: unknown): Promise<T> {
  const res = await fetch("/api/live-sessions", {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data as T;
}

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

export default function LiveHelpBanner() {
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [registration, setRegistration] = useState<LiveRegistration | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [note, setNote] = useState("");
  const [slotId, setSlotId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    call<{ sessions: LiveSession[]; registration: LiveRegistration | null }>("GET")
      .then((data) => {
        if (cancelled) return;
        setSessions(data.sessions);
        setRegistration(data.registration);
        setLoaded(true);
      })
      .catch(() => {
        // The banner is optional: if it cannot load, show nothing rather than an error.
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // An email link like /dashboard?liveSlot=fri-1800 opens the booking dialog with that session picked.
  useEffect(() => {
    if (!loaded) return;
    const wanted = new URLSearchParams(window.location.search).get("liveSlot");
    if (!wanted || !sessions.some((s) => s.slotId === wanted)) return;
    setDone(false);
    setError(null);
    if (registration) {
      setTopic(registration.topic);
      setNote(registration.note || "");
    }
    setSlotId(wanted);
    setModalOpen(true);
    // Runs once, when the sessions first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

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

  const byDay = useMemo(() => {
    const groups: { day: string; items: LiveSession[] }[] = [];
    for (const s of sessions) {
      const label = localDay(s.startsAt);
      const group = groups.find((g) => g.day === label);
      if (group) group.items.push(s);
      else groups.push({ day: label, items: [s] });
    }
    return groups;
  }, [sessions]);

  async function book() {
    if (!topic || !slotId) {
      setError(!topic ? "Tell us what you need help with." : "Pick a session time.");
      return;
    }
    if (topic === "other" && !note.trim()) {
      setError("Tell us a little about what you need.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { registration: reg } = await call<{ registration: LiveRegistration }>("POST", { slotId, topic, note: topic === "other" ? note.trim() : undefined, weekly: false });
      setRegistration(reg);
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
      await call("DELETE");
      setRegistration(null);
      setTopic(null);
      setNote("");
      setSlotId(null);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) return null;

  const booked = registration;
  const bookedSession = booked ? sessions.find((s) => s.slotId === booked.slotId) : null;

  return (
    <>
      <section
        aria-label="Help"
        className={`grid rounded-xl border border-border-subtle bg-surface shadow-xs ${sessions.length > 0 ? "@2xl:grid-cols-2" : ""}`}
      >
        <div className="flex items-start gap-4 p-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand-blue-tint text-brand-blue" aria-hidden="true">
            <Headphones className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-text-primary">Having issues?</h2>
            <p className="text-sm text-text-secondary">Get help from our support team.</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4">
              <Link href="/support" className="inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-blue hover:underline">
                Contact support
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="https://chat.whatsapp.com/EQIuXfpCTBOG7YOSf2nKqU?mode=gi_t"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-blue hover:underline"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                WhatsApp
              </a>
            </div>
          </div>
        </div>

        {sessions.length > 0 && (
          <div className="flex items-start gap-4 border-t border-border-subtle p-5 @2xl:border-l @2xl:border-t-0">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${booked ? "bg-emerald-50 text-emerald-600" : "bg-brand-blue-tint text-brand-blue"}`}
              aria-hidden="true"
            >
              {booked ? <CheckCircle2 className="h-6 w-6" /> : <Video className="h-6 w-6" />}
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-text-primary">{booked ? "Live class booked" : "Need a walkthrough?"}</h2>
              <p className="text-sm text-text-secondary">
                {booked
                  ? `${localDay(booked.startsAt)} at ${localTime(booked.startsAt)} · starts ${startsIn(booked.startsAt, now)}`
                  : "Join a live session and we'll walk you through it step by step."}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-4">
                {booked ? (
                  <>
                    {booked.meetUrl && (
                      <a href={booked.meetUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-blue hover:underline">
                        Open Meet link
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                    <button type="button" onClick={openModal} className="inline-flex items-center py-2 text-sm font-semibold text-brand-blue hover:underline">
                      Change
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={openModal} className="inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-blue hover:underline">
                    Join live class
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Get live help">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setModalOpen(false)} />
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            {done && booked ? (
              <div className="p-6">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50">
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                </div>
                <h3 className="mt-3 text-center text-lg font-bold text-slate-900">Your help session is booked</h3>
                <p className="mt-1.5 text-center text-sm text-slate-600">
                  We sent the Google Meet link to your email. Open it a few minutes early, with the problem on screen so we can fix it together.
                </p>
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="font-semibold text-slate-900">{localDay(booked.startsAt)} · {localTime(booked.startsAt)}</p>
                  <p className="text-xs text-slate-500">
                    {bookedSession ? `${bookedSession.watTime} Nigerian time · ` : ""}60 min · Google Meet · starts {startsIn(booked.startsAt, now)}
                  </p>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                  <a href={booked.calendarUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                    <CalendarPlus className="h-4 w-4" /> Add to calendar
                  </a>
                  <div className="flex gap-2">
                    <button onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">Done</button>
                    {booked.meetUrl && (
                      <a href={booked.meetUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#0067C0] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#005BAA]">Open Meet link</a>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 p-6 pb-2">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Get live help</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      Tell us what you need, then pick a time. Times are in your time zone: <strong className="text-slate-900">{zoneName(sessions[0].startsAt)}</strong>.
                    </p>
                  </div>
                  <button onClick={() => setModalOpen(false)} aria-label="Close" className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
                </div>
                <div className="px-6">
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">What do you need help with?</p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {TOPICS.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setTopic(t.id)}
                        aria-pressed={topic === t.id}
                        className={`rounded-lg border px-3 py-2.5 text-sm font-semibold ${topic === t.id ? "border-[#0067C0] bg-blue-50 text-[#005BAA]" : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"}`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  {topic === "other" && (
                    <label className="mt-3 block">
                      <span className="text-xs font-semibold text-slate-600">Tell us what you need</span>
                      <textarea
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        maxLength={NOTE_MAX}
                        rows={4}
                        autoFocus
                        placeholder="For example: I want help setting up my church screens for Sunday."
                        className="mt-1 w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0067C0] focus:outline-none"
                      />
                      <span className="mt-0.5 block text-right text-[11px] text-slate-400">{note.length} / {NOTE_MAX}</span>
                    </label>
                  )}
                  <p className="mt-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">Pick a session</p>
                  {byDay.map((group) => (
                    <div key={group.day} className="mt-2">
                      <p className="mb-1 text-xs font-semibold text-slate-600">{group.day}</p>
                      <div className="space-y-1.5">
                        {group.items.map((s) => (
                          <label
                            key={s.slotId}
                            className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 ${slotId === s.slotId ? "border-[#0067C0] bg-blue-50" : "border-slate-200 bg-slate-50 hover:bg-slate-100"}`}
                          >
                            <input type="radio" name="live-session" className="h-4 w-4 accent-[#0067C0]" checked={slotId === s.slotId} onChange={() => setSlotId(s.slotId)} />
                            <span className="text-[15px] font-bold text-slate-900">{localTime(s.startsAt)}</span>
                            <span className="text-xs text-slate-500">{s.durationMin} min</span>
                            <span className="ml-auto text-xs text-slate-500">{s.watTime} Nigerian time</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  <p className="mt-3 rounded-lg border border-slate-200 p-3 text-xs leading-relaxed text-slate-500">
                    We email you the Google Meet link now and a reminder an hour before. Tell us the problem and we come ready to fix it.
                  </p>
                  {error && <p className="mt-3 text-sm font-medium text-red-600">{error}</p>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 p-6 pt-4">
                  {booked ? (
                    <button onClick={cancelBooking} disabled={busy} className="text-sm font-semibold text-red-600 hover:underline disabled:opacity-50">
                      Cancel my booking
                    </button>
                  ) : <span />}
                  <div className="flex gap-2">
                    <button onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                      Close
                    </button>
                    <button onClick={book} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[#0067C0] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#005BAA] disabled:opacity-50">
                      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                      {booked ? "Save change" : "Book my help session"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
