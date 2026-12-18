"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Calendar, Church, Clock, Crown, Mail, Phone, RefreshCw, Activity, Laptop } from "lucide-react";
import {
  AdminBanner,
  AdminLoadError,
  AdminMenu,
  AdminPage,
  AdminSkeleton,
  AdminTableSkeleton,
  AdminTabs,
  formatAdminDate,
  useAdminToast,
  useQueryState,
  type AdminMenuItem,
} from "@/components/admin/AdminUi";
import { UserUsagePanel } from "@/components/admin/UsageAnalytics";
import { deriveUserState, getMultiPeriodActivity, planBadgeClasses, type UserActionProps } from "./derived";
import { formatRelativeTime, getCountryDisplayName, getSubscriptionExpiringInfo, type UserDetail } from "./types";
import { useAdminDefaults } from "./useAdminDefaults";
import { useTabCounts } from "./useTabCounts";
import ProfileTab from "./components/ProfileTab";
import CreditsDialog from "./components/dialogs/CreditsDialog";
import ChangePlanDialog from "./components/dialogs/ChangePlanDialog";
import TemporaryPlanDialog from "./components/dialogs/TemporaryPlanDialog";
import EndTemporaryPlanConfirm from "./components/dialogs/EndTemporaryPlanConfirm";
import AmbassadorDialog from "./components/dialogs/AmbassadorDialog";
import RevokeAmbassadorConfirm from "./components/dialogs/RevokeAmbassadorConfirm";
import GrantTrialDialog from "./components/dialogs/GrantTrialDialog";
import ExtendTrialDialog from "./components/dialogs/ExtendTrialDialog";
import CancelTrialConfirm from "./components/dialogs/CancelTrialConfirm";
import DiscountDialog from "./components/dialogs/DiscountDialog";

// Only the active tab is mounted, and the heavy ones are fetched as their tab is opened.
const panelLoading = () => <AdminTableSkeleton rows={5} columns={4} />;
const ActivityTab = dynamic(() => import("./components/ActivityTab"), { loading: panelLoading });
const PaymentsTab = dynamic(() => import("./components/PaymentsTab"), { loading: panelLoading });
const ReferralsTab = dynamic(() => import("./components/ReferralsTab"), { loading: panelLoading });
const ErrorLogsTab = dynamic(() => import("./components/ErrorLogsTab"), { loading: panelLoading });
const EmailsTab = dynamic(() => import("./components/EmailsTab"), { loading: panelLoading });
const LiveHelpTab = dynamic(() => import("./components/LiveHelpTab"), { loading: panelLoading });

type TabId = "profile" | "activity" | "usage" | "payments" | "referrals" | "logs" | "emails" | "livehelp";
const TAB_IDS: TabId[] = ["profile", "activity", "usage", "payments", "referrals", "logs", "emails", "livehelp"];
const TAB_LABELS: Record<TabId, string> = {
  profile: "User information",
  activity: "Activity",
  usage: "App usage",
  payments: "Payments",
  referrals: "Referrals",
  logs: "Error logs",
  emails: "Emails sent",
  livehelp: "Live help",
};

type DialogId =
  | "credits"
  | "plan"
  | "temp"
  | "endTemp"
  | "ambassador"
  | "revokeAmbassador"
  | "grantTrial"
  | "extendTrial"
  | "cancelTrial"
  | "discount";

function UserDetailSkeleton() {
  return (
    <div role="status" aria-label="Loading user" style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
        <AdminSkeleton width={56} height={56} style={{ borderRadius: 999 }} />
        <div style={{ display: "grid", gap: 8, flex: 1 }}>
          <AdminSkeleton width={220} height={22} />
          <AdminSkeleton width={300} height={14} />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[0, 1, 2, 3].map((i) => (
          <AdminSkeleton key={i} height={92} />
        ))}
      </div>
      <AdminSkeleton height={40} />
      <AdminTableSkeleton rows={6} columns={3} />
    </div>
  );
}

