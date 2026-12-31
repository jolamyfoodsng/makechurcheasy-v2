"use client";

import { useEffect, useState, useMemo, useCallback, useRef, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { Search, Shield, Crown, ArrowUpDown, Clock, MoreHorizontal, RefreshCw, Download, Phone, Loader2, ChevronDown, SlidersHorizontal, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import BulkDeletePanel from "./BulkDeletePanel";
import { getPlanConfig, type PlanConfig } from "@/lib/planConfigService";
import type { ActivityScoreBreakdown } from "@/lib/userActivityScore";
import { countRetention, formatDaysSinceUse, RETENTION_ORDER, RETENTION_STYLE, type RetentionInfo, type RetentionStatus } from "@/lib/userRetention";
import {
  formatPlanCredits,
  getAdminManagedPlanAmount,
  getAdminManagedPlanCredits,
} from "@/lib/adminManagedSubscriptionForm";
import {
  AdminConfirm,
  AdminLoadError,
  AdminMenu,
  AdminModal,
  AdminPage,
  AdminPagination,
  AdminTableSkeleton,
  describeAdminError,
  formatAdminDate,
  useAdminToast,
  useQueryState,
  type AdminMenuItem,
} from "@/components/admin/AdminUi";

type OsKey = "windows" | "macos" | "linux" | "unknown";
const OS_LABELS: Record<OsKey | "none", string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  unknown: "Unknown OS",
  none: "No desktop app",
};

function normalizeOs(value?: string | null): OsKey {
  const v = String(value || "").toLowerCase();
  if (v.startsWith("win")) return "windows";
  if (v.startsWith("mac") || v === "darwin" || v === "osx") return "macos";
  if (v.startsWith("linux")) return "linux";
  return "unknown";
}

/** Every OS the user has the desktop app on (empty = no desktop app seen). */
function userOsList(u: { appPlatform?: string; appPlatforms?: string[]; appVersion?: string; appVersions?: string[]; deviceCount?: number }): OsKey[] {
  const raw = (u.appPlatforms && u.appPlatforms.length > 0) ? u.appPlatforms : (u.appPlatform ? [u.appPlatform] : []);
  const list = Array.from(new Set(raw.map(normalizeOs)));
  if (list.length === 0 && ((u.deviceCount ?? 0) > 0 || u.appVersion || (u.appVersions?.length ?? 0) > 0)) return ["unknown"];
  return list;
}

function userVersionList(u: { appVersion?: string; appVersions?: string[] }): string[] {
  const raw = (u.appVersions && u.appVersions.length > 0) ? u.appVersions : (u.appVersion ? [u.appVersion] : []);
  return Array.from(new Set(raw.map((v) => String(v).trim().replace(/^v/i, "")).filter(Boolean)));
}

/** First app version that contains the MacBook fix; older versions get the update campaign. */
const UPDATE_CAMPAIGN_FIX_VERSION = "4.2.1";

function compareVersionsDesc(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  const pb = b.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pb[i] ?? 0) - (pa[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  churchName: string;
  churchRole?: string;
  country?: string;
  deviceId?: string;
  deviceIds?: string[];
  deviceCount?: number;
  appVersion?: string;
  appPlatform?: string;
  appVersions?: string[];
  appPlatforms?: string[];
  role: string;
  accountStatus?: "active" | "suspended" | "deleted";
  segment?: "paying" | "granted" | "trial" | "free";
  credits: number;
  plan: string;
  billingCycle?: string | null;
  subscriptionStatus?: string | null;
  createdAt: string | null;
  lastLogin: string | null;
  /** Any sign of life: app launch, sign-in, update check, device ping. */
  lastOpened: string | null;
  /** Last real use: presenting, searching, importing, uploading or voice. */
  lastUsed: string | null;
  /** Real use in the last 30 days. */
  isActive: boolean;
  trial?: { active: boolean; expiresAt?: string } | null;
  ambassador?: {
    active: boolean;
    grantedAt?: string;
    expiresAt?: string;
    creditsGranted?: number;
    previousPlan?: string;
  } | null;
  adminTemporaryPlan?: {
    active: boolean;
    plan?: string;
    previousPlan?: string;
    returnPlan?: "free";
    grantedAt?: string;
    expiresAt?: string;
    durationDays?: number;
    reason?: string;
  } | null;
  adminManagedSubscription?: {
    active: boolean;
    plan?: string;
    billingCycle?: string;
    expiresAt?: string;
    amountCollected?: number;
    currency?: string;
    paymentReference?: string;
  } | null;
  subscriptionExpiresAt?: string | null;
  scheduledDowngradeAt?: string | null;
  reactivationOffer?: {
    status: string;
    offeredAt: string | null;
    grantedAt: string | null;
    expiresAt: string | null;
  } | null;
  activationMilestones?: {
    devicePaired?: boolean;
    obsConnected?: boolean;
    firstPresentation?: boolean;
    firstPresentationScreenshotUrl?: string;
  } | null;
  usage?: {
    bibleSearches?: number;
    songsCreated?: number;
    mediaUploaded?: number;
    transcriptCount?: number;
    aiHoursUsed?: number;
  } | null;
  /** Is the user still with us: worked out from the last real use of the product (not just opening it). */
  retention?: RetentionInfo | null;
  /** Where they came from at sign-up (ChatGPT, TikTok, a friend...). Null for older accounts. */
  signupSource?: SignupSourceInfo | null;
  /** Real use since the account was created. */
  overall?: OverallActivity | null;
  activityScore?: {
    score: number;
    grade: ActivityScoreBreakdown["grade"];
    color: string;
    badgeBg: string;
    barColor: string;
    daily?: { score: number; grade: string; color: string; badgeBg: string };
    weekly?: { score: number; grade: string; color: string; badgeBg: string };
    monthly?: { score: number; grade: string; color: string; badgeBg: string };
  };
}

interface OverallActivity {
  activeDays: number;
  actions: number;
  firstUseAt: string | null;
}

function formatOverall({ activeDays, actions }: OverallActivity): string {
  if (!activeDays) return "never used";
  return `${activeDays.toLocaleString()} day${activeDays === 1 ? "" : "s"} used · ${actions.toLocaleString()} action${actions === 1 ? "" : "s"}`;
}

type ExpiryTone = "danger" | "warning" | "success";

function getSubscriptionExpiringInfo(user: AdminUser): {
  isExpiringSoon: boolean;
  isExpired: boolean;
  daysLeft: number;
  text: string;
  tone: ExpiryTone;
} | null {
  const expiresAt =
    user.subscriptionExpiresAt ||
    (user.adminManagedSubscription?.active ? user.adminManagedSubscription.expiresAt : null) ||
    (user.adminTemporaryPlan?.active ? user.adminTemporaryPlan.expiresAt : null) ||
    (user.plan === "free" && user.trial?.active ? user.trial.expiresAt : null) ||
    user.scheduledDowngradeAt;

  // A free user whose trial has ended has no live expiry, so show when it ended instead of nothing.
  const endedTrialAt = user.plan === "free" && user.trial && !user.trial.active ? user.trial.expiresAt : null;
  if (!expiresAt && endedTrialAt) {
    const endedTime = new Date(endedTrialAt).getTime();
    if (!Number.isNaN(endedTime) && endedTime > 0 && endedTime < Date.now()) {
      const agoDays = Math.floor((Date.now() - endedTime) / (1000 * 60 * 60 * 24));
      return {
        isExpiringSoon: false,
        isExpired: true,
        daysLeft: -Math.max(agoDays, 1),
        text: `Trial ended ${agoDays < 1 ? "today" : agoDays === 1 ? "yesterday" : `${agoDays}d ago`} (${formatAdminDate(new Date(endedTime), { time: false })})`,
        tone: "danger",
      };
    }
  }

  if (!expiresAt) return null;

  const date = new Date(expiresAt);
  const time = date.getTime();
  if (Number.isNaN(time) || time <= 0) return null;

  const now = Date.now();
  const diffMs = time - now;
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  const formattedDate = formatAdminDate(date, { time: false });

  if (diffDays < 0) {
    const absDays = Math.abs(diffDays);
    return {
      isExpiringSoon: false,
      isExpired: true,
      daysLeft: diffDays,
      text: `Expired ${absDays === 1 ? "yesterday" : `${absDays}d ago`} (${formattedDate})`,
      tone: "danger",
    };
  }

  if (diffDays === 0) {
    return { isExpiringSoon: true, isExpired: false, daysLeft: 0, text: `Expires today (${formattedDate})`, tone: "warning" };
  }

  if (diffDays === 1) {
    return { isExpiringSoon: true, isExpired: false, daysLeft: 1, text: `1 day left to expire (${formattedDate})`, tone: "warning" };
  }

  if (diffDays <= 30) {
    return { isExpiringSoon: true, isExpired: false, daysLeft: diffDays, text: `${diffDays} days left to expire (${formattedDate})`, tone: "warning" };
  }

  const months = Math.floor(diffDays / 30);
  const remDays = diffDays % 30;
  const monthText = remDays > 0 ? `${months}m ${remDays}d left` : `${months} month${months > 1 ? "s" : ""} left`;

  return { isExpiringSoon: false, isExpired: false, daysLeft: diffDays, text: `${monthText} to expire (${formattedDate})`, tone: "success" };
}

/** The part of a user that comes from the activity history. */
type UserActivity = Pick<AdminUser, "lastOpened" | "lastUsed" | "isActive" | "activityScore" | "retention" | "overall">;

const pickActivity = (u: AdminUser): UserActivity => ({
  lastOpened: u.lastOpened,
  lastUsed: u.lastUsed,
  isActive: u.isActive,
  activityScore: u.activityScore,
  retention: u.retention,
  overall: u.overall,
});

type SortField = "name" | "email" | "country" | "plan" | "credits" | "createdAt" | "lastLogin" | "lastUsed" | "activityScore";
const SORT_FIELDS: SortField[] = ["name", "email", "country", "plan", "credits", "createdAt", "lastLogin", "lastUsed", "activityScore"];
type SignupSourceInfo = {
  channel: string;
  label: string;
  source?: string;
  medium?: string;
  campaign?: string;
  referrerHost?: string;
  landingPath?: string;
  firstSeenAt?: string;
  signupClient?: "web" | "desktop";
  referralCode?: string;
};

/** Filter key for a user's sign-up channel; older accounts have none recorded. */
function sourceKeyOf(u: { signupSource?: SignupSourceInfo | null }): string {
  return u.signupSource?.channel || "__none";
}

type ActivityFilter = "all" | "1d" | "3d" | "7d" | "14d" | "30d" | "inactive";
type SortDir = "asc" | "desc";
type ContactFilter = "all" | "has_phone" | "phone_only" | "email_only" | "both";
type BillingFilter = "all" | "monthly" | "yearly" | "lifetime";

const MUTED: CSSProperties = { color: "var(--mce-admin-text-muted)" };
const SECONDARY: CSSProperties = { color: "var(--mce-admin-text-secondary)" };
const STRONG: CSSProperties = { color: "var(--mce-admin-text)" };
const LINK_BTN: CSSProperties = { background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer" };

const formatLastActiveTone: Record<"recent" | "warm" | "cool" | "muted", CSSProperties> = {
  recent: { color: "var(--mce-admin-success)", fontWeight: 600 },
  warm: { color: "var(--mce-admin-warning)", fontWeight: 500 },
  cool: { color: "var(--mce-admin-accent-bright)", fontWeight: 500 },
  muted: { color: "var(--mce-admin-text-muted)" },
};

function formatLastActive(timestamp: string | null | undefined): {
  text: string;
  full: string;
  tone: "recent" | "warm" | "cool" | "muted";
} {
  if (!timestamp) return { text: "Never", full: "No recorded activity", tone: "muted" };
  const date = new Date(timestamp);
  const time = date.getTime();
  if (Number.isNaN(time) || time <= 0) return { text: "Never", full: "No recorded activity", tone: "muted" };

  const now = Date.now();
  const diffMs = Math.max(0, now - time);
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHr / 24);

  const full = formatAdminDate(date);

  if (diffSec < 60) return { text: "Just now", full, tone: "recent" };
  if (diffMin < 60) return { text: `${diffMin}m ago`, full, tone: "recent" };
  if (diffHr < 24) return { text: `${diffHr}h ago`, full, tone: "recent" };
  if (diffDays === 1) return { text: "Yesterday", full, tone: "warm" };
  if (diffDays <= 3) return { text: `${diffDays}d ago`, full, tone: "warm" };
  if (diffDays <= 7) return { text: `${diffDays}d ago`, full, tone: "cool" };
  if (diffDays <= 30) return { text: `${diffDays}d ago`, full, tone: "muted" };

  return { text: formatAdminDate(date, { time: false }), full, tone: "muted" };
}

const COMMON_COUNTRY_NAME_TO_CODE: Record<string, string> = {
  nigeria: "NG",
  ghana: "GH",
  kenya: "KE",
  uganda: "UG",
  "south africa": "ZA",
  ethiopia: "ET",
  rwanda: "RW",
  tanzania: "TZ",
  zambia: "ZM",
  zimbabwe: "ZW",
  namibia: "NA",
  botswana: "BW",
  malawi: "MW",
  cameroon: "CM",
  liberia: "LR",
  "sierra leone": "SL",
  kiribati: "KI",
  "united states": "US",
  usa: "US",
  "united kingdom": "GB",
  uk: "GB",
  canada: "CA",
  australia: "AU",
  india: "IN",
  philippines: "PH",
  brazil: "BR",
  germany: "DE",
  france: "FR",
  egypt: "EG",
  benin: "BJ",
  togo: "TG",
  "cote d'ivoire": "CI",
  "ivory coast": "CI",
  senegal: "SN",
  gambia: "GM",
};

interface NormalizedCountry {
  code: string;
  name: string;
}

function normalizeCountry(raw?: string | null): NormalizedCountry {
  if (!raw || !raw.trim()) {
    return { code: "UNKNOWN", name: "Unspecified" };
  }
  const clean = raw.trim();
  let code = "";
  if (clean.length === 2) {
    code = clean.toUpperCase();
  } else {
    const lookup = COMMON_COUNTRY_NAME_TO_CODE[clean.toLowerCase()];
    if (lookup) code = lookup;
  }

  if (code && code.length === 2) {
    try {
      const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
      return { code, name: regionNames.of(code) || clean };
    } catch {
      return { code, name: clean };
    }
  }

  return { code: clean.toUpperCase(), name: clean };
}

function getCountryDisplayName(countryCode?: string | null): string {
  const norm = normalizeCountry(countryCode);
  return norm.code === "UNKNOWN" ? "" : norm.name;
}

function formatCreatedDate(timestamp: string | null | undefined): { text: string; full: string } {
  if (!timestamp) return { text: "—", full: "Unknown" };
  const date = new Date(timestamp);
  const time = date.getTime();
  if (Number.isNaN(time) || time <= 0) return { text: "—", full: "Unknown" };

  const full = formatAdminDate(date, { time: false });

  const now = Date.now();
  const diffMs = Math.max(0, now - time);
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHr / 24);

  if (diffMin < 1) return { text: "Just now", full };
  if (diffMin < 60) return { text: `${diffMin}m ago`, full };
  if (diffHr < 24) return { text: `${diffHr}h ago`, full };
  if (diffDays === 1) return { text: "Yesterday", full };
  if (diffDays <= 6) return { text: `${diffDays} days ago`, full };
  if (diffDays <= 13) return { text: "Last week", full };
  if (diffDays <= 27) return { text: `${Math.floor(diffDays / 7)} weeks ago`, full };

  return { text: full, full };
}

function planBadgeClass(plan: string): string {
  if (plan === "basic" || plan === "ambassador") return "adm-badge adm-badge--info";
  if (plan === "growth" || plan === "unlimited") return "adm-badge adm-badge--warning";
  return "adm-badge";
}

function SortIcon({ field, sortField, sortDir }: { field: SortField; sortField: SortField; sortDir: SortDir }) {
  const active = sortField === field;
  return (
    <ArrowUpDown
      className="h-3 w-3"
      aria-hidden="true"
      style={{ color: active ? "var(--mce-admin-accent-bright)" : "var(--mce-admin-text-muted)", transform: active && sortDir === "desc" ? "rotate(180deg)" : undefined }}
    />
  );
}

/** A labelled form field for the dialogs. */
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: "block", marginTop: 12 }}>
      <span className="adm-label">{label}</span>
      {children}
      {hint ? <span className="adm-hint">{hint}</span> : null}
    </label>
  );
}

