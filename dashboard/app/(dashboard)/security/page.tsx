"use client";

import { dateLocale } from "@/i18n/translate";
import { useEffect, useState } from "react";
import { ArrowRight, Chrome, Lock, Mail, Monitor as Desktop, MoreVertical, Shield, Smartphone, Trash2, Loader2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { getSecuritySessions, terminateOtherSessions, getUser, get2FAStatus, type SecuritySession, type User } from "@/lib/api";
import { getUserId } from "@/lib/userId";
import { EmptyState } from "@/components/ui";
import { useTranslations } from "next-intl";

function formatTimeAgo(dateStr: string, t: ReturnType<typeof useTranslations>): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return t("common.justNow");
  if (diff < 3600) return t("common.minutesAgo", { n: Math.floor(diff / 60) });
  if (diff < 86400) return t("common.hoursAgo", { n: Math.floor(diff / 3600) });
  if (diff < 2592000) return t("common.daysAgo", { n: Math.floor(diff / 86400) });
  return new Date(dateStr).toLocaleDateString(dateLocale(), { month: "short", day: "numeric", year: "numeric" });
}

export default function Security() {
  const say = useTranslations();
  const t = useTranslations();
  const userId = getUserId();
  const [user, setUser] = useState<User | null>(null);
  const [sessions, setSessions] = useState<SecuritySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [openDropdown, setOpenDropdown] = useState<number | null>(null);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);

  useEffect(() => {
    if (!userId) { setLoading(false); return; }
    Promise.all([
      getUser(userId).catch(() => null),
      getSecuritySessions(userId).catch(() => []),
      get2FAStatus().catch(() => ({ enabled: false })),
    ])
      .then(([u, s, fa]) => { setUser(u); setSessions(s); setTwoFactorEnabled(fa.enabled); })
      .finally(() => setLoading(false));
  }, [userId]);

  const handleTerminateOthers = async () => {
    if (!userId) return;
    try {
      const currentSession = sessions.find((s) => s.isCurrent);
      if (currentSession?.sessionId) {
        await terminateOtherSessions(userId, currentSession.sessionId);
      }
      const updated = await getSecuritySessions(userId);
      setSessions(updated);
    } catch { }
    setOpenDropdown(null);
  };

  const sessionCount = sessions.length;

  const shownSessions = sessions.slice(0, 3);
  const isMobileSession = (os?: string) => Boolean(os && /Mobile|iPhone|Android/i.test(os));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 pb-16 md:p-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">{t("security.title")}</h1>
        <p className="mt-1 text-base text-text-muted">{t("security.description")}</p>
      </header>

      {/* Security overview */}
      <section aria-labelledby="overview-heading" className={`${CARD} p-5 sm:p-6`}>
        <h2 id="overview-heading" className="text-2xl font-bold tracking-tight text-text-primary">{t("security.overview")}</h2>
        <p className="text-base text-text-muted">{t("security.accountSecurityStatus")}.</p>
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Lock, tint: "green" as Tint, title: t("common.password"), stat: t("security.strong"), pill: "green" as Pill },
            { icon: Smartphone, tint: "amber" as Tint, title: t("security.twoFactorAuth"), stat: twoFactorEnabled ? t("common.enabled") : say("ui.off4"), pill: (twoFactorEnabled ? "green" : "amber") as Pill },
            { icon: Desktop, tint: "blue" as Tint, title: t("security.activeSessions"), stat: loading ? "…" : String(sessionCount), pill: "blue" as Pill },
            { icon: Mail, tint: "green" as Tint, title: t("security.recoveryEmail"), stat: t("common.verified"), pill: "green" as Pill },
          ].map((item) => (
            <div key={item.title} className="flex items-center gap-4 rounded-xl border border-border-subtle bg-surface p-4">
              <IconTile icon={item.icon} tint={item.tint} />
              <div className="min-w-0">
                <dt className="text-lg leading-tight text-text-primary">{item.title}</dt>
                <dd className={`mt-1 inline-flex rounded-full border px-3 py-0.5 text-base font-semibold ${PILL[item.pill]}`}>{item.stat}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      {/* Two-factor: a call to action while it is off */}
      {!loading && !twoFactorEnabled ? (
        <section aria-labelledby="twofa-heading" className="flex flex-col gap-4 rounded-xl border border-brand-blue/20 bg-brand-blue-tint p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="flex flex-1 items-center gap-5">
            <IconTile icon={Shield} tint="blue" size="lg" />
            <span className="hidden h-12 w-px bg-border sm:block" aria-hidden="true" />
            <div>
              <h2 id="twofa-heading" className="text-2xl font-bold tracking-tight text-text-primary">{say("ui.setUpTwoFactorAuthentication")}</h2>
              <p className="text-lg text-text-secondary">{say("ui.useAnAuthenticatorAppToGenerateSign")}</p>
            </div>
          </div>
          <Link href="/security/2fa" className="inline-flex min-h-[52px] shrink-0 items-center justify-center rounded-lg bg-brand-blue px-7 text-lg font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue">
            {say("ui.setUp2fa")}
          </Link>
        </section>
      ) : twoFactorEnabled ? (
        <section aria-labelledby="twofa-heading" className={`${CARD} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6`}>
          <div className="flex flex-1 items-center gap-5">
            <IconTile icon={Shield} tint="green" size="lg" />
            <div>
              <h2 id="twofa-heading" className="text-2xl font-bold tracking-tight text-text-primary">{t("security.twoFactorAuth")}</h2>
              <p className="text-lg text-text-secondary">{t("security.twoFA.authenticatorApp")} · {t("common.enabled")}</p>
            </div>
          </div>
          <Link href="/security/2fa" className={BTN_OUTLINE}>
            <Shield className="h-5 w-5" aria-hidden="true" /> {t("security.manage2FA")}
          </Link>
        </section>
      ) : null}

      {/* Password */}
      <section aria-labelledby="password-heading" className={`${CARD} flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-center gap-4">
          <Lock className="h-8 w-8 shrink-0 text-text-primary" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <h2 id="password-heading" className="text-xl font-bold tracking-tight text-text-primary">{t("common.password")}</h2>
            <p className="text-base text-text-muted">
              {user?.passwordLastChanged ? t("common.lastChanged", { time: formatTimeAgo(user.passwordLastChanged, t) }) : `${t("security.noPasswordChange")}.`}
            </p>
          </div>
        </div>
        <Link href="/security/password" className={BTN_OUTLINE}>
          <Lock className="h-5 w-5" aria-hidden="true" /> {t("security.changePassword")}
        </Link>
      </section>

      {/* Active sessions */}
      <section aria-labelledby="sessions-heading" className={`${CARD} p-5 sm:p-6`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="sessions-heading" className="text-2xl font-bold tracking-tight text-text-primary">{t("security.activeSessions")}</h2>
            <p className="text-base text-text-muted">{t("security.sessionsDescription")}</p>
          </div>
          {!loading && sessions.length > 0 && (
            <Link href="/security/sessions" className={BTN_OUTLINE_BLUE}>
              <Desktop className="h-5 w-5" aria-hidden="true" /> {t("security.manageSessions")}
            </Link>
          )}
        </div>

        <div className="mt-4 rounded-lg border border-border-subtle">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-6 text-base text-text-muted">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> {t("security.loadingSessions")}
            </div>
          ) : sessions.length === 0 ? (
            <EmptyState icon={<Desktop className="h-5 w-5" />} title={t("security.noActiveSessions")} description={t("security.sessionsWillAppear")} />
          ) : (
            <ul className="divide-y divide-border-subtle">
              {shownSessions.map((session, i) => {
                const label = session.browser || session.deviceName || t("security.unknownDevice");
                const Icon: LucideIcon = /chrome/i.test(label) ? Chrome : isMobileSession(session.deviceOs) ? Smartphone : Desktop;
                return (
                  <li key={session.sessionId || i} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-4">
                      <Icon className="h-8 w-8 shrink-0 text-brand-blue" strokeWidth={1.5} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-xl font-semibold text-text-primary">
                          {label}
                          {session.isCurrent && (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">{t("security.current")}</span>
                          )}
                        </p>
                        <p className="text-base text-text-muted">
                          {session.ipAddress || say("ui.ipUnavailable")} · {session.location || say("ui.locationUnavailable")}
                        </p>
                      </div>
                    </div>
                    {!session.isCurrent && (
                      <div className="relative shrink-0">
                        <button
                          onClick={() => setOpenDropdown(openDropdown === i ? null : i)}
                          aria-label={say("ui.sessionOptions")}
                          aria-expanded={openDropdown === i}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-text-secondary hover:bg-elevated focus-visible:outline-2 focus-visible:outline-brand-blue"
                        >
                          <MoreVertical className="h-5 w-5" aria-hidden="true" />
                        </button>
                        {openDropdown === i && (
                          <div className="absolute right-0 top-11 z-10 min-w-[180px] rounded-xl border border-border-subtle bg-surface py-1 shadow-md">
                            <button
                              onClick={handleTerminateOthers}
                              className="flex h-10 w-full items-center gap-2 px-3 text-left text-base text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" /> {t("security.terminate")}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {!loading && sessions.length > 0 && (
          <Link href="/security/sessions" className="mt-4 inline-flex items-center gap-2 py-2 text-lg font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-brand-blue">
            {say("ui.viewAllSession", { sessionCount })}
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Link>
        )}
      </section>
    </div>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

const CARD = "rounded-xl border border-border-subtle bg-surface shadow-xs";
const BTN_OUTLINE =
  "inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-5 text-lg font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const BTN_OUTLINE_BLUE =
  "inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-5 text-lg font-semibold text-brand-blue transition-colors hover:bg-brand-blue-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";

type Tint = "blue" | "green" | "amber";
type Pill = "green" | "amber" | "blue";
const TINT: Record<Tint, string> = {
  blue: "bg-brand-blue-tint text-brand-blue",
  green: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
};
const PILL: Record<Pill, string> = {
  green: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
  blue: "border-blue-200 bg-blue-50 text-blue-700",
};

function IconTile({ icon: Icon, tint, size = "md" }: { icon: LucideIcon; tint: Tint; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-16 w-16 rounded-xl" : "h-14 w-14 rounded-lg";
  return (
    <span className={`flex shrink-0 items-center justify-center ${box} ${TINT[tint]}`} aria-hidden="true">
      <Icon className={size === "lg" ? "h-8 w-8" : "h-7 w-7"} />
    </span>
  );
}