export default function AdminUserDetailPage() {
  const params = useParams();
  const userId = typeof params.id === "string" ? params.id : Array.isArray(params.id) ? params.id[0] : "";
  const t = useTranslations();
  const { toasts, notify } = useAdminToast();
  const defaults = useAdminDefaults();

  const [user, setUser] = useState<UserDetail | null>(null);
  const userRef = useRef<UserDetail | null>(null);
  userRef.current = user;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [dialog, setDialog] = useState<DialogId | null>(null);
  const [tabParam, setTab] = useQueryState("tab", "profile");
  const tab: TabId = (TAB_IDS as string[]).includes(tabParam) ? (tabParam as TabId) : "profile";
  const { counts, reportLogs, reportEmails, reportReferrals, reportLiveHelp } = useTabCounts(userId, refreshKey);

  const fetchUser = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch(`/api/admin/users/${userId}`, { credentials: "include" });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || t("admin.userDetail.userNotFound"));
      }
      setUser(await res.json());
      setError("");
    } catch (err: any) {
      const message = err?.message || t("admin.userDetail.failedToLoad");
      // A failed reload keeps the page the admin is on; only a first load replaces it.
      if (userRef.current) notify("error", `Could not reload the user. ${message}`);
      else setError(message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    void fetchUser();
  }, [fetchUser]);

  const onPatch = useCallback((patch: Partial<UserDetail>) => setUser((current) => (current ? { ...current, ...patch } : current)), []);

  const refresh = async () => {
    setRefreshing(true);
    await fetchUser();
    setRefreshKey((n) => n + 1);
    setRefreshing(false);
    notify("info", "User data refreshed.");
  };

  const multiPeriodActivity = useMemo(() => (user ? getMultiPeriodActivity(user) : null), [user]);
  const expiringInfo = useMemo(() => (user ? getSubscriptionExpiringInfo(user) : null), [user]);

  if (loading) {
    return (
      <AdminPage title="User">
        <UserDetailSkeleton />
        {toasts}
      </AdminPage>
    );
  }

  if (error || !user) {
    return (
      <AdminPage title="User">
        <AdminLoadError what="this user" message={error || t("admin.userDetail.userNotFound")} onRetry={() => { setLoading(true); void fetchUser(); }} />
        <p style={{ marginTop: 16 }}>
          <Link href="/admin/users" className="adm-btn adm-btn--sm">
            {t("admin.userDetail.backToUsers")}
          </Link>
        </p>
        {toasts}
      </AdminPage>
    );
  }

  const actionProps: UserActionProps = { user, onPatch, onChanged: () => void fetchUser(), notify };
  const close = () => setDialog(null);
  const { isTemporaryPlanActive, isTrialActive } = deriveUserState(user);
  const isAdmin = user.role === "admin";
  const usedToday = !!user.lastUsed && Date.now() - new Date(user.lastUsed).getTime() < 24 * 60 * 60 * 1000;
  const displayName = user.name || user.email || t("admin.userDetail.unnamedUser");

  const menuItems: AdminMenuItem[] = [
    { group: "Billing", label: user.adminTemporaryPlan?.active ? "End temporary plan" : "Set temporary plan", onSelect: () => setDialog(user.adminTemporaryPlan?.active ? "endTemp" : "temp") },
    ...(!isAdmin ? [{ label: "Send discount", onSelect: () => setDialog("discount") } as AdminMenuItem] : []),
    { group: "Access", separator: true, label: user.ambassador?.active ? "Revoke ambassador" : "Grant ambassador", onSelect: () => setDialog(user.ambassador?.active ? "revokeAmbassador" : "ambassador") },
    ...(!(user.plan === "free" && user.trial?.active) ? [{ group: "Trials and offers", separator: true, label: "Grant trial", onSelect: () => setDialog("grantTrial") } as AdminMenuItem] : []),
    ...(user.plan === "free" && user.trial?.active
      ? ([
          { group: "Trials and offers", separator: true, label: "Extend trial", onSelect: () => setDialog("extendTrial") },
          { label: "Cancel trial", tone: "danger", onSelect: () => setDialog("cancelTrial") },
        ] as AdminMenuItem[])
      : []),
  ];

  const tabs = TAB_IDS.map((id) => ({
    id,
    label: TAB_LABELS[id],
    badge:
      id === "activity" && multiPeriodActivity ? (
        <span className="text-xs font-mono">
          D {multiPeriodActivity.daily.score}% · W {multiPeriodActivity.weekly.score}% · M {multiPeriodActivity.monthly.score}%
        </span>
      ) : id === "referrals" && counts.referrals ? (
        <span className="adm-badge adm-badge--success">{counts.referrals}</span>
      ) : id === "logs" && counts.logs ? (
        <span className="adm-badge adm-badge--danger">{counts.logs}</span>
      ) : id === "emails" && counts.emails ? (
        <span className="adm-badge adm-badge--info">{counts.emails}</span>
      ) : id === "livehelp" && counts.liveHelp ? (
        <span className="adm-badge adm-badge--info">{counts.liveHelp}</span>
      ) : undefined,
  }));

  return (
    <AdminPage
      title={displayName}
      description={
        <>
          <Link href="/admin/users" className="underline">
            {t("admin.userDetail.backToUsers")}
          </Link>
          {" · "}
          {user.email}
        </>
      }
      actions={
        <>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => setDialog("plan")}>
            Change plan
          </button>
          <button type="button" className="adm-btn" onClick={() => setDialog("credits")}>
            Adjust credits
          </button>
          <Link className="adm-btn" href={`/admin/broadcast-email?to=${encodeURIComponent(user.email)}`}>
            <Mail className="h-4 w-4" aria-hidden="true" /> Email user
          </Link>
          <AdminMenu label="More actions" items={menuItems} />
          <button type="button" className="adm-icon-btn" onClick={() => void refresh()} disabled={refreshing} aria-label="Refresh user data">
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
        </>
      }
    >
      {defaults.error ? (
        <AdminBanner tone="warning">
          {defaults.error} Plan amounts and defaults in the forms may be blank.{" "}
          <button type="button" className="adm-btn adm-btn--sm" onClick={defaults.reload}>
            Try again
          </button>
        </AdminBanner>
      ) : null}

      {/* Who this is: avatar, state badges and contact line. */}
      <div className="flex items-start gap-4 mb-5">
        <div className="w-14 h-14 bg-(--mce-admin-accent)/15 rounded-full flex items-center justify-center text-(--mce-admin-accent-bright) text-xl font-bold shrink-0" aria-hidden="true">
          {user.name?.charAt(0)?.toUpperCase() || "?"}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && <span className="adm-badge adm-badge--info">{t("admin.userDetail.adminBadge")}</span>}
            {user.ambassador?.active && (
              <span className="adm-badge adm-badge--warning">
                <Crown className="w-3 h-3" aria-hidden="true" /> {t("admin.userDetail.ambassadorBadge")}
              </span>
            )}
            <span className={`adm-badge ${user.accountStatus === "suspended" ? "adm-badge--danger" : "adm-badge--success"}`}>{user.accountStatus === "suspended" ? "Suspended" : "Active"}</span>
            <span className={`adm-badge ${user.emailVerified ? "adm-badge--success" : "adm-badge--warning"}`}>{user.emailVerified ? "Email verified" : "Email unverified"}</span>
            {user.country && <span className="adm-badge">{getCountryDisplayName(user.country)}</span>}
            {user.appVersion && (
              <span className="adm-badge adm-badge--info">
                <Laptop className="w-3 h-3" aria-hidden="true" /> v{user.appVersion}
                {user.appPlatform ? ` (${user.appPlatform})` : ""}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex items-center gap-4 flex-wrap text-sm text-(--mce-admin-text-secondary)">
            <span className="flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {user.email}
            </span>
            {user.phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {user.phone}
              </span>
            )}
            {user.churchName && (
              <span className="flex items-center gap-1.5">
                <Church className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {user.churchName}
              </span>
            )}
          </div>
        </div>
      </div>

      {user.accountStatus === "suspended" && (
        <AdminBanner tone="danger">
          This account is suspended and cannot sign in.{" "}
          <button type="button" className="adm-btn adm-btn--sm" onClick={() => setTab("profile")}>
            Go to Danger zone
          </button>
        </AdminBanner>
      )}

      {/* Quick facts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-3">
        <div className="adm-card p-4">
          <p className="adm-label flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Date signed up
          </p>
          <p className="text-base font-bold text-(--mce-admin-text)">{formatAdminDate(user.createdAt, { time: false })}</p>
          <p className="adm-hint">{user.createdAt ? `Joined ${formatRelativeTime(user.createdAt)}` : "No registration date"}</p>
        </div>

        <div className="adm-card p-4">
          <p className="adm-label flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" /> Last used
            </span>
            <span className={`adm-badge ${usedToday ? "adm-badge--success" : ""}`}>{usedToday ? "Today" : "Not today"}</span>
          </p>
          <p className="text-base font-bold text-(--mce-admin-text)">{user.lastUsed ? formatRelativeTime(user.lastUsed) : "Never used"}</p>
          <p className="adm-hint">
            {user.lastOpened || user.lastLogin ? `Opened ${formatRelativeTime((user.lastOpened || user.lastLogin)!)}` : "Never opened"}
          </p>
          <p className="adm-hint">Used means presented, searched, imported, uploaded or voice. Opened means app launch, sign-in, update check or device ping.</p>
        </div>

        <div className="adm-card p-4">
          <p className="adm-label flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" aria-hidden="true" /> Plan and expiry
            </span>
            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold uppercase ${planBadgeClasses(user.plan)}`}>{user.plan}</span>
          </p>
          {expiringInfo ? (
            <>
              <p className="text-sm font-bold text-(--mce-admin-text)">{expiringInfo.text.split(" (")[0]}</p>
              <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${expiringInfo.badgeClass}`}>{expiringInfo.text}</span>
            </>
          ) : (
            <>
              <p className="text-base font-bold text-(--mce-admin-text) capitalize">{user.plan === "free" ? "Free forever" : `${user.plan} active`}</p>
              <p className="adm-hint">{user.plan === "free" ? "No expiration date" : "Continuous subscription"}</p>
            </>
          )}
          {(isTemporaryPlanActive || isTrialActive) && <p className="adm-hint">{isTemporaryPlanActive ? "Temporary plan in effect." : "Trial in effect."}</p>}
        </div>

        <div className="adm-card p-4">
          <p className="adm-label flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" aria-hidden="true" /> Activity: daily, weekly, monthly
            </span>
            <span className="text-xs font-medium text-(--mce-admin-text-secondary)">{user.credits.toLocaleString()} credits</span>
          </p>
          {multiPeriodActivity ? (
            <div className="flex items-center gap-1.5 pt-0.5">
              {(
                [
                  ["Daily", multiPeriodActivity.daily],
                  ["Weekly", multiPeriodActivity.weekly],
                  ["Monthly", multiPeriodActivity.monthly],
                ] as const
              ).map(([label, period]) => (
                <div key={label} className="flex-1 border border-(--mce-admin-border) rounded-lg px-2 py-1 text-center">
                  <div className="text-xs uppercase tracking-wider text-(--mce-admin-text-muted) font-bold">{label}</div>
                  <div className={`text-sm font-mono font-bold ${period.color}`}>{period.score}%</div>
                  <div className="text-xs text-(--mce-admin-text-secondary)">{period.grade}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm font-semibold text-(--mce-admin-text-secondary)">No activity data</p>
          )}
        </div>
      </div>
      <details className="mb-5 text-sm text-(--mce-admin-text-secondary)">
        <summary className="cursor-pointer">How the activity scores work</summary>
        <p className="mt-2 max-w-3xl">
          Daily, weekly and monthly are engagement scores from 0 to 100% for real use in the last 24 hours, 7 days and 30 days: presenting, searching, importing, uploading and voice. Opening the app or
          signing in adds only a small amount. The grade next to each score is the band the score falls in, from Dormant to Champion. The Activity tab shows the full breakdown.
        </p>
      </details>

      <AdminTabs tabs={tabs} value={tab} onChange={(id) => setTab(id)} label="User profile sections" idPrefix="user-tab" />

      <div role="tabpanel" id={`user-tab-panel-${tab}`} aria-labelledby={`user-tab-${tab}`} className="mt-5" key={`${tab}-${refreshKey}`}>
        {tab === "profile" && <ProfileTab {...actionProps} planConfig={defaults.planConfig} defaultTrialDays={defaults.trialDays} />}
        {tab === "activity" && <ActivityTab user={user} onPatch={onPatch} onNavigate={setTab} />}
        {tab === "usage" && <UserUsagePanel userId={user.id} />}
        {tab === "payments" && <PaymentsTab user={user} onPatch={onPatch} />}
        {tab === "referrals" && <ReferralsTab user={user} onTotal={reportReferrals} />}
        {tab === "logs" && <ErrorLogsTab userId={user.id} onTotal={reportLogs} />}
        {tab === "emails" && <EmailsTab userId={user.id} userEmail={user.email} onTotal={reportEmails} />}
        {tab === "livehelp" && <LiveHelpTab userId={user.id} onTotal={reportLiveHelp} />}
      </div>

      {dialog === "credits" && <CreditsDialog {...actionProps} onClose={close} />}
      {dialog === "plan" && <ChangePlanDialog {...actionProps} planConfig={defaults.planConfig} onClose={close} />}
      {dialog === "temp" && <TemporaryPlanDialog {...actionProps} onClose={close} />}
      {dialog === "endTemp" && <EndTemporaryPlanConfirm {...actionProps} onClose={close} />}
      {dialog === "ambassador" && <AmbassadorDialog {...actionProps} defaultCredits={defaults.ambassadorCredits} onClose={close} />}
      {dialog === "revokeAmbassador" && <RevokeAmbassadorConfirm {...actionProps} onClose={close} />}
      {dialog === "grantTrial" && <GrantTrialDialog {...actionProps} defaultDays={defaults.trialDays} onClose={close} />}
      {dialog === "extendTrial" && <ExtendTrialDialog {...actionProps} onClose={close} />}
      {dialog === "cancelTrial" && <CancelTrialConfirm {...actionProps} onClose={close} />}
      {dialog === "discount" && <DiscountDialog user={user} onChanged={actionProps.onChanged} onClose={close} />}
      {toasts}
    </AdminPage>
  );
}
