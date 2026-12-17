"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Church, AlertTriangle, Activity, ExternalLink, Phone, Key, Users, Share2, Fingerprint } from "lucide-react";
import type { PlanConfig } from "@/lib/planConfigService";
import { getCountryDisplayName, formatRelativeTime } from "../types";
import { getActivityScore, type UserActionProps } from "../derived";
import DangerZone from "./DangerZone";
import InfoRow from "./InfoRow";
import PlanBillingCard from "./PlanBillingCard";
import TemporaryPlanCard from "./TemporaryPlanCard";
import TrialCard from "./TrialCard";
import AmbassadorCard from "./AmbassadorCard";
import { formatAdminDate } from "@/components/admin/AdminUi";

export default function ProfileTab(props: UserActionProps & { planConfig: PlanConfig | null; defaultTrialDays: number | null }) {
  const { user, planConfig, defaultTrialDays } = props;
  const base: UserActionProps = { user, onPatch: props.onPatch, onChanged: props.onChanged, notify: props.notify };
  const t = useTranslations();
  const activityScore = getActivityScore(user);
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 flex flex-col justify-between space-y-6">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-(--mce-admin-border)">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center">
                  <Users className="w-4 h-4 text-(--mce-admin-accent-bright)" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-(--mce-admin-text)">{t('admin.userDetail.accountInfo')}</h2>
                  <p className="text-xs text-(--mce-admin-text-muted)">Contact & login authentication details</p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${user.accountStatus === "suspended" ? "bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border border-(--mce-admin-danger)/50" : "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50"}`}>
                {user.accountStatus === "suspended" ? "Suspended" : "Active"}
              </span>
            </div>

            <div className="mt-3 space-y-1">
              <InfoRow label="Full name" value={user.name || "—"} />
              <InfoRow label="Email address">
                <div className="flex items-center gap-1.5 justify-end">
                  <span className="text-sm text-(--mce-admin-text-secondary) font-medium truncate">{user.email}</span>
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold ${user.emailVerified ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50" : "bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/50"}`}>
                    {user.emailVerified ? "Verified" : "Unverified"}
                  </span>
                </div>
              </InfoRow>
              <InfoRow label="Phone number" value={user.phone || "—"} />
              <InfoRow label="Signup Country" value={getCountryDisplayName(user.signupCountry || user.country)} />
              {user.signupCity && (
                <InfoRow label="Signup City" value={user.signupCity} />
              )}
              {user.lastLoginCountry && user.lastLoginCountry !== (user.signupCountry || user.country) && (
                <InfoRow label="Latest Login Country" value={`${getCountryDisplayName(user.lastLoginCountry)} (Detected)`} />
              )}
              <InfoRow label="Location (City / State)" value={[user.city, user.state].filter(Boolean).join(", ") || "—"} />
              <InfoRow label="Preferred language" value={user.language ? user.language.toUpperCase() : "English (EN)"} />
              <InfoRow label={t('admin.userDetail.appId')} value={user.appId || "—"} />
              <InfoRow label="Role" value={user.role} />
              <InfoRow label="Two-Factor Auth (2FA)">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold ${user.twoFactorEnabled ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50" : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)"}`}>
                  <Key className="w-3 h-3" /> {user.twoFactorEnabled ? "Enabled" : "Disabled"}
                </span>
              </InfoRow>
              <InfoRow label="Auth provider" value={user.authProvider ? user.authProvider.toUpperCase() : "CREDENTIALS"} />
            </div>
          </div>

          {/* Ministry Profile Section */}
          <div className="pt-4 border-t border-(--mce-admin-border)">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-(--mce-admin-accent)/15 flex items-center justify-center">
                <Church className="w-4 h-4 text-(--mce-admin-accent-bright)" />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-(--mce-admin-text) uppercase tracking-wider">Church & Ministry Profile</h3>
              </div>
            </div>
            <div className="space-y-1">
              <InfoRow label="Church name" value={user.churchName || "—"} />
              <InfoRow label="Church role / Position" value={user.churchRole || "—"} />
              <InfoRow label="Denomination" value={user.denomination || "—"} />
              <InfoRow label="Congregation size" value={user.churchSize || "—"} />
            </div>
          </div>
        </div>

        {/* Combined Column 2: Plan, Billing & App Hardware */}
<PlanBillingCard {...base} planConfig={planConfig} />
        {/* Growth, Referral & Access Card */}
        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 md:col-span-2">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-xl bg-(--mce-admin-success)/15 flex items-center justify-center">
              <Share2 className="w-4 h-4 text-(--mce-admin-success)" />
            </div>
            <h2 className="text-sm font-semibold text-(--mce-admin-text)">Growth, Referrals & Network</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1">
            <InfoRow label="Referral code" value={user.referralCode || "—"} />
            <InfoRow label="Referred by" value={(() => { const code = typeof user.referredBy === "string" ? user.referredBy : String((user.referredBy as unknown as { code?: string } | null)?.code || ""); if (!code) return "Direct / None"; return user.referredByName ? `${user.referredByName} · ${code}` : code; })()} />
            <InfoRow
              label="Came from"
              value={user.signupSource ? user.signupSource.label : "Not recorded"}
              subValue={user.signupSource
                ? [
                    user.signupSource.campaign && `Campaign: ${user.signupSource.campaign}`,
                    user.signupSource.medium && `Medium: ${user.signupSource.medium}`,
                    user.signupSource.referrerHost && `Linked from ${user.signupSource.referrerHost}`,
                    user.signupSource.landingPath && `Landed on ${user.signupSource.landingPath}`,
                    user.signupSource.firstSeenAt && `First visit ${formatAdminDate(user.signupSource.firstSeenAt, { time: false })}`,
                    user.signupSource.signupClient === "desktop" ? "Signed up in the desktop app" : null,
                  ].filter(Boolean).join(" · ") || null
                : "Signed up before sources were recorded"}
            />
            <InfoRow label="IP Address" value={user.lastIp || "—"} />
            <InfoRow
              label={t('common.signedUp')}
              value={formatRelativeTime(user.createdAt)}
              subValue={user.createdAt ? formatAdminDate(user.createdAt, { time: false }) : null}
            />
            <InfoRow
              label={t('common.lastLogin')}
              value={user.lastLogin ? formatRelativeTime(user.lastLogin) : t('common.never')}
              subValue={user.lastLogin ? formatAdminDate(user.lastLogin) : null}
            />
            <InfoRow
              label="Last used"
              value={user.lastUsed ? formatRelativeTime(user.lastUsed) : "Never"}
              subValue={user.lastUsed ? formatAdminDate(user.lastUsed) : null}
            />
            <InfoRow
              label="Last opened"
              value={user.lastOpened ? formatRelativeTime(user.lastOpened) : "—"}
              subValue={user.lastOpened ? formatAdminDate(user.lastOpened) : null}
            />
            <InfoRow
              label={t('admin.userDetail.activeStatus')}
              value={
                user.lastUsed &&
                  new Date(user.lastUsed).getTime() >
                  Date.now() - 30 * 24 * 60 * 60 * 1000
                  ? t('admin.userDetail.activeLast30d')
                  : t('admin.userDetail.notActive')
              }
            />
          </div>
        </div>

        {/* User Activity & Engagement Health Score Card */}
        {activityScore && (
          <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 md:col-span-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-(--mce-admin-border)">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center text-(--mce-admin-accent-bright) shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-semibold text-(--mce-admin-text)">User Activity & Engagement Score</h2>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${activityScore.badgeBg}`}>
                      {activityScore.grade}
                    </span>
                  </div>
                  <p className="text-xs text-(--mce-admin-text-secondary) mt-0.5">
                    Multi-factor engagement score calculated from login recency, connected hardware, live presentation, content usage, and subscription health.
                  </p>
                </div>
              </div>
              <div className="flex items-baseline gap-1 self-start sm:self-auto shrink-0 bg-(--mce-admin-bg)/60 border border-(--mce-admin-border) rounded-xl px-4 py-2">
                <span className={`text-2xl font-bold font-mono ${activityScore.color}`}>{activityScore.score}%</span>
                <span className="text-xs text-(--mce-admin-text-muted)">/ 100%</span>
              </div>
            </div>

            {/* Score progress bar */}
            <div className="mt-4">
              <div className="h-2.5 w-full bg-(--mce-admin-surface-raised) rounded-full overflow-hidden p-0.5">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${activityScore.barColor}`}
                  style={{ width: `${Math.max(4, activityScore.score)}%` }}
                />
              </div>
            </div>

            {/* Metrics Breakdown Grid */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {activityScore.breakdown.map((item) => (
                <div
                  key={item.category}
                  className="rounded-xl border border-(--mce-admin-border) bg-(--mce-admin-bg)/40 p-3 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-(--mce-admin-text-secondary) truncate">{item.category}</span>
                    <span className="text-xs font-semibold font-mono text-(--mce-admin-text)">
                      {item.score}/{item.maxScore}
                    </span>
                  </div>
                  <p className="text-xs text-(--mce-admin-text-muted)">{item.detail}</p>
                  <div className="mt-2 h-1.5 w-full bg-(--mce-admin-surface-raised) rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.score === item.maxScore ? "bg-(--mce-admin-success)" : item.score > 0 ? "bg-(--mce-admin-accent)" : "bg-(--mce-admin-surface-hover)"}`}
                      style={{ width: `${(item.score / item.maxScore) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Possible linked trial accounts */}
        <section className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6 md:col-span-2" aria-labelledby="linked-trial-accounts-title">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-(--mce-admin-warning)/15 flex items-center justify-center shrink-0">
              <Fingerprint className="w-4 h-4 text-(--mce-admin-warning)" />
            </div>
            <div className="min-w-0">
              <h2 id="linked-trial-accounts-title" className="text-sm font-semibold text-(--mce-admin-text)">Possible linked trial accounts</h2>
              <p className="mt-1 text-xs text-(--mce-admin-text-muted)">Accounts that match this user's saved email or desktop signals. A shared computer may belong to different people.</p>
            </div>
          </div>

          {user.trialEligibility?.status === "used_on_device" && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-(--mce-admin-warning)/50 bg-(--mce-admin-warning)/15 px-3 py-2.5 text-xs text-(--mce-admin-warning)">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>This account could not start a trial because an existing claim matched one of its recorded signup or device signals.</span>
            </div>
          )}

          {user.possibleTrialAccounts === null ? (
            <p className="mt-4 rounded-xl border border-(--mce-admin-border) bg-(--mce-admin-bg)/40 px-4 py-5 text-center text-sm text-(--mce-admin-text-muted)">
              Linked account records could not be checked right now.
            </p>
          ) : user.possibleTrialAccounts?.length ? (
            <div className="mt-4 divide-y divide-(--mce-admin-border) border-y border-(--mce-admin-border)">
              {user.possibleTrialAccounts.map((account) => (
                <div key={account.id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link href={`/admin/users/${account.id}`} className="text-sm font-semibold text-(--mce-admin-accent-bright) hover:text-(--mce-admin-accent-bright)">
                        {account.name || "Unnamed account"}
                      </Link>
                      <span className="text-xs text-(--mce-admin-text-muted)">{account.email || "No email on file"}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {account.matchSignals.map((signal) => (
                        <span key={`${account.id}-${signal}`} className="inline-flex rounded-full border border-(--mce-admin-border) bg-(--mce-admin-surface-raised)/70 px-2 py-0.5 text-xs text-(--mce-admin-text-secondary)">
                          {signal}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-5 gap-y-2 text-xs sm:grid-cols-3 lg:w-[520px] lg:shrink-0 lg:grid-cols-5">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-(--mce-admin-text-muted)">Plan</p>
                      <p className="mt-0.5 font-medium capitalize text-(--mce-admin-text)">{account.plan}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-(--mce-admin-text-muted)">Trial</p>
                      <p className="mt-0.5 font-medium capitalize text-(--mce-admin-text)">{account.trialStatus}</p>
                      {account.trialStartedAt && (
                        <p className="mt-0.5 text-xs text-(--mce-admin-text-muted)">Started {formatAdminDate(account.trialStartedAt, { time: false })}</p>
                      )}
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-(--mce-admin-text-muted)">Trial began</p>
                      <p className="mt-0.5 font-medium text-(--mce-admin-text)">{account.trialStartedAt ? formatAdminDate(account.trialStartedAt, { time: false }) : "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-(--mce-admin-text-muted)">Signed up</p>
                      <p className="mt-0.5 font-medium text-(--mce-admin-text)">{account.createdAt ? formatAdminDate(account.createdAt, { time: false }) : "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wide text-(--mce-admin-text-muted)">Last login</p>
                      <p className="mt-0.5 font-medium text-(--mce-admin-text)">{account.lastLogin ? formatAdminDate(account.lastLogin, { time: false }) : "—"}</p>
                    </div>
                  </div>
                  <Link href={`/admin/users/${account.id}`} className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--mce-admin-border) px-3 text-xs font-medium text-(--mce-admin-text-secondary) hover:bg-(--mce-admin-surface-hover)">
                    Open account <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-(--mce-admin-border) px-4 py-5 text-center text-sm text-(--mce-admin-text-muted)">
              No linked trial accounts found from the available account and device records.
            </p>
          )}
        </section>

<TemporaryPlanCard {...base} />
<TrialCard {...base} defaultTrialDays={defaultTrialDays} />
<AmbassadorCard {...base} />
{user.role !== "admin" && <DangerZone {...base} />}
    </div>
  );
}
