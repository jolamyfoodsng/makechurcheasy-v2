import { formatAdminDate } from "@/components/admin/AdminUi";
import {
  calculateUserActivityScore,
  calculateUserActivityMultiPeriod,
} from "@/lib/userActivityScore";

export function getCountryFlagEmoji(countryCode?: string | null): string {
  if (!countryCode || countryCode.trim().length !== 2) return "";
  const code = countryCode.trim().toUpperCase();
  const codePoints = [...code].map((c) => 127397 + c.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

export function getCountryDisplayName(countryCode?: string | null): string {
  if (!countryCode || !countryCode.trim()) return "—";
  const code = countryCode.trim().toUpperCase();
  const flag = getCountryFlagEmoji(code);
  try {
    const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
    const name = regionNames.of(code);
    return name ? `${flag} ${name} (${code})` : `${flag} ${code}`;
  } catch {
    return `${flag} ${code}`;
  }
}

export function getSubscriptionExpiringInfo(user: UserDetail): {
  isExpiringSoon: boolean;
  isExpired: boolean;
  daysLeft: number;
  text: string;
  badgeClass: string;
} | null {
  const expiresAt =
    user.subscriptionExpiresAt ||
    (user.adminManagedSubscription?.active ? user.adminManagedSubscription.expiresAt : null) ||
    (user.adminTemporaryPlan?.active ? user.adminTemporaryPlan.expiresAt : null) ||
    (user.plan === "free" && user.trial?.active ? user.trial.expiresAt : null) ||
    user.scheduledDowngradeAt;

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
      badgeClass: "text-(--mce-admin-danger) bg-(--mce-admin-danger)/15 border-(--mce-admin-danger)/50",
    };
  }

  if (diffDays === 0) {
    return {
      isExpiringSoon: true,
      isExpired: false,
      daysLeft: 0,
      text: `Expires today (${formattedDate})`,
      badgeClass: "text-(--mce-admin-warning) bg-(--mce-admin-warning)/15 border-(--mce-admin-warning)/50 font-semibold",
    };
  }

  if (diffDays === 1) {
    return {
      isExpiringSoon: true,
      isExpired: false,
      daysLeft: 1,
      text: `1 day left to expire (${formattedDate})`,
      badgeClass: "text-(--mce-admin-warning) bg-(--mce-admin-warning)/15 border-(--mce-admin-warning)/50 font-medium",
    };
  }

  if (diffDays <= 30) {
    return {
      isExpiringSoon: true,
      isExpired: false,
      daysLeft: diffDays,
      text: `${diffDays} days left to expire (${formattedDate})`,
      badgeClass: diffDays <= 7 ? "text-(--mce-admin-warning) bg-(--mce-admin-warning)/15 border-(--mce-admin-warning)/50 font-medium" : "text-(--mce-admin-warning) bg-(--mce-admin-warning)/15 border-(--mce-admin-warning)/40",
    };
  }

  const months = Math.floor(diffDays / 30);
  const remDays = diffDays % 30;
  const monthText = remDays > 0 ? `${months}m ${remDays}d left` : `${months} month${months > 1 ? "s" : ""} left`;

  return {
    isExpiringSoon: false,
    isExpired: false,
    daysLeft: diffDays,
    text: `${monthText} to expire (${formattedDate})`,
    badgeClass: "text-(--mce-admin-success) bg-(--mce-admin-success)/15 border-(--mce-admin-success)/40",
  };
}

export type EngagementCounts = {
  bibleVerses: number; bibleSearches: number; songsPresented: number; songsCreated: number;
  mediaPresented: number; mediaUploaded: number; graphicsShown: number; graphicsAdded: number;
  liveCaptions: number; voiceSessions: number; transcripts: number; translations: number;
  obsConnections: number; appOpens: number; voiceSeconds: number;
  multistreamSessions: number; multistreamSeconds: number; activeDays: number; openDays: number;
  lastUseAt: string | null;
};

