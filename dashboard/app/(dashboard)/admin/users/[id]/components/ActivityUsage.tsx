"use client";

import { useTranslations } from "next-intl";
import { Monitor, BookOpen, Music, Mic, FileText, Mail, Zap, AlertTriangle, Activity, Tv, Globe, Laptop, Layers, Search } from "lucide-react";
import { formatDuration, formatDateTime, type UserDetail, type EngagementCounts } from "../types";

export default function ActivityUsage({ user, onNavigate }: { user: UserDetail; onNavigate: (tab: "emails" | "logs") => void }) {
  const t = useTranslations();
  return (
    <>
      {/* Usage by period (real events; counts start when each event was added to the app) */}
      <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center">
              <Zap className="w-4 h-4 text-(--mce-admin-accent-bright)" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-(--mce-admin-text)">{t('admin.userDetail.usage.title')}</h2>
              <p className="text-xs text-(--mce-admin-text-muted)">What this church did in the app, by period</p>
            </div>
          </div>
          {user.engagement && (
            <span className="text-xs text-(--mce-admin-text-secondary)">
              Active days: {user.engagement.week.activeDays} in 7 days · {user.engagement.month.activeDays} in 30 days
              {user.engagement.month.lastUseAt ? ` · last real use ${formatDateTime(user.engagement.month.lastUseAt)}` : ""}
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-(--mce-admin-text-muted)">
                <th scope="col" className="py-2 pr-3 text-left font-medium">Activity</th>
                <th scope="col" className="py-2 px-3 text-right font-medium">24 h</th>
                <th scope="col" className="py-2 px-3 text-right font-medium">7 days</th>
                <th scope="col" className="py-2 px-3 text-right font-medium">30 days</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">All time</th>
              </tr>
            </thead>
            <tbody>
              {([
                ["Bible verses shown", "bibleVerses", user.usage.bibleVersesPresented, <BookOpen key="i" className="w-3.5 h-3.5" />],
                ["Bible searches", "bibleSearches", user.usage.bibleSearches, <Search key="i" className="w-3.5 h-3.5" />],
                ["Worship songs shown", "songsPresented", user.usage.songsPresented, <Music key="i" className="w-3.5 h-3.5" />],
                ["Songs created / imported", "songsCreated", user.usage.songsCreated, <Music key="i" className="w-3.5 h-3.5" />],
                ["Media shown", "mediaPresented", user.usage.mediaPresented, <Monitor key="i" className="w-3.5 h-3.5" />],
                ["Media uploaded", "mediaUploaded", user.usage.mediaUploaded, <Monitor key="i" className="w-3.5 h-3.5" />],
                ["Broadcast graphics shown", "graphicsShown", user.usage.graphicsShown, <Tv key="i" className="w-3.5 h-3.5" />],
                ["Speech-to-scripture sessions", "voiceSessions", user.usage.voiceSessions, <Mic key="i" className="w-3.5 h-3.5" />],
                ["Live captions sent", "liveCaptions", user.usage.liveCaptionsSent, <Mic key="i" className="w-3.5 h-3.5" />],
                ["Transcripts", "transcripts", user.usage.transcriptCount, <FileText key="i" className="w-3.5 h-3.5" />],
                ["OBS connections", "obsConnections", user.usage.obsConnections, <Layers key="i" className="w-3.5 h-3.5" />],
                ["App opens", "appOpens", user.usage.appOpens, <Laptop key="i" className="w-3.5 h-3.5" />],
              ] as Array<[string, keyof EngagementCounts, number | undefined, React.ReactNode]>).map(([label, key, allTime, icon]) => (
                <tr key={label} className="border-t border-(--mce-admin-border)">
                  <td className="py-2 pr-3 text-(--mce-admin-text-secondary)"><span className="inline-flex items-center gap-2 text-(--mce-admin-text-secondary)">{icon}<span className="text-(--mce-admin-text-secondary)">{label}</span></span></td>
                  {(["day", "week", "month"] as const).map((w) => (
                    <td key={w} className="py-2 px-3 text-right font-mono text-(--mce-admin-text)">
                      {user.engagement ? Number(user.engagement[w][key] || 0).toLocaleString() : "—"}
                    </td>
                  ))}
                  <td className="py-2 pl-3 text-right font-mono font-semibold text-(--mce-admin-text)">{typeof allTime === "number" ? allTime.toLocaleString() : "—"}</td>
                </tr>
              ))}
              <tr className="border-t border-(--mce-admin-border)">
                <td className="py-2 pr-3 text-(--mce-admin-text-secondary)"><span className="inline-flex items-center gap-2 text-(--mce-admin-text-secondary)"><Mic className="w-3.5 h-3.5" /><span className="text-(--mce-admin-text-secondary)">Speech-to-scripture time</span></span></td>
                {(["day", "week", "month"] as const).map((w) => (
                  <td key={w} className="py-2 px-3 text-right font-mono text-(--mce-admin-text)">{user.engagement ? formatDuration(user.engagement[w].voiceSeconds) : "—"}</td>
                ))}
                <td className="py-2 pl-3 text-right font-mono font-semibold text-(--mce-admin-text)">{typeof user.usage.voiceMinutes === "number" ? formatDuration(user.usage.voiceMinutes * 60) : `${user.usage.aiHoursUsed} h`}</td>
              </tr>
              <tr className="border-t border-(--mce-admin-border)">
                <td className="py-2 pr-3 text-(--mce-admin-text-secondary)"><span className="inline-flex items-center gap-2 text-(--mce-admin-text-secondary)"><Globe className="w-3.5 h-3.5" /><span className="text-(--mce-admin-text-secondary)">Multi-stream time</span></span></td>
                {(["day", "week", "month"] as const).map((w) => (
                  <td key={w} className="py-2 px-3 text-right font-mono text-(--mce-admin-text)">{user.engagement ? formatDuration(user.engagement[w].multistreamSeconds) : "—"}</td>
                ))}
                <td className="py-2 pl-3 text-right font-mono font-semibold text-(--mce-admin-text)">{user.insights ? formatDuration(user.insights.multistream.seconds) : "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {user.insights && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Multi-stream */}
          <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center"><Globe className="w-4 h-4 text-(--mce-admin-accent-bright)" /></div>
                <div>
                  <h2 className="text-sm font-semibold text-(--mce-admin-text)">Multi-stream</h2>
                  <p className="text-xs text-(--mce-admin-text-muted)">Sessions are kept for 90 days</p>
                </div>
              </div>
              <a href="/admin/multistream" className="text-xs font-medium text-(--mce-admin-accent-bright) hover:underline">All churches →</a>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              {[
                ["Sessions", user.insights.multistream.sessions.toLocaleString()],
                ["Total time", formatDuration(user.insights.multistream.seconds)],
                ["Errors", user.insights.multistream.errors.toLocaleString()],
                ["Last used", user.insights.multistream.lastAt ? formatDateTime(user.insights.multistream.lastAt) : "Never"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-(--mce-admin-border) bg-(--mce-admin-bg)/40 px-3 py-2">
                  <p className="text-xs uppercase tracking-wide text-(--mce-admin-text-muted)">{label}</p>
                  <p className="text-sm font-semibold text-(--mce-admin-text)">{value}</p>
                </div>
              ))}
            </div>
            {user.insights.multistream.platforms.length > 0 && (
              <p className="mb-3 text-xs text-(--mce-admin-text-secondary)">Platforms tried: <span className="text-(--mce-admin-text)">{user.insights.multistream.platforms.join(", ")}</span></p>
            )}
            {user.insights.multistream.recentSessions.length ? (
              <ul className="divide-y divide-(--mce-admin-border) text-xs">
                {user.insights.multistream.recentSessions.map((s, i) => (
                  <li key={`${s.startedAt}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-(--mce-admin-text-secondary)">{formatDateTime(s.startedAt)} · {s.profileName || "Profile"}</span>
                    <span className="text-(--mce-admin-text-secondary)">{s.channels.map((c) => c.platform || c.name).filter(Boolean).join(", ") || "—"}</span>
                    <span className="font-mono text-(--mce-admin-text)">{formatDuration(s.seconds)}</span>
                    <span className={s.errorCount ? "text-(--mce-admin-danger)" : "text-(--mce-admin-text-muted)"}>{s.errorCount ? `${s.errorCount} error${s.errorCount === 1 ? "" : "s"}${s.lastErrorCode ? ` (${s.lastErrorCode})` : ""}` : s.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-(--mce-admin-text-muted)">This church hasn't used multi-stream yet.</p>
            )}
            {user.insights.multistream.recentErrors.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-(--mce-admin-danger)">Recent multi-stream errors</p>
                <ul className="space-y-1.5 text-xs">
                  {user.insights.multistream.recentErrors.map((e, i) => (
                    <li key={`${e.createdAt}-${i}`} className="rounded-lg border border-(--mce-admin-danger)/40 bg-(--mce-admin-danger)/20 px-3 py-2 text-(--mce-admin-text-secondary)">
                      <span className="font-mono text-(--mce-admin-danger)">{e.code}</span> · {e.stage} · {formatDateTime(e.createdAt)}
                      <div className="text-(--mce-admin-text-secondary)">{e.message}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Emails, errors and graphics */}
          <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-(--mce-admin-success)/15 flex items-center justify-center"><Mail className="w-4 h-4 text-(--mce-admin-success)" /></div>
                  <h2 className="text-sm font-semibold text-(--mce-admin-text)">Emails received</h2>
                </div>
                <button type="button" onClick={() => onNavigate("emails")} className="text-xs font-medium text-(--mce-admin-accent-bright) hover:underline">Open Emails tab →</button>
              </div>
              <p className="text-sm text-(--mce-admin-text)">
                <span className="font-semibold">{user.insights.emails.total.toLocaleString()}</span> total · {user.insights.emails.last30Days.toLocaleString()} in 30 days
                {user.insights.emails.failed ? <span className="text-(--mce-admin-danger)"> · {user.insights.emails.failed} failed</span> : null}
              </p>
              {user.insights.emails.last && (
                <p className="mt-1 text-xs text-(--mce-admin-text-secondary)">Last: “{user.insights.emails.last.subject}” · {formatDateTime(user.insights.emails.last.createdAt)}</p>
              )}
            </div>
            <div className="border-t border-(--mce-admin-border) pt-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-(--mce-admin-danger)/15 flex items-center justify-center"><AlertTriangle className="w-4 h-4 text-(--mce-admin-danger)" /></div>
                  <h2 className="text-sm font-semibold text-(--mce-admin-text)">App errors</h2>
                </div>
                <button type="button" onClick={() => onNavigate("logs")} className="text-xs font-medium text-(--mce-admin-accent-bright) hover:underline">Open Logs tab →</button>
              </div>
              <p className="text-sm text-(--mce-admin-text)">
                <span className="font-semibold">{user.insights.errors.total.toLocaleString()}</span> total · {user.insights.errors.last30Days.toLocaleString()} in 30 days
              </p>
              {user.insights.errors.last && (
                <p className="mt-1 text-xs text-(--mce-admin-text-secondary) break-words">Last: {user.insights.errors.last.message} {user.insights.errors.last.pathname ? `(${user.insights.errors.last.pathname})` : ""} · {formatDateTime(user.insights.errors.last.createdAt)}</p>
              )}
            </div>
            <div className="border-t border-(--mce-admin-border) pt-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center"><Tv className="w-4 h-4 text-(--mce-admin-accent-bright)" /></div>
                <h2 className="text-sm font-semibold text-(--mce-admin-text)">Broadcast graphics used</h2>
              </div>
              {user.insights.graphics.length ? (
                <ul className="divide-y divide-(--mce-admin-border) text-xs">
                  {user.insights.graphics.map((g) => (
                    <li key={g.graphicId} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="truncate text-(--mce-admin-text)">{g.name}</span>
                      <span className="shrink-0 text-(--mce-admin-text-secondary)">added {g.addedCount}× · shown {g.shownCount}×{g.lastShownAt ? ` · ${formatDateTime(g.lastShownAt)}` : ""}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-(--mce-admin-text-muted)">No graphics added or shown yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
