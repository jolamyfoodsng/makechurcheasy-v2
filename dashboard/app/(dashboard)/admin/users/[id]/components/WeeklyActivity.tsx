"use client";

import { useState } from "react";
import { type UserDetail } from "../types";
import { weekName, weekRange } from "../weeks";

const METRIC_LABELS: Record<string, string> = {
  bibleVerses: "Verses shown",
  bibleSearches: "Bible searches",
  songsPresented: "Songs shown",
  songsCreated: "Songs added",
  mediaPresented: "Media shown",
  mediaUploaded: "Media uploaded",
  graphicsShown: "Graphics shown",
  graphicsAdded: "Graphics added",
  liveCaptions: "Voice verses shown",
  notesShown: "Notes and countdowns",
  voiceSessions: "Voice sessions",
  transcripts: "Transcripts",
  translations: "Translations",
  obsConnections: "OBS connected",
  appOpens: "App opened",
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function WeeklyActivity({ user }: { user: UserDetail }) {
  const weeks = user.activityWeeks;
  const [selected, setSelected] = useState(0);
  const week = weeks?.[selected];

  if (!weeks || !week) return <p className="adm-card p-5 adm-hint">Weekly activity could not be loaded.</p>;

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="adm-card p-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a week">
        {weeks.map((w, i) => (
          <button
            key={w.start}
            type="button"
            aria-pressed={i === selected}
            onClick={() => setSelected(i)}
            className={`rounded-lg border px-3 py-1.5 text-left text-xs ${
              i === selected
                ? "border-(--mce-admin-accent) bg-(--mce-admin-accent)/15 text-(--mce-admin-text)"
                : "border-(--mce-admin-border) text-(--mce-admin-text-secondary)"
            }`}
          >
            <span className="block font-semibold">{weekName(w, i)}</span>
            <span className="block">{w.activeDays} of 7 days</span>
          </button>
        ))}
      </div>

      <p className="mt-4 text-sm font-semibold text-(--mce-admin-text)">
        {weekRange(week.start)} · used on {plural(week.activeDays, "day")} · {plural(week.actions, "action")}
      </p>

      <ul className="mt-2 divide-y divide-(--mce-admin-border)">
        {week.days.map((day) => {
          const date = new Date(`${day.date}T00:00:00Z`);
          const details = Object.entries(day.counts).map(([metric, n]) => `${METRIC_LABELS[metric] || metric} ${n}`);
          if (day.streamSeconds) details.push(`Multi-stream ${Math.max(1, Math.round(day.streamSeconds / 60))} min`);
          const future = day.date > today;
          return (
            <li key={day.date} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5">
              <span className="w-28 shrink-0 text-sm text-(--mce-admin-text)">
                {date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}
              </span>
              <span
                className={`w-24 shrink-0 text-sm font-semibold ${
                  day.actions ? "text-(--mce-admin-success)" : "text-(--mce-admin-text-muted)"
                }`}
              >
                {day.actions ? "Used" : future ? "Not yet" : day.opened ? "Opened only" : "Not used"}
              </span>
              <span className="min-w-0 flex-1 text-xs text-(--mce-admin-text-secondary)">{details.join(" · ")}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 adm-hint">
        Weeks run Monday to Sunday (UTC). Used means presented, searched, imported, uploaded, voice or multi-stream.
      </p>
    </div>
  );
}