export type UserInsights = {
  emails: { total: number; last30Days: number; failed: number; last: { subject: string; status: string; createdAt: string | null } | null };
  errors: { total: number; last30Days: number; last: { message: string; pathname: string; createdAt: string | null } | null };
  multistream: {
    sessions: number; seconds: number; firstAt: string | null; lastAt: string | null; platforms: string[]; errors: number;
    recentSessions: Array<{ profileName: string; channels: Array<{ name?: string; platform?: string }>; status: string; startedAt: string | null; endedAt: string | null; seconds: number; errorCount: number; lastErrorCode: string }>;
    recentErrors: Array<{ stage: string; code: string; message: string; createdAt: string | null; channels: Array<{ name?: string; platform?: string }> }>;
  };
  graphics: Array<{ graphicId: string; name: string; addedCount: number; shownCount: number; lastShownAt: string | null }>;
};

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}
export interface UserDetail {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  phone?: string;
  country?: string;
  signupCountry?: string;
  signupCity?: string;
  lastLoginCountry?: string;
  lastLoginCity?: string;
  lastLoginTimezone?: string;
  locationHistory?: Array<{
    country: string;
    city?: string;
    timezone?: string;
    ip?: string;
    timestamp: string;
  }>;
  language?: string;
  city?: string;
  state?: string;
  churchName: string;
  churchRole?: string;
  denomination?: string;
  churchSize?: string;
  appVersion?: string;
  appPlatform?: string;
  authProvider?: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  referralCode?: string;
  referredBy?: string;
  referredByName?: string;
  lastIp?: string;
  role: string;
  accountStatus?: "active" | "suspended";
  credits: number;
  plan: string;
  createdAt: string | null;
  lastLogin: string | null;
  /** Any sign of life: app launch, sign-in, update check, device ping. */
  lastOpened: string | null;
  /** Last real use: presenting, searching, importing, uploading or voice. */
  lastUsed: string | null;
  /** Where they came from at sign-up (ChatGPT, TikTok, a friend...). Null for older accounts. */
  signupSource?: {
    channel: string;
    label: string;
    source?: string;
    medium?: string;
    campaign?: string;
    referrerHost?: string;
    landingPath?: string;
    clickId?: string;
    firstSeenAt?: string;
    signupClient?: "web" | "desktop";
  } | null;
  appId: string;
  activationMilestones?: {
    firstPresentation?: boolean;
    firstPresentationAt?: string | null;
    firstPresentationScreenshotUrl?: string | null;
    firstPresentationType?: string | null;
    appDownloaded?: boolean;
    appDownloadedAt?: string | null;
    devicePaired?: boolean;
    devicePairedAt?: string | null;
    obsConnected?: boolean;
    obsConnectedAt?: string | null;
    firstUse?: boolean;
    firstUseAt?: string | null;
    trialActivated?: boolean;
    trialActivatedAt?: string | null;
  } | null;
  trial?: {
    active: boolean;
    status?: string;
    startedAt?: string;
    expiresAt?: string;
    endsAt?: string;
    durationDays?: number;
    extendedDays?: number;
    extensionCount?: number;
    stoppedAt?: string;
    stoppedReason?: string;
  } | null;
  trialEligibility?: {
    status: "used_on_device" | "desktop_required";
    updatedAt?: string | null;
  } | null;
  possibleTrialAccounts?: Array<{
    id: string;
    name: string;
    email: string;
    plan: string;
    trialStatus: string;
    createdAt: string | null;
    lastLogin: string | null;
    trialStartedAt: string | null;
    matchSignals: string[];
  }> | null;
  ambassador?: {
    active: boolean;
    grantedBy?: string;
    grantedAt?: string;
    expiresAt?: string;
    creditsGranted?: number;
    previousPlan?: string;
    notes?: string;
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
    endedAt?: string;
    endedReason?: string;
  } | null;
  adminManagedSubscription?: {
    active: boolean;
    plan?: string;
    billingCycle?: string;
    expiresAt?: string;
    amountCollected?: number;
    currency?: string;
    paymentReference?: string;
    note?: string;
    renewedAt?: string;
  } | null;
  subscriptionExpiresAt?: string | null;
  scheduledDowngradeAt?: string | null;
  subscription?: {
    plan?: string;
    status?: string | null;
    billingCycle?: string | null;
    currentPeriodEnd?: string | null;
    nextBillingDate?: string | null;
    autoRenew?: boolean;
    adminManaged?: boolean;
    paymentProvider?: string | null;
  } | null;
  usage: {
    bibleSearches: number;
    songsCreated: number;
    mediaUploaded: number;
    aiHoursUsed: number;
    transcriptCount: number;
    bibleVersesPresented?: number;
    songsPresented?: number;
    mediaPresented?: number;
    graphicsShown?: number;
    liveCaptionsSent?: number;
    voiceSessions?: number;
    voiceMinutes?: number;
    transcriptsExported?: number;
    translations?: number;
    obsConnections?: number;
    appOpens?: number;
  };
  /** Server-computed engagement score (last 24h / 7d / 30d of real use). */
  activityScore?: (ReturnType<typeof calculateUserActivityScore> & {
    daily: ReturnType<typeof calculateUserActivityMultiPeriod>["daily"];
    weekly: ReturnType<typeof calculateUserActivityMultiPeriod>["weekly"];
    monthly: ReturnType<typeof calculateUserActivityMultiPeriod>["monthly"];
    method?: string;
  }) | null;
  engagement?: Record<"day" | "week" | "month", EngagementCounts> | null;
  /** Real use since the account was created. */
  activityOverall?: { activeDays: number; actions: number; firstUseAt: string | null } | null;
  /** Calendar weeks (Monday first), newest first. */
  activityWeeks?: Array<{
    start: string;
    activeDays: number;
    actions: number;
    days: Array<{ date: string; actions: number; opened: boolean; streamSeconds: number; counts: Record<string, number> }>;
  }> | null;
  insights?: UserInsights;
  activity?: Array<{
    event: string;
    /** Plain-language text from the server. Missing for events it has no words for. */
    title?: string;
    detail?: string;
    tone?: "problem" | "setup" | "use" | "account" | "money" | "info";
    properties: Record<string, unknown>;
    timestamp: string | null;
  }>;
  activityPage?: number;
  activityPageSize?: number;
  activityFilter?: "all" | "problems";
  activityPageCount?: number;
  activityCount?: number;
  devices?: Array<{
    deviceId: string;
    deviceName: string;
    appVersion: string;
    appPlatform: string;
    lastSeen: string | null;
    createdAt: string | null;
    status: string;
  }>;
  payments?: Array<{
    plan: string;
    amount: number;
    currency: string;
    provider: string;
    reference: string;
    status: string;
    paidAt: string | null;
  }>;
  paymentTotals?: Array<{ currency: string; amount: number; count: number }>;
  paymentPage?: number;
  paymentPageCount?: number;
  paymentCount?: number;
  paymentStatusCounts?: Record<string, number>;
}
export function formatDateTime(value: string | null | undefined) {
  return formatAdminDate(value);
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const now = Date.now();
  const diffInSeconds = Math.floor((now - date.getTime()) / 1000);

  if (diffInSeconds < 0) {
    const futureSec = Math.abs(diffInSeconds);
    if (futureSec < 60) return "in a few seconds";
    const minutes = Math.floor(futureSec / 60);
    if (minutes < 60) return `in ${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `in ${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `in ${days}d`;
    const months = Math.floor(days / 30);
    if (months < 12) return `in ${months}mo`;
    const years = Math.floor(days / 365);
    return `in ${years}y`;
  }

  if (diffInSeconds < 45) return "just now";
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) return `${diffInMinutes} minute${diffInMinutes === 1 ? "" : "s"} ago`;
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) {
    if (diffInHours === 1) return "1 hour ago";
    return `${diffInHours} hours ago`;
  }
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays === 1) return "yesterday";
  if (diffInDays < 7) return `${diffInDays} days ago`;
  const diffInWeeks = Math.floor(diffInDays / 7);
  if (diffInWeeks < 5) return `${diffInWeeks} week${diffInWeeks === 1 ? "" : "s"} ago`;
  const diffInMonths = Math.floor(diffInDays / 30);
  if (diffInMonths < 12) return `${diffInMonths} month${diffInMonths === 1 ? "" : "s"} ago`;
  const diffInYears = Math.floor(diffInDays / 365);
  return `${diffInYears} year${diffInYears === 1 ? "" : "s"} ago`;
}