function ModalActions({
  onCancel,
  onConfirm,
  cancelLabel,
  confirmLabel,
  busy,
  disabled,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  cancelLabel: string;
  confirmLabel: string;
  busy: boolean;
  disabled?: boolean;
}) {
  return (
    <>
      <button type="button" className="adm-btn" onClick={onCancel} disabled={busy}>
        {cancelLabel}
      </button>
      <button type="button" className="adm-btn adm-btn--primary" onClick={onConfirm} disabled={busy || disabled}>
        {confirmLabel}
      </button>
    </>
  );
}

/** Reads an API error body into a message that says what to do next. */
async function readApiError(res: Response, fallback: string): Promise<Error> {
  const data = await res.json().catch(() => ({}));
  return new Error(describeAdminError(data?.error, res.status, fallback));
}

export default function AdminUsersPage() {
  const t = useTranslations();
  const router = useRouter();
  const { toasts, notify } = useAdminToast();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // People load first; scores, last used and retention follow. Until they do, nobody may look "inactive".
  const [activityState, setActivityState] = useState<"loading" | "ready" | "failed">("loading");

  // The page being looked at loads on its own first ("1:20" -> its user ids); everyone else follows in the background.
  const [fullLoaded, setFullLoaded] = useState(false);
  const [quickPages, setQuickPages] = useState<Record<string, string[] | "failed">>({});
  const [quickTotal, setQuickTotal] = useState<number | null>(null);
  const usersRef = useRef<AdminUser[]>([]);
  usersRef.current = users;

  // Filters, search, sort and page live in the URL so refresh and Back from a profile keep context.
  const [search, setSearch] = useQueryState("q", "");
  const [planFilter, setPlanFilter] = useQueryState("plan", "all");
  const [statusFilter, setStatusFilter] = useQueryState("status", "all");
  const [contactFilter, setContactFilter] = useQueryState("contact", "all");
  const [billingCycleFilter, setBillingCycleFilter] = useQueryState("billing", "all");
  const [osFilter, setOsFilter] = useQueryState("os", "all");
  const [versionFilter, setVersionFilter] = useQueryState("version", "all");
  const [countryParam, setCountryParam] = useQueryState("country", "");
  const [retentionFilter, setRetentionFilter] = useQueryState("retention", "all");
  const [sourceFilter, setSourceFilter] = useQueryState("source", "all");
  const [activityFilter, setActivityFilter] = useQueryState("used", "all");
  const [sortParam, setSortParam] = useQueryState("sort", "createdAt:desc");
  const [pageParam, setPageParam] = useQueryState("page", "1");

  const [moreOpen, setMoreOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [countrySearchQuery, setCountrySearchQuery] = useState("");
  const [perPage, setPerPage] = useState(20);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exportingCsv, setExportingCsv] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const selectedCountries = useMemo(() => (countryParam ? countryParam.split(",").filter(Boolean) : []), [countryParam]);
  const [sortFieldRaw, sortDirRaw] = sortParam.split(":");
  const sortField: SortField = (SORT_FIELDS as string[]).includes(sortFieldRaw) ? (sortFieldRaw as SortField) : "createdAt";
  const sortDir: SortDir = sortDirRaw === "asc" ? "asc" : "desc";

  /** Wraps a filter setter so changing a filter returns to page 1. */
  const withPageReset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPageParam("1");
  };

  // Modal states
  const [showGrantCredits, setShowGrantCredits] = useState<string | null>(null);
  const [creditsAmount, setCreditsAmount] = useState("");
  const [grantingCredits, setGrantingCredits] = useState(false);

  const [showChangePlan, setShowChangePlan] = useState<string | null>(null);
  const [newPlan, setNewPlan] = useState("free");
  const [changingPlan, setChangingPlan] = useState(false);
  const [subscriptionBillingCycle, setSubscriptionBillingCycle] = useState("monthly");
  const [subscriptionAmount, setSubscriptionAmount] = useState("");
  const [subscriptionCurrency, setSubscriptionCurrency] = useState("NGN");
  const [subscriptionReference, setSubscriptionReference] = useState("");
  const [subscriptionNote, setSubscriptionNote] = useState("");
  const [notifySubscriptionUser, setNotifySubscriptionUser] = useState(true);
  const [planConfig, setPlanConfig] = useState<PlanConfig | null>(null);

  const [showTemporaryPlan, setShowTemporaryPlan] = useState<string | null>(null);
  const [temporaryPlan, setTemporaryPlan] = useState("growth");
  const [temporaryDurationDays, setTemporaryDurationDays] = useState("30");
  const [temporaryReason, setTemporaryReason] = useState("");
  const [savingTemporaryPlan, setSavingTemporaryPlan] = useState(false);
  const [showEndTemporaryPlan, setShowEndTemporaryPlan] = useState<string | null>(null);
  const [endingTemporaryPlan, setEndingTemporaryPlan] = useState(false);

  const [showAmbassador, setShowAmbassador] = useState<string | null>(null);
  const [ambassadorDuration, setAmbassadorDuration] = useState("6");
  const [ambassadorCredits, setAmbassadorCredits] = useState("");
  const [defaultAmbassadorCredits, setDefaultAmbassadorCredits] = useState<number | null>(null);
  const [ambassadorNotes, setAmbassadorNotes] = useState("");
  const [grantingAmbassador, setGrantingAmbassador] = useState(false);
  const [showRevokeAmbassador, setShowRevokeAmbassador] = useState<string | null>(null);
  const [revokingAmbassador, setRevokingAmbassador] = useState(false);

  const [showCancelTrial, setShowCancelTrial] = useState<string | null>(null);
  const [cancellingTrial, setCancellingTrial] = useState(false);
  const [showGrantTrial, setShowGrantTrial] = useState<string | null>(null);
  const [trialDuration, setTrialDuration] = useState("14");
  const [grantingTrial, setGrantingTrial] = useState(false);
  const [showExtendTrial, setShowExtendTrial] = useState<string | null>(null);
  const [extendTrialDays, setExtendTrialDays] = useState("30");
  const [extendingTrial, setExtendingTrial] = useState(false);

  const flash = useCallback(
    (type: "success" | "error", text: string) => notify(type === "error" ? "error" : "success", text),
    [notify],
  );

  const fetchUsers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else {
      setLoading(true);
      setLoadError(null);
    }
    const request = async (part: "basic" | "activity") => {
      const res = await fetch(`/api/admin/users?part=${part}`, { credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(describeAdminError(body?.error, res.status, "The user list could not be loaded"));
      return body;
    };
    if (!isRefresh) setActivityState("loading");

    let list: AdminUser[];
    const before = new Map(usersRef.current.map((u) => [u.id, u]));
    try {
      // The whole user base, so filtering, sorting and paging stay in the browser.
      list = (await request("basic")).users || [];
      // On a refresh, keep the activity already on screen until the new one arrives.
      setUsers((prev) => {
        const known = new Map(prev.map((u) => [u.id, u]));
        return list.map((u) => {
          const old = known.get(u.id);
          // Changed here (a plan, credits) while this answer was on its way: keep the change.
          if (old && before.has(u.id) && before.get(u.id) !== old) return { ...u, ...old };
          return old?.retention ? { ...pickActivity(old), ...u } : u;
        });
      });
      setFullLoaded(true);
      setLoadError(null);
    } catch (err) {
      const message = describeAdminError(err, undefined, "The user list could not be loaded");
      if (isRefresh) notify("error", `Could not refresh the user list. ${message}`);
      else setLoadError(message);
      if (isRefresh) setRefreshing(false);
      else {
        setLoading(false);
        setActivityState("failed");
      }
      return;
    }
    setLoading(false);

    // The activity part reads the whole history. It starts after the people are on screen, so it never slows them down.
    const { activity, error } = await request("activity").then(
      (body) => ({ activity: body.activity as Record<string, UserActivity> | undefined, error: null }),
      (error: unknown) => ({ activity: undefined, error }),
    );
    if (activity) {
      // Merge only the activity fields, so a plan or credit change made meanwhile is kept.
      setUsers((prev) => prev.map((u) => (activity[u.id] ? { ...u, ...activity[u.id] } : u)));
      setActivityState("ready");
      if (isRefresh) notify("success", "User list refreshed.");
    } else if (list.length > 0 && list.every((u) => u.retention)) {
      // An older API sends everything in the first answer.
      setActivityState("ready");
      if (isRefresh) notify("success", "User list refreshed.");
    } else {
      if (isRefresh) notify("error", "The people are up to date, but their activity could not be refreshed.");
      setActivityState((state) => (isRefresh && state === "ready" ? "ready" : "failed"));
      console.error("Admin users activity failed:", error);
    }
    setRefreshing(false);
  }, [notify]);

  /** Loads one page of the newest accounts, with their activity. */
  const loadQuickPage = useCallback(async (pageNumber: number, size: number) => {
    const key = `${pageNumber}:${size}`;
    try {
      const res = await fetch(`/api/admin/users?part=page&page=${pageNumber}&limit=${size}`, { credentials: "include" });
      const body = await res.json();
      if (!res.ok || typeof body.total !== "number") throw new Error(body?.error || "No page in the answer");
      const rows = body.users as AdminUser[];
      setUsers((prev) => {
        const known = new Set(prev.map((u) => u.id));
        return [...prev, ...rows.filter((u) => !known.has(u.id))];
      });
      setQuickTotal(body.total);
      setQuickPages((prev) => ({ ...prev, [key]: rows.map((u) => u.id) }));
    } catch (err) {
      console.error("Admin users page failed:", err);
      setQuickPages((prev) => ({ ...prev, [key]: "failed" }));
    }
  }, []);

  // Plain newest-first list: the server can answer one page of it. Anything else needs everyone.
  const plainList = !search && [planFilter, statusFilter, contactFilter, billingCycleFilter, osFilter, versionFilter, retentionFilter, sourceFilter, activityFilter].every((f) => f === "all")
    && !countryParam && sortField === "createdAt" && sortDir === "desc";
  const usingQuick = plainList && !fullLoaded;
  const requestedPage = Math.max(1, parseInt(pageParam, 10) || 1);
  const quickKey = `${requestedPage}:${perPage}`;
  const quickPage = quickPages[quickKey];
  const quickAsked = useRef(new Set<string>());
  const fullAsked = useRef(false);

  useEffect(() => {
    const startFull = () => {
      if (fullAsked.current) return;
      fullAsked.current = true;
      void fetchUsers(false);
    };
    if (!usingQuick) { startFull(); return; }
    if (quickAsked.current.has(quickKey)) return;
    quickAsked.current.add(quickKey);
    // Everyone else starts once this page is in, or after 6 seconds if it is slow.
    const timer = setTimeout(startFull, 6000);
    void loadQuickPage(requestedPage, perPage).finally(() => { clearTimeout(timer); startFull(); });
  }, [usingQuick, quickKey, requestedPage, perPage, loadQuickPage, fetchUsers]);

  useEffect(() => {
    fetch("/api/admin/platform-settings", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((data) => {
        const credits = data?.ambassador?.creditsPerAmbassador;
        if (typeof credits === "number" && credits > 0) {
          setDefaultAmbassadorCredits(credits);
        }
        const configuredTrialDays = Number(data?.trial?.defaultDurationDays);
        if (Number.isInteger(configuredTrialDays) && configuredTrialDays > 0) {
          setTrialDuration(String(configuredTrialDays));
        }
      })
      .catch(() => { });

    fetch("/api/admin/plan-config", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((data) => setPlanConfig(data))
      .catch(() => {
        getPlanConfig()
          .then((data) => setPlanConfig(data))
          .catch(() => { });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!showChangePlan) return;
    setSubscriptionAmount(
      getAdminManagedPlanAmount(
        planConfig,
        newPlan,
        subscriptionBillingCycle,
        subscriptionCurrency,
      ),
    );
  }, [newPlan, planConfig, showChangePlan, subscriptionBillingCycle, subscriptionCurrency]);

  const countryOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>();

    for (const u of users) {
      const norm = normalizeCountry(u.country);
      const existing = map.get(norm.code);
      if (existing) existing.count++;
      else map.set(norm.code, { code: norm.code, name: norm.name, count: 1 });
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.code === "UNKNOWN") return 1;
      if (b.code === "UNKNOWN") return -1;
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });
  }, [users]);

  const displayedCountryOptions = useMemo(() => {
    if (!countrySearchQuery.trim()) return countryOptions;
    const q = countrySearchQuery.trim().toLowerCase();
    return countryOptions.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q));
  }, [countryOptions, countrySearchQuery]);

  function toggleCountry(code: string) {
    const next = selectedCountries.includes(code) ? selectedCountries.filter((c) => c !== code) : [...selectedCountries, code];
    withPageReset(setCountryParam)(next.join(","));
  }

  const activityCounts = useMemo(() => {
    const counts = { all: users.length, "1d": 0, "3d": 0, "7d": 0, "14d": 0, "30d": 0, inactive: 0 };
    const now = Date.now();
    for (const u of users) {
      if (!u.retention) continue; // activity still loading
      const ts = u.lastUsed;
      const time = ts ? new Date(ts).getTime() : NaN;
      if (Number.isFinite(time) && time > 0) {
        const diffDays = (now - time) / (24 * 60 * 60 * 1000);
        if (diffDays <= 1) counts["1d"]++;
        if (diffDays <= 3) counts["3d"]++;
        if (diffDays <= 7) counts["7d"]++;
        if (diffDays <= 14) counts["14d"]++;
        if (diffDays <= 30) counts["30d"]++;
        else counts.inactive++;
      } else {
        counts.inactive++;
      }
    }
    return counts;
  }, [users]);

  const expiringCount = useMemo(
    () => users.filter((u) => { const exp = getSubscriptionExpiringInfo(u); return Boolean(exp && !exp.isExpired && exp.daysLeft <= 30); }).length,
    [users],
  );

  const retentionCounts = useMemo(() => countRetention(users), [users]);

  // Sign-up channels with how many accounts each, most first. Older accounts are "Not recorded".
  const sourceCounts = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const u of users) {
      const key = sourceKeyOf(u);
      const label = key === "__none" ? "Not recorded" : key === "website" ? "Other websites" : u.signupSource!.label;
      const entry = map.get(key) || { key, label, count: 0 };
      entry.count += 1;
      map.set(key, entry);
    }
    return Array.from(map.values()).sort((a, b) => (a.key === "__none" ? 1 : b.key === "__none" ? -1 : b.count - a.count));
  }, [users]);

  // Counts for the OS and app-version dropdowns.
  const osCounts = useMemo(() => {
    const counts: Record<OsKey | "none", number> = { windows: 0, macos: 0, linux: 0, unknown: 0, none: 0 };
    for (const u of users) {
      const list = userOsList(u);
      if (list.length === 0) counts.none += 1;
      for (const os of list) counts[os] += 1;
    }
    return counts;
  }, [users]);

  const versionOptions = useMemo(() => {
    const counts = new Map<string, number>();
    let none = 0;
    for (const u of users) {
      const list = userVersionList(u);
      if (list.length === 0) none += 1;
      for (const v of list) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    const versions = Array.from(counts.entries())
      .sort((a, b) => compareVersionsDesc(a[0], b[0]))
      .map(([version, count]) => ({ version, count }));
    return { versions, none };
  }, [users]);

  const filtered = useMemo(() => {
    let result = users;

    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.phone || "").toLowerCase().includes(q) ||
          u.churchName.toLowerCase().includes(q) ||
          (u.churchRole || "").toLowerCase().includes(q) ||
          (u.country || "").toLowerCase().includes(q) ||
          (u.plan || "").toLowerCase().includes(q) ||
          (u.billingCycle || "").toLowerCase().includes(q) ||
          (u.deviceId || "").toLowerCase().includes(q) ||
          (u.deviceIds || []).some((deviceId) => deviceId.toLowerCase().includes(q))
      );
    }

    if (selectedCountries.length > 0) {
      result = result.filter((u) => selectedCountries.includes(normalizeCountry(u.country).code));
    }

    // Contact info filter (e.g. phone only, email only, has phone, both)
    if (contactFilter !== "all") {
      result = result.filter((u) => {
        const hasPhone = Boolean(u.phone && u.phone.trim().length >= 4);
        const hasRealEmail = Boolean(
          u.email &&
          u.email.includes("@") &&
          !u.email.endsWith("@placeholder.makechurcheazy.com") &&
          !u.email.endsWith("@phone.makechurcheazy.com") &&
          !u.email.endsWith("@placeholder.local")
        );

        if (contactFilter === "has_phone") return hasPhone;
        if (contactFilter === "phone_only") return hasPhone && !hasRealEmail;
        if (contactFilter === "email_only") return hasRealEmail && !hasPhone;
        if (contactFilter === "both") return hasPhone && hasRealEmail;
        return true;
      });
    }

    // Desktop OS filter (any of the user's devices)
    if (osFilter !== "all") {
      result = result.filter((u) => {
        const list = userOsList(u);
        return osFilter === "none" ? list.length === 0 : list.includes(osFilter as OsKey);
      });
    }

    // Desktop app version filter (any of the user's devices)
    if (versionFilter !== "all") {
      result = result.filter((u) => {
        const list = userVersionList(u);
        if (versionFilter === "__none") return list.length === 0;
        if (versionFilter === "__before_fix") {
          // Highest version on any of the user's computers is below the MacBook fix (4.2.1).
          if (list.length === 0) return false;
          const best = [...list].sort(compareVersionsDesc)[0];
          return compareVersionsDesc(best, UPDATE_CAMPAIGN_FIX_VERSION) > 0;
        }
        if (versionFilter === "__outdated") {
          const latest = versionOptions.versions[0]?.version;
          return Boolean(latest) && list.length > 0 && !list.includes(latest!);
        }
        return list.includes(versionFilter);
      });
    }

    // Where they came from at sign-up.
    if (sourceFilter !== "all") {
      result = result.filter((u) => sourceKeyOf(u) === sourceFilter);
    }

    // "Still with us" filter: by the last time they really used the product.
    if (retentionFilter !== "all") {
      result = result.filter((u) => (retentionFilter === "attention"
        ? Boolean(u.retention?.needsAttention)
        : u.retention?.status === retentionFilter));
    }

    // Billing cycle filter (e.g. monthly, yearly, lifetime)
    if (billingCycleFilter !== "all") {
      result = result.filter((u) => {
        const cycle = (
          u.billingCycle ||
          u.adminManagedSubscription?.billingCycle ||
          (u.plan !== "free" ? "monthly" : "")
        ).toLowerCase();

        if (billingCycleFilter === "monthly") return cycle === "monthly";
        if (billingCycleFilter === "yearly") return cycle === "yearly";
        if (billingCycleFilter === "lifetime") return cycle === "lifetime" || cycle === "one_time";
        return true;
      });
    }

    // Plan
    if (planFilter === "paid") result = result.filter((u) => u.segment === "paying");
    else if (planFilter === "granted") result = result.filter((u) => u.segment === "granted");
    else if (planFilter === "free") result = result.filter((u) => u.segment === "free");
    else if (planFilter === "trial") result = result.filter((u) => u.plan === "free" && u.trial?.active);
    else if (planFilter === "ambassador") result = result.filter((u) => u.ambassador?.active);
    else if (planFilter === "temporary") result = result.filter((u) => u.adminTemporaryPlan?.active);

    // Status
    if (statusFilter === "active") result = result.filter((u) => u.isActive);
    else if (statusFilter === "inactive") result = result.filter((u) => !u.isActive);
    else if (statusFilter === "suspended") result = result.filter((u) => u.accountStatus === "suspended");
    else if (statusFilter === "admin") result = result.filter((u) => u.role === "admin");
    else if (statusFilter === "expiring") {
      result = result.filter((u) => {
        const exp = getSubscriptionExpiringInfo(u);
        return Boolean(exp && !exp.isExpired && exp.daysLeft <= 30);
      });
    } else if (statusFilter === "expiring_7d") {
      result = result.filter((u) => {
        const exp = getSubscriptionExpiringInfo(u);
        return Boolean(exp && !exp.isExpired && exp.daysLeft <= 7);
      });
    }

    // Last used window filter
    if (activityFilter !== "all") {
      const now = Date.now();
      result = result.filter((u) => {
        const ts = u.lastUsed;
        const time = ts ? new Date(ts).getTime() : NaN;
        const hasTime = Number.isFinite(time) && time > 0;
        const diffDays = hasTime ? (now - time) / (24 * 60 * 60 * 1000) : Infinity;

        if (activityFilter === "1d") return diffDays <= 1;
        if (activityFilter === "3d") return diffDays <= 3;
        if (activityFilter === "7d") return diffDays <= 7;
        if (activityFilter === "14d") return diffDays <= 14;
        if (activityFilter === "30d") return diffDays <= 30;
        if (activityFilter === "inactive") return !hasTime || diffDays > 30;
        return true;
      });
    }

    result = [...result].sort((a, b) => {
      let av: string | number = "";
      let bv: string | number = "";
      if (sortField === "name") { av = a.name; bv = b.name; }
      else if (sortField === "email") { av = a.email; bv = b.email; }
      else if (sortField === "country") {
        av = normalizeCountry(a.country).name;
        bv = normalizeCountry(b.country).name;
      }
      else if (sortField === "plan") { av = a.plan; bv = b.plan; }
      else if (sortField === "credits") { av = a.credits; bv = b.credits; }
      else if (sortField === "createdAt") { av = a.createdAt || ""; bv = b.createdAt || ""; }
      else if (sortField === "lastLogin") { av = a.lastLogin || ""; bv = b.lastLogin || ""; }
      else if (sortField === "lastUsed") {
        av = a.lastUsed || "";
        bv = b.lastUsed || "";
      }
      else if (sortField === "activityScore") {
        av = typeof a.activityScore?.score === "number" ? a.activityScore.score : -1;
        bv = typeof b.activityScore?.score === "number" ? b.activityScore.score : -1;
      }
      if (typeof av === "string") return sortDir === "asc" ? av.localeCompare(bv as string) : (bv as string).localeCompare(av);
      return sortDir === "asc" ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });

    return result;
  }, [users, search, planFilter, statusFilter, selectedCountries, contactFilter, billingCycleFilter, osFilter, versionFilter, versionOptions, activityFilter, retentionFilter, sourceFilter, sortField, sortDir]);

  const moreFilterCount =
    (contactFilter !== "all" ? 1 : 0) +
    (billingCycleFilter !== "all" ? 1 : 0) +
    (osFilter !== "all" ? 1 : 0) +
    (versionFilter !== "all" ? 1 : 0) +
    (selectedCountries.length > 0 ? 1 : 0) +
    (retentionFilter !== "all" ? 1 : 0) +
    (sourceFilter !== "all" ? 1 : 0) +
    (activityFilter !== "all" ? 1 : 0);
  const anyFilterActive = moreFilterCount > 0 || Boolean(search) || planFilter !== "all" || statusFilter !== "all";

  function clearFilters() {
    setSearch("");
    setPlanFilter("all");
    setStatusFilter("all");
    setContactFilter("all");
    setBillingCycleFilter("all");
    setOsFilter("all");
    setVersionFilter("all");
    setCountryParam("");
    setRetentionFilter("all");
    setSourceFilter("all");
    setActivityFilter("all");
    setPageParam("1");
  }

  const selectedUsers = useMemo(() => users.filter((u) => selectedIds.has(u.id)), [users, selectedIds]);

  function exportCsv(list: AdminUser[], scope: "filtered" | "selected") {
    if (list.length === 0) {
      flash("error", scope === "selected" ? "Nothing is selected to export." : "No users to export with the current filters.");
      return;
    }
    setExportingCsv(true);
    try {
      const headers = [
        "User ID",
        "Name",
        "Email",
        "Phone Number",
        "Church Name",
        "Church Role",
        "Country",
        "Plan",
        "Billing Cycle",
        "Account Status",
        "Activity Status (30d)",
        "Daily Activity %",
        "Weekly Activity %",
        "Monthly Activity %",
        "Overall Activity Score",
        "Activity Grade",
        "Days Used (All Time)",
        "Actions (All Time)",
        "First Used At",
        "Subscription Expiry Date",
        "Expiry / Grace Status",
        "Bible Searches",
        "Songs Created",
        "Media Uploaded",
        "Transcripts Created",
        "Signup Date",
        "Signup Source",
        "Signup Campaign",
        "Signup Referrer",
        "Last Used At",
        "Last Opened At",
        "Last Login At",
        "Desktop OS",
        "App Version",
      ];

      const rows = list.map((u) => {
        const expInfo = getSubscriptionExpiringInfo(u);
        const expText = expInfo ? expInfo.text : (u.subscriptionExpiresAt ? new Date(u.subscriptionExpiresAt).toLocaleDateString() : "");
        const dScore = u.activityScore?.daily?.score ?? 0;
        const wScore = u.activityScore?.weekly?.score ?? 0;
        const mScore = u.activityScore?.monthly?.score ?? 0;
        const oScore = u.activityScore?.score ?? 0;
        const oGrade = u.activityScore?.grade ?? "E";

        return [
          u.id,
          u.name || "",
          u.email || "",
          u.phone || "",
          u.churchName || "",
          u.churchRole || "",
          u.country || "",
          u.plan || "free",
          u.billingCycle || (u.plan !== "free" ? "monthly" : "none"),
          u.accountStatus || "active",
          u.isActive ? "Active" : "Inactive",
          `${dScore}%`,
          `${wScore}%`,
          `${mScore}%`,
          oScore,
          oGrade,
          u.overall?.activeDays ?? "",
          u.overall?.actions ?? "",
          u.overall?.firstUseAt ?? "",
          u.subscriptionExpiresAt ? new Date(u.subscriptionExpiresAt).toISOString() : "",
          expText,
          u.usage?.bibleSearches || 0,
          u.usage?.songsCreated || 0,
          u.usage?.mediaUploaded || 0,
          u.usage?.transcriptCount || 0,
          u.createdAt || "",
          u.signupSource?.label || "Not recorded",
          u.signupSource?.campaign || "",
          u.signupSource?.referrerHost || "",
          u.lastUsed || "",
          u.lastOpened || "",
          u.lastLogin || "",
          userOsList(u).map((os) => OS_LABELS[os]).join(" / ") || OS_LABELS.none,
          userVersionList(u).join(" / "),
        ];
      });

      const csvContent = [
        headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(","),
        ...rows.map((row) =>
          row
            .map((val) => {
              const str = String(val ?? "").replace(/"/g, '""');
              return `"${str}"`;
            })
            .join(",")
        ),
      ].join("\r\n");

      const blob = new Blob(["﻿" + csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);
      const suffix = scope === "selected"
        ? "-selected"
        : (planFilter !== "all" ? `-${planFilter}` : "")
          + (statusFilter !== "all" ? `-${statusFilter}` : "")
          + (contactFilter !== "all" ? `-${contactFilter}` : "")
          + (billingCycleFilter !== "all" ? `-${billingCycleFilter}` : "")
          + (osFilter !== "all" ? `-${osFilter}` : "")
          + (versionFilter !== "all" ? `-v${versionFilter.replace(/^__/, "")}` : "");
      link.href = url;
      link.download = `makechurcheasy-users${suffix}-${dateStr}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      flash("success", `Exported ${list.length} ${list.length === 1 ? "user" : "users"} to CSV.`);
    } catch (err) {
      flash("error", `The CSV could not be created. ${describeAdminError(err, undefined, "Something went wrong while building the file")}`);
    } finally {
      setExportingCsv(false);
    }
  }

  const listTotal = usingQuick ? quickTotal ?? 0 : filtered.length;
  const totalPages = Math.max(1, Math.ceil(listTotal / perPage));
  const page = Math.min(requestedPage, totalPages);
  const needsActivity = retentionFilter !== "all" || activityFilter !== "all"
    || statusFilter === "active" || statusFilter === "inactive"
    || sortField === "lastUsed" || sortField === "activityScore";
  // The rows asked for are still on their way (showing part of the list would show the wrong people).
  const rowsLoading = usingQuick
    ? !Array.isArray(quickPage) && (quickPage !== "failed" || loading)
    : (!fullLoaded && loading) || (needsActivity && activityState === "loading");
  const paged = rowsLoading
    ? []
    : usingQuick
      ? (Array.isArray(quickPage) ? quickPage : []).flatMap((id) => users.find((u) => u.id === id) ?? [])
      : filtered.slice((page - 1) * perPage, page * perPage);
  const selectedSubscriptionCredits = getAdminManagedPlanCredits(planConfig, newPlan);
  const userById = (id: string | null) => (id ? users.find((u) => u.id === id) ?? null : null);
  const revokeAmbassadorUser = userById(showRevokeAmbassador);
  const endTemporaryPlanUser = userById(showEndTemporaryPlan);
  const cancelTrialUser = userById(showCancelTrial);

  const pageAllSelected = paged.length > 0 && paged.every((u) => selectedIds.has(u.id));
  const pageSomeSelected = paged.some((u) => selectedIds.has(u.id));
  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (headerCheckboxRef.current) headerCheckboxRef.current.indeterminate = pageSomeSelected && !pageAllSelected;
  }, [pageSomeSelected, pageAllSelected]);

  function toggleSelected(id: string, on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function togglePageSelection(on: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const u of paged) {
        if (on) next.add(u.id);
        else next.delete(u.id);
      }
      return next;
    });
  }

  function toggleSort(field: SortField) {
    if (sortField === field) setSortParam(`${field}:${sortDir === "asc" ? "desc" : "asc"}`);
    else setSortParam(`${field}:asc`);
    setPageParam("1");
  }

  function onRowClick(event: ReactMouseEvent<HTMLTableRowElement>, userId: string) {
    const target = event.target as HTMLElement;
    if (target.closest("a, button, input, label, select, textarea, [role=menu], [role=menuitem]")) return;
    if (window.getSelection()?.toString()) return;
    router.push(`/admin/users/${userId}`);
  }

  async function handleGrantCredits(userId: string) {
    const amount = parseFloat(creditsAmount);
    if (!amount || amount <= 0) return;
    setGrantingCredits(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/credits`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount }),
      });
      if (!res.ok) throw await readApiError(res, t('admin.users.errors.grantCreditsFailed'));
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, credits: data.credits } : u));
      flash("success", t('admin.users.flash.grantedCredits', { amount }));
      setShowGrantCredits(null);
      setCreditsAmount("");
    } catch (err) {
      flash("error", describeAdminError(err, undefined, t('admin.users.errors.grantCreditsFailed')));
    } finally {
      setGrantingCredits(false);
    }
  }

  async function handleChangePlan(userId: string) {
    setChangingPlan(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/plan`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: newPlan,
          billingCycle: subscriptionBillingCycle,
          amountPaid: subscriptionAmount || undefined,
          currency: subscriptionCurrency || "NGN",
          paymentReference: subscriptionReference || undefined,
          note: subscriptionNote || undefined,
          notifyUser: notifySubscriptionUser,
        }),
      });
      if (!res.ok) throw await readApiError(res, t('admin.users.errors.changePlanFailed'));
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? {
        ...u,
        plan: data.plan || newPlan,
        ...(data.credits !== undefined ? { credits: data.credits } : {}),
        adminManagedSubscription: data.adminManagedSubscription,
        subscriptionExpiresAt: data.subscriptionExpiresAt,
        scheduledDowngradeAt: data.scheduledDowngradeAt,
        ...(data.trial !== undefined ? { trial: data.trial } : {}),
        ...(data.plan !== "free" ? { adminTemporaryPlan: { ...(u.adminTemporaryPlan || {}), active: false } } : {}),
      } : u));
      flash("success", data.emailSent ? t('admin.users.flash.planChangedEmail', { plan: data.plan || newPlan }) : t('admin.users.flash.planChanged', { plan: data.plan || newPlan }));
      setShowChangePlan(null);
      setSubscriptionAmount("");
      setSubscriptionReference("");
      setSubscriptionNote("");
    } catch (err) {
      flash("error", describeAdminError(err, undefined, t('admin.users.errors.changePlanFailed')));
    } finally {
      setChangingPlan(false);
    }
  }

  async function handleSaveTemporaryPlan(userId: string) {
    const durationDays = parseInt(temporaryDurationDays, 10);
    if (!temporaryPlan || !durationDays || durationDays <= 0) return;
    setSavingTemporaryPlan(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/temporary-plan`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: temporaryPlan,
          durationDays,
          reason: temporaryReason || undefined,
        }),
      });
      if (!res.ok) throw await readApiError(res, t('admin.users.errors.temporaryPlanFailed'));
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? {
        ...u,
        plan: data.plan,
        ...(data.credits !== undefined ? { credits: data.credits } : {}),
        adminTemporaryPlan: data.adminTemporaryPlan,
      } : u));
      flash("success", data.emailSent ? t('admin.users.flash.temporaryPlanSavedEmail') : t('admin.users.flash.temporaryPlanSaved'));
      setShowTemporaryPlan(null);
      setTemporaryReason("");
    } catch (err) {
      flash("error", describeAdminError(err, undefined, t('admin.users.errors.temporaryPlanFailed')));
    } finally {
      setSavingTemporaryPlan(false);
    }
  }

  async function handleEndTemporaryPlan(userId: string) {
    setEndingTemporaryPlan(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/temporary-plan`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw await readApiError(res, t('admin.users.errors.temporaryPlanEndFailed'));
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? {
        ...u,
        plan: "free",
        ...(data.credits !== undefined ? { credits: data.credits } : {}),
        adminTemporaryPlan: data.adminTemporaryPlan,
      } : u));
      flash("success", t('admin.users.flash.temporaryPlanEnded'));
      setShowEndTemporaryPlan(null);
    } catch (err) {
      flash("error", describeAdminError(err, undefined, t('admin.users.errors.temporaryPlanEndFailed')));
    } finally {
      setEndingTemporaryPlan(false);
    }
  }

  async function handleGrantAmbassador(userId: string) {
    setGrantingAmbassador(true);
    try {
      const parsedCredits = ambassadorCredits ? parseInt(ambassadorCredits) : undefined;
      const res = await fetch(`/api/admin/users/${userId}/ambassador`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durationMonths: parseInt(ambassadorDuration),
          ...(parsedCredits && parsedCredits > 0 ? { credits: parsedCredits } : {}),
          notes: ambassadorNotes || undefined,
        }),
      });
      if (!res.ok) throw await readApiError(res, t('admin.users.errors.ambassadorGrantFailed'));
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? {
        ...u,
        plan: "growth",
        credits: data.ambassador?.creditsGranted ?? u.credits,
        ambassador: data.ambassador,
      } : u));
      flash("success", t('admin.users.flash.ambassadorGranted'));
      setShowAmbassador(null);
    } catch (err) {
      flash("error", describeAdminError(err, undefined, t('admin.users.errors.ambassadorGrantFailed')));
    } finally {
      setGrantingAmbassador(false);
    }
  }

  async function handleRevokeAmbassador(userId: string) {
    setRevokingAmbassador(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/ambassador`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw await readApiError(res, t('admin.users.errors.ambassadorRevokeFailed'));
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? {
        ...u,
        plan: data.revertedPlan,
        ...(data.credits !== undefined ? { credits: data.credits } : {}),
        ambassador: { ...(u.ambassador || {}), active: false },
      } : u));
      flash("success", t('admin.users.flash.ambassadorRevoked', { plan: data.revertedPlan }));
      setShowRevokeAmbassador(null);
    } catch (err) {
      flash("error", describeAdminError(err, undefined, t('admin.users.errors.ambassadorRevokeFailed')));
    } finally {
      setRevokingAmbassador(false);
    }
  }

  async function handleCancelTrial(userId: string) {
    setCancellingTrial(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/trial`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      if (!res.ok) throw await readApiError(res, t('admin.users.errors.cancelTrialFailed'));
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? {
        ...u,
        plan: "free",
        ...(data.credits !== undefined ? { credits: data.credits } : {}),
        trial: { ...(u.trial || {}), active: false },
      } : u));
      flash("success", t('admin.users.flash.trialCancelled'));
      setShowCancelTrial(null);
    } catch (err) {
      flash("error", describeAdminError(err, undefined, t('admin.users.errors.cancelTrialFailed')));
    } finally {
      setCancellingTrial(false);
    }
  }

  async function handleGrantTrial(userId: string) {
    setGrantingTrial(true);
    try {
      const days = parseInt(trialDuration, 10);
      if (!Number.isInteger(days) || days < 1 || days > 365) {
        throw new Error("Trial duration must be between 1 and 365 days");
      }
      const res = await fetch(`/api/admin/users/${userId}/trial`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", days }),
      });
      if (!res.ok) throw await readApiError(res, "The trial could not be granted");
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? {
        ...u,
        plan: "growth",
        trial: data.trial,
      } : u));
      flash("success", `Trial granted for ${days} days`);
      setShowGrantTrial(null);
    } catch (err) {
      flash("error", describeAdminError(err, undefined, "The trial could not be granted"));
    } finally {
      setGrantingTrial(false);
    }
  }

  async function handleExtendTrial(userId: string) {
    setExtendingTrial(true);
    try {
      const days = parseInt(extendTrialDays, 10);
      if (!days || days <= 0) throw new Error("Days must be a positive number");
      const res = await fetch(`/api/admin/users/${userId}/trial`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "extend", days }),
      });
      if (!res.ok) throw await readApiError(res, "The trial could not be extended");
      const data = await res.json();
      setUsers((prev) => prev.map((u) => u.id === userId ? {
        ...u,
        trial: data.trial,
      } : u));
      flash("success", `Trial extended by ${days} days`);
      setShowExtendTrial(null);
    } catch (err) {
      flash("error", describeAdminError(err, undefined, "The trial could not be extended"));
    } finally {
      setExtendingTrial(false);
    }
  }

  function menuItemsFor(user: AdminUser): AdminMenuItem[] {
    const trialOnFree = user.plan === "free" && user.trial?.active;
    const items: AdminMenuItem[] = [
      { label: "Grant credits", onSelect: () => { setShowGrantCredits(user.id); setCreditsAmount(""); } },
      {
        label: "Change plan",
        onSelect: () => {
          setShowChangePlan(user.id);
          setNewPlan(user.plan === "free" ? "growth" : user.plan);
          setSubscriptionBillingCycle(user.adminManagedSubscription?.billingCycle || "monthly");
          setSubscriptionAmount("");
          setSubscriptionCurrency(user.adminManagedSubscription?.currency || "NGN");
          setSubscriptionReference("");
          setSubscriptionNote("");
          setNotifySubscriptionUser(true);
        },
      },
    ];
    if (!trialOnFree) items.push({ label: "Grant trial", onSelect: () => { setShowGrantTrial(user.id); setTrialDuration("14"); } });
    items.push({
      label: user.adminTemporaryPlan?.active ? "End temporary plan" : "Set temporary plan",
      onSelect: () => {
        if (user.adminTemporaryPlan?.active) { setShowEndTemporaryPlan(user.id); return; }
        setShowTemporaryPlan(user.id);
        setTemporaryPlan(user.plan === "free" ? "growth" : "free");
        setTemporaryDurationDays("30");
        setTemporaryReason("");
      },
    });
    items.push({
      label: user.ambassador?.active ? "Revoke ambassador" : "Grant ambassador",
      onSelect: () => {
        if (user.ambassador?.active) setShowRevokeAmbassador(user.id);
        else { setShowAmbassador(user.id); setAmbassadorDuration("6"); setAmbassadorCredits(""); setAmbassadorNotes(""); }
      },
    });
    if (trialOnFree) {
      items.push({ label: "Extend trial", onSelect: () => { setShowExtendTrial(user.id); setExtendTrialDays("30"); } });
      items.push({ label: "Cancel trial", tone: "danger", onSelect: () => setShowCancelTrial(user.id) });
    }
    items.push({ label: "Access and account controls", href: `/admin/users/${user.id}`, separator: true });
    return items;
  }

  /** Account state badges. Shown as a column on wide screens and inside the user cell on narrow ones. */
  function renderStatus(user: AdminUser) {
    return (
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
        {user.retention ? (
          <span className={`adm-badge ${user.isActive ? "adm-badge--success" : ""}`}>
            <span className="adm-badge__dot" aria-hidden="true" />
            {user.isActive ? t('admin.users.active') : t('admin.users.inactive')}
          </span>
        ) : null}
        {user.plan === "free" && user.trial?.active && <span className="adm-badge adm-badge--warning">{t('admin.users.trial')}</span>}
        {user.accountStatus === "suspended" && <span className="adm-badge adm-badge--danger">Suspended</span>}
        {user.adminTemporaryPlan?.active && <span className="adm-badge adm-badge--info">{t('admin.users.temporaryPlan.badge')}</span>}
      </div>
    );
  }

  function renderLastUsed(user: AdminUser) {
    if (!user.retention) return <span style={{ fontSize: 12, ...MUTED }}>{activityPlaceholder}</span>;
    const usedInfo = formatLastActive(user.lastUsed);
    const openedInfo = formatLastActive(user.lastOpened || user.lastLogin);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 12 }}>
        <span style={formatLastActiveTone[usedInfo.tone]} title={user.lastUsed ? usedInfo.full : undefined}>
          {user.lastUsed ? `Used: ${usedInfo.text}` : "Never used"}
        </span>
        <span style={MUTED} title={openedInfo.full}>
          Opened {openedInfo.text === "Never" ? "never" : /ago$|^Just now$|^Yesterday$/.test(openedInfo.text) ? openedInfo.text.toLowerCase() : openedInfo.text}
        </span>
      </div>
    );
  }

  function renderCreated(user: AdminUser) {
    const createdInfo = formatCreatedDate(user.createdAt);
    return (
      <div style={{ display: "flex", flexDirection: "column", fontSize: 12 }}>
        <span style={{ ...STRONG, fontWeight: 500 }}>{createdInfo.text}</span>
        {createdInfo.text !== createdInfo.full && createdInfo.full !== "Unknown" && <span style={MUTED}>{createdInfo.full}</span>}
        {user.signupSource && (
          <span style={{ color: "var(--mce-admin-accent-bright)" }}>
            from {user.signupSource.label}
            {user.signupSource.campaign ? ` · ${user.signupSource.campaign}` : ""}
            {user.signupSource.referrerHost ? ` · via ${user.signupSource.referrerHost}` : ""}
          </span>
        )}
      </div>
    );
  }

  const activityPlaceholder = activityState === "failed" ? "Not available" : "Loading…";

  if (loading && users.length === 0) {
    return (
      <AdminPage title={t('admin.users.title')} description="Loading users…" wide>
        <div className="adm-card">
          <AdminTableSkeleton rows={8} columns={5} />
        </div>
        {toasts}
      </AdminPage>
    );
  }

  /** Opens the Broadcast Email composer with these people as the recipients (handed over through sessionStorage so big lists fit). */
  function emailPeople(list: { email?: string }[]) {
    const emails = [...new Set(list.map((u) => u.email?.trim().toLowerCase()).filter((e): e is string => Boolean(e)))];
    if (!emails.length) return;
    try { sessionStorage.setItem("mce-broadcast-recipients", emails.join(",")); } catch { /* composer falls back to empty */ }
    router.push("/admin/broadcast-email?to=list");
  }

  const headerActions = (
    <>
      <button
        type="button"
        onClick={() => (selectedIds.size > 0 ? exportCsv(selectedUsers, "selected") : exportCsv(filtered, "filtered"))}
        disabled={exportingCsv || activityState !== "ready" || users.length === 0 || (selectedIds.size === 0 && filtered.length === 0)}
        className="adm-btn"
      >
        {exportingCsv ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
        {selectedIds.size > 0 ? `Export selected (${selectedIds.size})` : `Export CSV (${listTotal})`}
      </button>
      {selectedIds.size > 0 ? (
        <button type="button" onClick={() => emailPeople(selectedUsers as { email?: string }[])} className="adm-btn adm-btn--primary">
          <Mail className="h-4 w-4" aria-hidden="true" /> Send email ({selectedIds.size})
        </button>
      ) : null}
      <button type="button" onClick={() => fetchUsers(true)} disabled={refreshing || loading || activityState === "loading"} className="adm-btn">
        <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
        {refreshing ? "Refreshing…" : "Refresh"}
      </button>
    </>
  );

  const retentionChip = (key: string, label: string, count: number, on: boolean, onToggle: () => void, badge?: string, dot?: string) => (
    <button
      key={key}
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      className={badge ? `inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold ${badge}` : "adm-btn adm-btn--sm"}
      style={{ fontSize: 12, cursor: "pointer", outline: on ? "2px solid var(--mce-admin-accent)" : undefined, outlineOffset: 1, opacity: on ? 1 : 0.9 }}
    >
      {dot ? <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" /> : null}
      {label}
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{count}</span>
      {on ? <span className="sr-only"> (filter on)</span> : null}
    </button>
  );

  return (
    <AdminPage title={t('admin.users.title')} description={t('admin.users.totalUsers', { count: fullLoaded ? users.length : quickTotal ?? users.length })} actions={headerActions} wide>
      {loadError && (users.length === 0 || (!fullLoaded && !usingQuick)) ? (
        <AdminLoadError what="the user list" message={loadError} onRetry={() => fetchUsers(false)} />
      ) : needsActivity && activityState === "failed" ? (
        <AdminLoadError what="the activity these filters need" message="Try again, or clear the filters to see everyone." onRetry={() => fetchUsers(false)} />
      ) : (
        <>
          {/* Primary bar: search, plan, status. Everything else is under "More filters". */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 12 }}>
            <div style={{ position: "relative", flex: "1 1 240px", minWidth: 200 }}>
              <Search className="h-4 w-4" aria-hidden="true" style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", ...MUTED }} />
              <input
                type="search"
                aria-label="Search users"
                placeholder={t('admin.users.searchPlaceholder')}
                value={search}
                onChange={(e) => withPageReset(setSearch)(e.target.value)}
                className="adm-input"
                style={{ paddingLeft: 32 }}
              />
            </div>
            <select aria-label="Plan" value={planFilter} onChange={(e) => withPageReset(setPlanFilter)(e.target.value)} className="adm-input" style={{ width: "auto" }}>
              <option value="all">All plans</option>
              <option value="free">{t('admin.users.filters.free')}</option>
              <option value="paid">{t('admin.users.filters.paid')}</option>
              <option value="granted">Granted</option>
              <option value="trial">{t('admin.users.filters.trial')}</option>
              <option value="ambassador">{t('admin.users.filters.ambassadors')}</option>
              <option value="temporary">{t('admin.users.filters.temporary')}</option>
            </select>
            <select aria-label="Status" value={statusFilter} onChange={(e) => withPageReset(setStatusFilter)(e.target.value)} className="adm-input" style={{ width: "auto" }}>
              <option value="all">All statuses</option>
              <option value="active">{t('admin.users.filters.active')}</option>
              <option value="inactive">{t('admin.users.filters.inactive')}</option>
              <option value="suspended">Suspended</option>
              <option value="admin">{t('admin.users.filters.admins')}</option>
              <option value="expiring">Subscriptions expiring (30 days or less)</option>
              <option value="expiring_7d">Subscriptions expiring (7 days or less)</option>
            </select>
            <button
              type="button"
              className="adm-btn"
              aria-expanded={moreOpen}
              aria-controls="admin-users-more-filters"
              disabled={!fullLoaded}
              title={fullLoaded ? undefined : "Ready once everyone has loaded"}
              onClick={() => setMoreOpen((v) => !v)}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              More filters
              {moreFilterCount > 0 ? <span className="adm-badge adm-badge--info" aria-label={`${moreFilterCount} more filters active`}>{moreFilterCount}</span> : null}
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" style={{ transform: moreOpen ? "rotate(180deg)" : undefined }} />
            </button>
            {anyFilterActive ? (
              <button type="button" className="adm-btn adm-btn--ghost" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null}
          </div>

          {moreOpen ? (
            <div id="admin-users-more-filters" className="adm-card" style={{ padding: 16, marginBottom: 12, display: "grid", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
                <label>
                  <span className="adm-label">Contact details</span>
                  <select value={contactFilter} onChange={(e) => withPageReset(setContactFilter)(e.target.value)} className="adm-input">
                    <option value="all">All contacts</option>
                    <option value="has_phone">Has phone number</option>
                    <option value="phone_only">Phone only (no email)</option>
                    <option value="email_only">Email only (no phone)</option>
                    <option value="both">Has both email and phone</option>
                  </select>
                </label>
                <label>
                  <span className="adm-label">Billing cycle</span>
                  <select value={billingCycleFilter} onChange={(e) => withPageReset(setBillingCycleFilter)(e.target.value)} className="adm-input">
                    <option value="all">All billing cycles</option>
                    <option value="monthly">Monthly billing</option>
                    <option value="yearly">Yearly billing</option>
                    <option value="lifetime">Lifetime or one-time</option>
                  </select>
                </label>
                <label>
                  <span className="adm-label">Desktop operating system</span>
                  <select value={osFilter} onChange={(e) => withPageReset(setOsFilter)(e.target.value)} className="adm-input">
                    <option value="all">All operating systems</option>
                    <option value="windows">Windows ({osCounts.windows})</option>
                    <option value="macos">macOS ({osCounts.macos})</option>
                    <option value="linux">Linux ({osCounts.linux})</option>
                    <option value="unknown">Unknown OS ({osCounts.unknown})</option>
                    <option value="none">No desktop app ({osCounts.none})</option>
                  </select>
                </label>
                <label>
                  <span className="adm-label">Desktop app version</span>
                  <select value={versionFilter} onChange={(e) => withPageReset(setVersionFilter)(e.target.value)} className="adm-input">
                    <option value="all">All app versions</option>
                    <option value="__before_fix">Below v{UPDATE_CAMPAIGN_FIX_VERSION} (MacBook fix)</option>
                    {versionOptions.versions.length > 0 && (
                      <option value="__outdated">Not on latest (v{versionOptions.versions[0].version})</option>
                    )}
                    {versionOptions.versions.map(({ version, count }) => (
                      <option key={version} value={version}>v{version} ({count})</option>
                    ))}
                    <option value="__none">No app version ({versionOptions.none})</option>
                  </select>
                </label>
                <label>
                  <span className="adm-label">Last used the product</span>
                  <select value={activityFilter} onChange={(e) => withPageReset(setActivityFilter)(e.target.value)} className="adm-input">
                    <option value="all">Any time ({activityCounts.all})</option>
                    <option value="1d">Past 24 hours ({activityCounts["1d"]})</option>
                    <option value="3d">Past 3 days ({activityCounts["3d"]})</option>
                    <option value="7d">Past 7 days ({activityCounts["7d"]})</option>
                    <option value="14d">Past 14 days ({activityCounts["14d"]})</option>
                    <option value="30d">Past 30 days ({activityCounts["30d"]})</option>
                    <option value="inactive">Not used in 30 days ({activityCounts.inactive})</option>
                  </select>
                  <span className="adm-hint">{expiringCount} subscriptions expire within 30 days (use the Status filter).</span>
                </label>
              </div>

              <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="adm-label">
                  Country {selectedCountries.length > 0 ? `(${selectedCountries.length} selected)` : ""}
                </legend>
                {countryOptions.length > 8 ? (
                  <input
                    type="search"
                    aria-label="Search countries"
                    placeholder="Search countries…"
                    value={countrySearchQuery}
                    onChange={(e) => setCountrySearchQuery(e.target.value)}
                    className="adm-input"
                    style={{ maxWidth: 280, marginBottom: 8 }}
                  />
                ) : null}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 140, overflowY: "auto" }}>
                  {displayedCountryOptions.map((c) => {
                    const on = selectedCountries.includes(c.code);
                    return (
                      <button
                        key={c.code}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleCountry(c.code)}
                        className={`adm-btn adm-btn--sm ${on ? "adm-btn--primary" : ""}`}
                      >
                        {c.name}
                        <span style={{ fontVariantNumeric: "tabular-nums", opacity: 0.8 }}>{c.count}</span>
                      </button>
                    );
                  })}
                  {displayedCountryOptions.length === 0 ? <span className="adm-hint">No countries match &ldquo;{countrySearchQuery}&rdquo;.</span> : null}
                </div>
              </fieldset>

              <div>
                <div className="adm-label">Still with us? (counted from the last real use, not from opening the app)</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {RETENTION_ORDER.map((status) => {
                    const style = RETENTION_STYLE[status];
                    return retentionChip(
                      status,
                      style.label,
                      retentionCounts[status],
                      retentionFilter === status,
                      () => withPageReset(setRetentionFilter)(retentionFilter === status ? "all" : status),
                      style.badge,
                      style.dot,
                    );
                  })}
                  {retentionChip(
                    "attention",
                    "Needs a nudge",
                    retentionCounts.slipping + retentionCounts["at-risk"],
                    retentionFilter === "attention",
                    () => withPageReset(setRetentionFilter)(retentionFilter === "attention" ? "all" : "attention"),
                  )}
                </div>
                <p className="adm-hint">Needs a nudge = slipping plus at risk: people who used it before and have gone quiet.</p>
                {retentionFilter !== "all" && filtered.length > 0 ? (
                  <button type="button" className="adm-btn" style={{ marginTop: 8 }} onClick={() => emailPeople(filtered as { email?: string }[])}>
                    <Mail className="h-4 w-4" aria-hidden="true" /> Email these {filtered.length} {filtered.length === 1 ? "person" : "people"}
                  </button>
                ) : null}
              </div>

              <div>
                <div className="adm-label">Came from (recorded at sign-up from ?src= and ?utm_source= links; older accounts are not recorded)</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {sourceCounts.map((item) => {
                    const on = sourceFilter === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => withPageReset(setSourceFilter)(on ? "all" : item.key)}
                        className={`adm-btn adm-btn--sm ${on ? "adm-btn--primary" : ""}`}
                      >
                        {item.label}
                        <span style={{ fontVariantNumeric: "tabular-nums", opacity: 0.8 }}>{item.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {activityState === "loading" ? (
            <p role="status" className="adm-hint" style={{ margin: "0 0 12px" }}>{fullLoaded ? "Loading activity scores. You can use the list now." : "Loading everyone else. You can use this page now; search and filters follow."}</p>
          ) : activityState === "failed" && fullLoaded ? (
            <AdminLoadError what="activity scores" message="The people below are up to date." onRetry={() => fetchUsers(false)} />
          ) : null}
          {loadError ? <AdminLoadError what="the latest user list" message={loadError} onRetry={() => fetchUsers(false)} /> : null}

          <div style={{ margin: "0 0 12px" }}>
            <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" aria-expanded={guideOpen} aria-controls="admin-users-activity-guide" onClick={() => setGuideOpen((v) => !v)}>
              How is activity scored?
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" style={{ transform: guideOpen ? "rotate(180deg)" : undefined }} />
            </button>
            {guideOpen ? (
              <div id="admin-users-activity-guide" className="adm-card" style={{ padding: 16, marginTop: 8, fontSize: 13, lineHeight: "20px", ...SECONDARY }}>
                <p style={{ margin: 0 }}>
                  <strong style={STRONG}>Daily, Weekly, Monthly</strong> are three scores from 0 to 100% for how much someone really used the product in the past 24 hours,
                  7 days and 30 days. Real use means presenting, searching, importing, uploading or voice, and the score counts both how recently and how often.
                  The word under the pills is the grade of the Monthly score: Champion 75% and up, High Active 50 to 74%, Moderate 25 to 49%, Getting Started 10 to 24%, Dormant under 10%.
                </p>
                <p style={{ margin: "8px 0 0" }}>
                  <strong style={STRONG}>Last used</strong> is the last time they presented, searched, imported, uploaded or used voice.{" "}
                  <strong style={STRONG}>Opened</strong> is the last time the app was running at all: a launch, a sign-in or an update check.
                </p>
                <p style={{ margin: "8px 0 4px" }}>
                  <strong style={STRONG}>Still with us?</strong> is counted from the last real use, not from opening the app:
                </p>
                <ul style={{ margin: 0, paddingLeft: 18, listStyle: "disc" }}>
                  {RETENTION_ORDER.map((status) => (
                    <li key={status}>
                      <strong style={STRONG}>{RETENTION_STYLE[status].label}</strong>: {RETENTION_STYLE[status].hint.toLowerCase()}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          {/* Table */}
          <div className="adm-card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="adm-tablewrap">
              <table className="adm-table">
                <caption className="sr-only">Users. Select a name to open the profile.</caption>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: 36 }}>
                      <input
                        ref={headerCheckboxRef}
                        type="checkbox"
                        aria-label="Select all users on this page"
                        checked={pageAllSelected}
                        onChange={(e) => togglePageSelection(e.target.checked)}
                      />
                    </th>
                    <th scope="col" aria-sort={sortField === "name" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
                      <button type="button" onClick={() => toggleSort("name")} style={{ ...LINK_BTN, display: "inline-flex", alignItems: "center", gap: 4 }}>
                        {t('admin.users.tableHeaders.user')} <SortIcon field="name" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th scope="col" className="hidden lg:table-cell">{t('admin.users.tableHeaders.status')}</th>
                    <th scope="col" aria-sort={sortField === "activityScore" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
                      <button type="button" onClick={() => toggleSort("activityScore")} style={{ ...LINK_BTN, display: "inline-flex", alignItems: "center", gap: 4 }}>
                        Activity <SortIcon field="activityScore" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th scope="col" className="hidden md:table-cell" aria-sort={sortField === "lastUsed" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
                      <button type="button" onClick={() => toggleSort("lastUsed")} style={{ ...LINK_BTN, display: "inline-flex", alignItems: "center", gap: 4 }}>
                        Last used <SortIcon field="lastUsed" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th scope="col" className="hidden xl:table-cell" aria-sort={sortField === "createdAt" ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
                      <button type="button" onClick={() => toggleSort("createdAt")} style={{ ...LINK_BTN, display: "inline-flex", alignItems: "center", gap: 4 }}>
                        {t('admin.users.tableHeaders.created')} <SortIcon field="createdAt" sortField={sortField} sortDir={sortDir} />
                      </button>
                    </th>
                    <th scope="col" style={{ textAlign: "right" }}>{t('admin.users.tableHeaders.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((user) => {
                    const expInfo = getSubscriptionExpiringInfo(user);
                    const displayName = user.name || t('common.unnamed');
                    const multi = user.activityScore?.daily && user.activityScore?.weekly && user.activityScore?.monthly
                      ? { daily: user.activityScore.daily, weekly: user.activityScore.weekly, monthly: user.activityScore.monthly }
                      : null;
                    return (
                      <tr
                        key={user.id}
                        onClick={(event) => onRowClick(event, user.id)}
                        style={{ cursor: "pointer" }}
                        aria-selected={selectedIds.has(user.id) || undefined}
                      >
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Select ${user.name || user.email}`}
                            checked={selectedIds.has(user.id)}
                            onChange={(e) => toggleSelected(user.id, e.target.checked)}
                          />
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                            <div
                              aria-hidden="true"
                              style={{ width: 32, height: 32, borderRadius: 999, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, background: "var(--mce-admin-accent-soft)", color: "var(--mce-admin-accent-bright)" }}
                            >
                              {user.name?.charAt(0)?.toUpperCase() || "?"}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                                <Link href={`/admin/users/${user.id}`} style={{ ...STRONG, fontWeight: 600, textDecoration: "none" }} className="hover:underline">
                                  {displayName}
                                </Link>
                                {user.reactivationOffer && (
                                  <span
                                    title={user.reactivationOffer.status === "granted"
                                      ? `Returned after an inactive period; free Growth month claimed${user.reactivationOffer.expiresAt ? ` through ${formatAdminDate(user.reactivationOffer.expiresAt, { time: false })}` : ""}.`
                                      : "Returning user selected for the free Growth month reactivation offer."}
                                    className={`adm-badge ${user.reactivationOffer.status === "granted" ? "adm-badge--success" : "adm-badge--info"}`}
                                  >
                                    {user.reactivationOffer.status === "granted" ? "Reactivated" : "Returning"}
                                  </span>
                                )}
                                {user.role === "admin" && (
                                  <span className="adm-badge adm-badge--info"><Shield className="h-3 w-3" aria-hidden="true" /> Admin</span>
                                )}
                                {user.ambassador?.active && (
                                  <span className="adm-badge adm-badge--warning"><Crown className="h-3 w-3" aria-hidden="true" /> Ambassador</span>
                                )}
                              </div>
                              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 8, fontSize: 12, ...MUTED }}>
                                <span style={{ wordBreak: "break-all" }}>{user.email}</span>
                                {user.phone && (
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontVariantNumeric: "tabular-nums", color: "var(--mce-admin-success)" }}>
                                    <Phone className="h-3 w-3" aria-hidden="true" />
                                    {user.phone}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 4, fontSize: 12, ...SECONDARY }}>
                                {user.country && (
                                  <button
                                    type="button"
                                    onClick={() => withPageReset(setCountryParam)(normalizeCountry(user.country).code)}
                                    style={{ ...LINK_BTN, textDecoration: "underline", textUnderlineOffset: 2 }}
                                    aria-label={`Show only users in ${getCountryDisplayName(user.country)}`}
                                  >
                                    {getCountryDisplayName(user.country)}
                                  </button>
                                )}
                                {user.churchName && <span style={{ ...MUTED, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={user.churchName}>{user.churchName}</span>}
                                <span className={planBadgeClass(user.plan)} style={{ textTransform: "capitalize" }}>{user.plan} plan</span>
                                {user.billingCycle && user.plan !== "free" && (
                                  <span className="adm-badge" style={{ textTransform: "capitalize" }}>{user.billingCycle}</span>
                                )}
                                {(userOsList(user).length > 0 || userVersionList(user).length > 0) && (
                                  <span className="adm-badge" title="Desktop app (latest device)">
                                    {[
                                      user.appPlatform ? OS_LABELS[normalizeOs(user.appPlatform)] : userOsList(user).map((os) => OS_LABELS[os]).join("/"),
                                      user.appVersion ? `v${String(user.appVersion).replace(/^v/i, "")}` : "",
                                    ].filter(Boolean).join(" · ")}
                                  </span>
                                )}
                              </div>
                              {expInfo ? (
                                <div style={{ marginTop: 4 }}>
                                  <span className={`adm-badge adm-badge--${expInfo.tone}`}>
                                    <Clock className="h-3 w-3" aria-hidden="true" />
                                    {expInfo.text}
                                  </span>
                                </div>
                              ) : null}
                              {/* The columns hidden on narrower screens, kept reachable here. */}
                              <div className="lg:hidden" style={{ marginTop: 6 }}>{renderStatus(user)}</div>
                              <div className="md:hidden" style={{ marginTop: 6 }}>{renderLastUsed(user)}</div>
                              <div className="xl:hidden" style={{ marginTop: 6 }}>
                                <span style={{ fontSize: 12, ...MUTED }}>Created: </span>
                                {renderCreated(user)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="hidden lg:table-cell">{renderStatus(user)}</td>
                        <td>
                          {!multi ? (
                            <span style={{ fontSize: 12, ...MUTED }}>{user.retention ? "No usage data" : activityPlaceholder}</span>
                          ) : (
                            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4 }}>
                                {([["Daily", multi.daily], ["Weekly", multi.weekly], ["Monthly", multi.monthly]] as const).map(([label, p]) => (
                                  <span key={label} className={`rounded border px-1.5 py-0.5 font-mono font-bold ${p.badgeBg}`} style={{ fontSize: 12 }}>
                                    {label} {p.score}%
                                  </span>
                                ))}
                              </div>
                              <span className={`font-medium ${multi.monthly.color}`} style={{ fontSize: 12 }}>
                                {multi.monthly.grade}
                              </span>
                              {user.retention && (
                                <span
                                  className={`inline-flex w-fit items-center gap-1 rounded border px-1.5 py-0.5 font-semibold ${RETENTION_STYLE[user.retention.status].badge}`}
                                  style={{ fontSize: 12 }}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${RETENTION_STYLE[user.retention.status].dot}`} aria-hidden="true" />
                                  {RETENTION_STYLE[user.retention.status].label}
                                  <span style={{ fontWeight: 400, opacity: 0.85 }}>· {formatDaysSinceUse(user.retention)}</span>
                                </span>
                              )}
                            </div>
                          )}
                          {user.overall && (
                            <div style={{ marginTop: 4, fontSize: 12, fontVariantNumeric: "tabular-nums", ...SECONDARY }}>
                              All time: {formatOverall(user.overall)}
                            </div>
                          )}
                        </td>
                        <td className="hidden md:table-cell">{renderLastUsed(user)}</td>
                        <td className="hidden xl:table-cell">{renderCreated(user)}</td>
                        <td style={{ textAlign: "right" }}>
                          <AdminMenu
                            label={`Actions for ${user.name || user.email}`}
                            trigger={<><MoreHorizontal className="h-4 w-4" aria-hidden="true" /> Actions</>}
                            items={menuItemsFor(user)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {paged.length === 0 && (
                    <tr>
                      <td colSpan={7} className="adm-empty" style={{ textAlign: "center" }}>
                        {rowsLoading ? (
                          <span role="status" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading users…
                          </span>
                        ) : usingQuick && quickPage === "failed" ? (
                          <>
                            This page could not be loaded.{" "}
                            <button type="button" className="adm-btn adm-btn--sm" onClick={() => fetchUsers(false)}>Try again</button>
                          </>
                        ) : users.length > 0 && anyFilterActive ? (
                          <>
                            No users match these filters.{" "}
                            <button type="button" className="adm-btn adm-btn--sm" onClick={clearFilters}>Clear filters</button>
                          </>
                        ) : (
                          t('admin.users.noUsersFound')
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <AdminPagination page={page} pageSize={perPage} total={listTotal} onPage={(p) => setPageParam(String(p))} noun="users" />
            <div className="adm-pager" style={{ justifyContent: "flex-end", borderTop: 0, paddingTop: 0 }}>
              <label htmlFor="admin-users-per-page" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                Rows per page
                <select
                  id="admin-users-per-page"
                  value={perPage}
                  onChange={(event) => { setPerPage(Number(event.target.value)); setPageParam("1"); }}
                  className="adm-input"
                  style={{ width: "auto", height: 28 }}
                >
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </label>
            </div>
          </div>

          {/* Sticky bulk bar */}
          {selectedIds.size > 0 ? (
            <div
              role="region"
              aria-label="Selected users"
              className="adm-card"
              style={{ position: "sticky", bottom: 12, zIndex: 20, marginTop: 12, padding: "10px 14px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, boxShadow: "0 12px 32px rgba(0,0,0,0.4)" }}
            >
              <strong aria-live="polite" style={STRONG}>{selectedIds.size} selected</strong>
              {fullLoaded && filtered.length > selectedIds.size ? (
                <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setSelectedIds(new Set(filtered.map((u) => u.id)))}>
                  Select all {filtered.length} matching
                </button>
              ) : null}
              <span style={{ flex: 1 }} />
              <button type="button" className="adm-btn adm-btn--sm" onClick={() => exportCsv(selectedUsers, "selected")} disabled={exportingCsv}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export selected as CSV
              </button>
              <button type="button" className="adm-btn adm-btn--sm adm-btn--primary" onClick={() => emailPeople(selectedUsers as { email?: string }[])}>
                <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Send broadcast email
              </button>
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setSelectedIds(new Set())}>
                Clear selection
              </button>
            </div>
          ) : null}

          {/* Clean up inactive accounts (collapsed by default) */}
          <div style={{ marginTop: 16 }}>
            {activityState !== "ready" ? null : cleanupOpen ? (
              <BulkDeletePanel users={users} onDone={() => fetchUsers(true)} defaultOpen onClose={() => setCleanupOpen(false)} />
            ) : (
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" aria-expanded={false} onClick={() => setCleanupOpen(true)}>
                Clean up inactive accounts
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </>
      )}

      {/* Grant Credits */}
      <AdminModal
        open={Boolean(showGrantCredits)}
        title={t('admin.users.grantCredits.title')}
        onClose={() => setShowGrantCredits(null)}
        dirty={Boolean(creditsAmount)}
        footer={
          <ModalActions
            onCancel={() => setShowGrantCredits(null)}
            onConfirm={() => showGrantCredits && handleGrantCredits(showGrantCredits)}
            cancelLabel={t('common.cancel')}
            confirmLabel={grantingCredits ? t('admin.users.grantCredits.granting') : t('admin.users.grantCredits.button')}
            busy={grantingCredits}
            disabled={!creditsAmount || parseFloat(creditsAmount) <= 0}
          />
        }
      >
        <Field label={t('admin.users.grantCredits.amountLabel')}>
          <input
            type="number"
            min="1"
            value={creditsAmount}
            onChange={(e) => setCreditsAmount(e.target.value)}
            placeholder={t('admin.users.grantCredits.amountPlaceholder')}
            className="adm-input"
            data-autofocus
          />
        </Field>
      </AdminModal>

      {/* Change Plan */}
      <AdminModal
        open={Boolean(showChangePlan)}
        title={t('admin.users.changePlan.title')}
        onClose={() => setShowChangePlan(null)}
        description={t('admin.users.changePlan.description')}
        footer={
          <ModalActions
            onCancel={() => setShowChangePlan(null)}
            onConfirm={() => showChangePlan && handleChangePlan(showChangePlan)}
            cancelLabel={t('common.cancel')}
            confirmLabel={changingPlan ? t('admin.users.changePlan.changing') : t('admin.users.changePlan.button')}
            busy={changingPlan}
          />
        }
      >
        <Field label={t('admin.users.changePlan.newPlan')}>
          <select value={newPlan} onChange={(e) => setNewPlan(e.target.value)} className="adm-input">
            <option value="free">Free</option>
            <option value="basic">Basic</option>
            <option value="growth">Growth</option>
          </select>
        </Field>
        {newPlan !== "free" && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Field label={t('admin.users.changePlan.billingCycle')}>
                <select value={subscriptionBillingCycle} onChange={(e) => setSubscriptionBillingCycle(e.target.value)} className="adm-input">
                  <option value="monthly">{t('admin.users.changePlan.monthly')}</option>
                  <option value="yearly">{t('admin.users.changePlan.yearly')}</option>
                  <optgroup label="Gift">
                    <option value="gift_3m">Gift: 3 months</option>
                    <option value="gift_6m">Gift: 6 months</option>
                    <option value="gift_12m">Gift: 12 months</option>
                  </optgroup>
                </select>
              </Field>
              <Field label={t('admin.users.changePlan.currency')}>
                <input value={subscriptionCurrency} onChange={(e) => setSubscriptionCurrency(e.target.value.toUpperCase())} className="adm-input" />
              </Field>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Field label={t('admin.users.changePlan.amount')}>
                <input
                  type="number"
                  min="0"
                  value={subscriptionAmount}
                  onChange={(e) => setSubscriptionAmount(e.target.value)}
                  placeholder={t('admin.users.changePlan.amountPlaceholder')}
                  className="adm-input"
                />
              </Field>
              <Field label={t('common.credits')}>
                <input value={formatPlanCredits(selectedSubscriptionCredits)} readOnly className="adm-input" />
              </Field>
            </div>
            <Field label={t('admin.users.changePlan.reference')}>
              <input value={subscriptionReference} onChange={(e) => setSubscriptionReference(e.target.value)} placeholder={t('admin.users.changePlan.referencePlaceholder')} className="adm-input" />
            </Field>
            <Field label={t('admin.users.changePlan.note')}>
              <input value={subscriptionNote} onChange={(e) => setSubscriptionNote(e.target.value)} placeholder={t('admin.users.changePlan.notePlaceholder')} className="adm-input" />
            </Field>
          </>
        )}
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
          <input type="checkbox" checked={notifySubscriptionUser} onChange={(e) => setNotifySubscriptionUser(e.target.checked)} />
          {t('admin.users.changePlan.notifyUser')}
        </label>
      </AdminModal>

      {/* Temporary Plan */}
      <AdminModal
        open={Boolean(showTemporaryPlan)}
        title={t('admin.users.temporaryPlan.title')}
        onClose={() => setShowTemporaryPlan(null)}
        dirty={Boolean(temporaryReason)}
        description={t('admin.users.temporaryPlan.description')}
        footer={
          <ModalActions
            onCancel={() => setShowTemporaryPlan(null)}
            onConfirm={() => showTemporaryPlan && handleSaveTemporaryPlan(showTemporaryPlan)}
            cancelLabel={t('common.cancel')}
            confirmLabel={savingTemporaryPlan ? t('admin.users.temporaryPlan.saving') : t('admin.users.temporaryPlan.button')}
            busy={savingTemporaryPlan}
            disabled={!temporaryDurationDays || parseInt(temporaryDurationDays) <= 0}
          />
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label={t('admin.users.temporaryPlan.plan')}>
            <select value={temporaryPlan} onChange={(e) => setTemporaryPlan(e.target.value)} className="adm-input">
              <option value="free">Free</option>
              <option value="basic">Basic</option>
              <option value="growth">Growth</option>
            </select>
          </Field>
          <Field label={t('admin.users.temporaryPlan.duration')}>
            <input type="number" min="1" max="3650" value={temporaryDurationDays} onChange={(e) => setTemporaryDurationDays(e.target.value)} className="adm-input" />
          </Field>
        </div>
        <Field label={t('admin.users.temporaryPlan.reason')}>
          <textarea value={temporaryReason} onChange={(e) => setTemporaryReason(e.target.value)} placeholder={t('admin.users.temporaryPlan.reasonPlaceholder')} rows={2} className="adm-input" />
        </Field>
        <p className="adm-hint">{t('admin.users.temporaryPlan.returnNotice')}</p>
      </AdminModal>

      {/* End Temporary Plan */}
      <AdminConfirm
        open={Boolean(showEndTemporaryPlan)}
        title={t('admin.users.temporaryPlan.endTitle')}
        consequences={[t('admin.users.temporaryPlan.endDescription'), t('admin.users.temporaryPlan.endWarning')]}
        target={endTemporaryPlanUser ? `${endTemporaryPlanUser.name || t('common.unnamed')} (${endTemporaryPlanUser.email})` : undefined}
        tone="danger"
        confirmLabel={t('admin.users.temporaryPlan.endButton')}
        cancelLabel={t('common.cancel')}
        busy={endingTemporaryPlan}
        onConfirm={() => showEndTemporaryPlan && handleEndTemporaryPlan(showEndTemporaryPlan)}
        onCancel={() => setShowEndTemporaryPlan(null)}
      />

      {/* Grant Ambassador */}
      <AdminModal
        open={Boolean(showAmbassador)}
        title={t('admin.users.ambassador.title')}
        onClose={() => setShowAmbassador(null)}
        dirty={Boolean(ambassadorNotes || ambassadorCredits)}
        description={t('admin.users.ambassador.description')}
        footer={
          <ModalActions
            onCancel={() => setShowAmbassador(null)}
            onConfirm={() => showAmbassador && handleGrantAmbassador(showAmbassador)}
            cancelLabel={t('common.cancel')}
            confirmLabel={grantingAmbassador ? t('admin.users.ambassador.granting') : t('admin.users.ambassador.button')}
            busy={grantingAmbassador}
            disabled={ambassadorCredits !== "" && parseInt(ambassadorCredits) <= 0}
          />
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label={t('admin.users.ambassador.duration')}>
            <select value={ambassadorDuration} onChange={(e) => setAmbassadorDuration(e.target.value)} className="adm-input">
              <option value="1">{t('admin.users.ambassador.oneMonth')}</option>
              <option value="3">{t('admin.users.ambassador.threeMonths')}</option>
              <option value="6">{t('admin.users.ambassador.sixMonths')}</option>
              <option value="12">{t('admin.users.ambassador.twelveMonths')}</option>
            </select>
          </Field>
          <Field label={t('admin.users.ambassador.credits')}>
            <input
              type="number"
              min="1"
              value={ambassadorCredits}
              onChange={(e) => setAmbassadorCredits(e.target.value)}
              placeholder={defaultAmbassadorCredits ? String(defaultAmbassadorCredits) : ""}
              className="adm-input"
            />
          </Field>
        </div>
        <Field label={t('admin.users.ambassador.notes')}>
          <textarea value={ambassadorNotes} onChange={(e) => setAmbassadorNotes(e.target.value)} placeholder={t('admin.users.ambassador.notesPlaceholder')} rows={2} className="adm-input" />
        </Field>
      </AdminModal>

      {/* Revoke Ambassador */}
      <AdminConfirm
        open={Boolean(showRevokeAmbassador && revokeAmbassadorUser)}
        title={t('admin.users.actions.revokeAmbassador')}
        consequences={[
          "Removes the ambassador badge.",
          "Returns the account to the server-selected previous plan.",
          "Updates their credits from the revoke result.",
        ]}
        target={revokeAmbassadorUser ? `${revokeAmbassadorUser.name || t('common.unnamed')} (${revokeAmbassadorUser.email})` : undefined}
        tone="danger"
        confirmLabel={t('admin.users.actions.revokeAmbassador')}
        cancelLabel={t('common.cancel')}
        busy={revokingAmbassador}
        onConfirm={() => showRevokeAmbassador && handleRevokeAmbassador(showRevokeAmbassador)}
        onCancel={() => setShowRevokeAmbassador(null)}
      />

      {/* Cancel Trial */}
      <AdminConfirm
        open={Boolean(showCancelTrial)}
        title={t('admin.users.cancelTrial.title')}
        consequences={[t('admin.users.cancelTrial.description'), t('admin.users.cancelTrial.warning')]}
        target={cancelTrialUser ? `${cancelTrialUser.name || t('common.unnamed')} (${cancelTrialUser.email})` : undefined}
        tone="danger"
        confirmLabel={t('admin.users.cancelTrial.button')}
        cancelLabel={t('common.cancel')}
        busy={cancellingTrial}
        onConfirm={() => showCancelTrial && handleCancelTrial(showCancelTrial)}
        onCancel={() => setShowCancelTrial(null)}
      />

      {/* Grant Trial */}
      <AdminModal
        open={Boolean(showGrantTrial)}
        title="Grant trial"
        onClose={() => setShowGrantTrial(null)}
        footer={
          <ModalActions
            onCancel={() => setShowGrantTrial(null)}
            onConfirm={() => showGrantTrial && handleGrantTrial(showGrantTrial)}
            cancelLabel={t('common.cancel')}
            confirmLabel={grantingTrial ? "Granting…" : "Grant trial"}
            busy={grantingTrial}
          />
        }
      >
        <Field label="Duration (days)" hint="This is an explicit admin grant. Signing in again will not restart the trial automatically.">
          <input type="number" min={1} max={365} step={1} value={trialDuration} onChange={(e) => setTrialDuration(e.target.value)} className="adm-input" data-autofocus />
        </Field>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {[7, 14, 20, 30].map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={trialDuration === String(days)}
              onClick={() => setTrialDuration(String(days))}
              className={`adm-btn adm-btn--sm ${trialDuration === String(days) ? "adm-btn--primary" : ""}`}
            >
              {days} days
            </button>
          ))}
        </div>
      </AdminModal>

      {/* Extend Trial */}
      <AdminModal
        open={Boolean(showExtendTrial)}
        title="Extend trial"
        onClose={() => setShowExtendTrial(null)}
        footer={
          <ModalActions
            onCancel={() => setShowExtendTrial(null)}
            onConfirm={() => showExtendTrial && handleExtendTrial(showExtendTrial)}
            cancelLabel={t('common.cancel')}
            confirmLabel={extendingTrial ? "Extending…" : "Extend trial"}
            busy={extendingTrial}
            disabled={!extendTrialDays || parseInt(extendTrialDays) <= 0}
          />
        }
      >
        <Field label="Extend by (days)" hint="Enter any positive number of days to add to the current trial.">
          <input type="number" min={1} value={extendTrialDays} onChange={(e) => setExtendTrialDays(e.target.value)} className="adm-input" data-autofocus />
        </Field>
      </AdminModal>

      {toasts}
    </AdminPage>
  );
}