export function formatEventName(value: string): string {
  const eventDisplayMap: Record<string, string> = {
    trial_extended: "Trial Extended",
    trial_started: "Trial Started",
    trial_granted: "Trial Granted",
    trial_restarted: "Trial Restarted",
    trial_stopped: "Trial Stopped",
    trial_cancelled: "Trial Cancelled",
    trial_expired: "Trial Expired",
    upgraded_to_ambassador: "Upgraded to Ambassador",
    ambassador_granted: "Ambassador Status Granted",
    ambassador_revoked: "Ambassador Status Revoked",
    upgraded_from_passcode: "Upgraded from Passcode",
    passcode_redeemed: "Passcode Redeemed",
    payment_made: "Payment Made",
    payment_success: "Payment Successful",
    billing_success: "Subscription Payment Succeeded",
    payment_cancelled: "Payment Cancelled",
    subscription_cancelled: "Subscription Cancelled",
    payment_failure: "Payment Failed",
    payment_failed: "Payment Failed",
    billing_failed: "Payment Failed",
    admin_generated_account: "Admin Generated Account",
    admin_created: "Account Created by Admin",
    account_downgraded: "Account Downgraded",
    plan_downgraded: "Plan Downgraded to Free",
    temporary_plan_granted: "Temporary Plan Granted",
    temporary_plan_ended: "Temporary Plan Ended",
    first_presentation: "First Presentation Live",
    first_presentation_milestone: "First Presentation Milestone",
    overlay_mode_switched: "Overlay Mode Changed",
    bible_present: "Bible Verse Presented",
    bible_search: "Bible Search",
    worship_song_presented: "Worship Song Presented",
    worship_song_created: "Worship Song Created",
    media_presented: "Media Presented",
    media_uploaded: "Media Uploaded",
    device_paired: "Device Paired",
    obs_connected: "OBS Connected",
    credits_granted: "Credits Granted",
    credits_reset: "Credits Reset",
    account_suspended: "Account Suspended",
    account_unsuspended: "Account Unsuspended",
    user_logged_in: "User Signed In",
    user_signup: "User Signed Up",
  };
  if (eventDisplayMap[value]) return eventDisplayMap[value];
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function paymentStatusBadge(status: string): string {
  const s = (status || "").toLowerCase();
  if (s === "success" || s === "paid" || s === "completed") {
    return "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50";
  }
  if (s === "failed" || s === "failure" || s === "error" || s === "declined") {
    return "bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border border-(--mce-admin-danger)/50";
  }
  if (s === "cancelled" || s === "canceled" || s === "abandoned" || s === "void") {
    return "bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/50";
  }
  if (s === "pending" || s === "processing") {
    return "bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50";
  }
  if (s === "refunded") {
    return "bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50";
  }
  return "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)";
}

export function paymentStatusLabel(status: string): string {
  const s = (status || "").toLowerCase();
  if (s === "success" || s === "paid") return "Successful";
  if (s === "failed" || s === "failure") return "Failed";
  if (s === "cancelled" || s === "canceled") return "Cancelled";
  if (s === "pending") return "Pending";
  if (s === "refunded") return "Refunded";
  return status.replaceAll("_", " ").replace(/\b\w/g, (l) => l.toUpperCase());
}

export function formatCurrency(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}
