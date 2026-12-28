"use client";

import { useEffect, useRef, useState } from "react";
import { Clock4, Code2, Eye, Loader2, Mail, MousePointerClick, RefreshCw, Save, Send, Trash2, Users } from "lucide-react";
import {
  AdminConfirm,
  AdminLoadError,
  AdminModal,
  AdminPage,
  AdminSkeleton,
  describeAdminError,
  formatAdminDate,
  useAdminToast,
} from "@/components/admin/AdminUi";

type Audience =
  | "all_users"
  | "free_users"
  | "paid_users"
  | "trial_users"
  | "basic_users"
  | "growth_users"
  | "ambassador_users"
  | "just_subscribed"
  | "cancelled_users"
  | "expired_trials"
  | "inactive_7d"
  | "inactive_30d"
  | "used_weekend"
  | `last_${string}d`
  | "active_7d"
  | "active_30d"
  | "never_opened_app"
  | "selected_users";

const AUDIENCES: Array<{ value: Audience; label: string; hint: string }> = [
  { value: "selected_users", label: "Specific people (e.g. a test to yourself)", hint: "Only the account emails you list below" },
  { value: "all_users", label: "Everyone", hint: "Every registered user" },
  { value: "free_users", label: "Free plan", hint: "Users on the free plan" },
  { value: "paid_users", label: "Paying subscribers", hint: "Active paid accounts" },
  { value: "trial_users", label: "On a trial", hint: "Accounts currently in their trial" },
  { value: "basic_users", label: "Basic plan", hint: "Users on Basic" },
  { value: "growth_users", label: "Growth plan", hint: "Users on Growth" },
  { value: "ambassador_users", label: "Ambassadors", hint: "Ambassadors and affiliates" },
  { value: "just_subscribed", label: "New subscribers", hint: "Subscribed in the last 14 days" },
  { value: "cancelled_users", label: "Cancelled", hint: "Users who cancelled their subscription" },
  { value: "expired_trials", label: "Expired trials", hint: "Trial ended without upgrading" },
  { value: "used_weekend", label: "Used the app this weekend", hint: "Activity on the latest Saturday or Sunday" },
  { value: "last_4d", label: "Active in the last… days", hint: "Choose the number of days below" },
  { value: "active_7d", label: "Active in the last 7 days", hint: "Signed in or used the app in the last week" },
  { value: "active_30d", label: "Active in the last 30 days", hint: "Signed in or used the app in the last month" },
  { value: "inactive_7d", label: "Inactive for 7 days", hint: "No activity in the last week" },
  { value: "inactive_30d", label: "Inactive for 30 days", hint: "No activity in the last month" },
  { value: "never_opened_app", label: "Never opened the app", hint: "Signed up but never opened the desktop app" },
];

/** Any `last_<n>d` value is the one "last… days" choice, whatever number is in it. */
function findAudience(value: string) {
  return AUDIENCES.find((a) => a.value === (value.startsWith("last_") ? "last_4d" : value));
}

type BodyMode = "text" | "html";

interface ActiveDiscount {
  _id: string;
  title: string;
  offerCode: string;
  offerDiscountPercent: number;
  offerDurationMonths?: number;
  status: string;
  expiresAt?: string | null;
}

type AppVersionInUse = { version: string; users: number };

/** "3.2.1" → "3": the version families shown as quick picks. */
function majorVersions(versions: AppVersionInUse[]): AppVersionInUse[] {
  const counts = new Map<string, number>();
  for (const { version, users } of versions) {
    const major = version.replace(/^v/i, "").split(".")[0];
    if (/^\d+$/.test(major)) counts.set(major, (counts.get(major) || 0) + users);
  }
  return [...counts.entries()]
    .map(([version, users]) => ({ version, users }))
    .sort((a, b) => Number(b.version) - Number(a.version));
}

function parseEmailList(value: string): string[] {
  return [...new Set(value.split(/[\s,;]+/).map((v) => v.trim().toLowerCase()).filter(Boolean))];
}

function parseVersionList(value: string): string[] {
  return [...new Set(value.split(",").map((v) => v.trim().replace(/^v/i, "")).filter(Boolean))];
}

interface SavedTemplate {
  _id: string;
  name: string;
  subject: string;
  bodyMode: BodyMode;
  bodyText: string | null;
  bodyHtml: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  preheader?: string | null;
}

type CampaignStatus = "scheduled" | "sending" | "sent" | "failed" | "cancelled";

interface Campaign {
  _id: string;
  subject: string;
  bodyText: string;
  /** The message as it was sent. Used to show the email again. */
  bodyHtml?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  preheader?: string | null;
  discountCode?: string | null;
  audience: Audience;
  status: CampaignStatus;
  scheduledFor: string | null;
  createdAt: string;
  sendCompletedAt: string | null;
  stats: { recipients: number; sent: number; failed: number; skippedOptOut: number; capped: boolean };
  engagement?: { delivered: number; opened: number; clicked: number };
  recipientEmails?: string[] | null;
  /** Set when the campaign is sent in batches: emails per batch. */
  dripBatchSize?: number | null;
  nextBatchAt?: string | null;
  nickname?: string | null;
  /** Not returned by the API yet; shown when it is. */
  createdBy?: string | null;
}

type RecipientFilter = "all" | "opened" | "clicked" | "not_opened" | "failed";

interface CampaignRecipient {
  _id: string;
  email: string;
  status: "sent" | "failed";
  error: string | null;
  sentAt: string;
  openedAt: string | null;
  openCount: number;
  clickedAt: string | null;
  clickCount: number;
  clicks: Array<{ url: string; at: string }>;
}

const RECIPIENT_FILTERS: Array<{ value: RecipientFilter; label: string }> = [
  { value: "all", label: "Everyone" },
  { value: "opened", label: "Opened" },
  { value: "clicked", label: "Clicked" },
  { value: "not_opened", label: "Not opened" },
  { value: "failed", label: "Failed" },
];

function percent(part: number, whole: number) {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";
}

const defaultForm = {
  subject: "",
  bodyText: "",
  bodyHtml: "",
  bodyMode: "html" as BodyMode,
  ctaLabel: "",
  preheader: "",
  ctaUrl: "",
  audience: "all_users" as Audience,
  appVersions: "",
  discountCode: "",
  recipientEmails: "",
  scheduleMode: "send_now" as "send_now" | "schedule_later",
  scheduledFor: "",
  spread: false,
  spreadBatch: "100",
  nickname: "",
};

type Preview = {
  recipientCount: number;
  skippedOptOut: number;
  capped: boolean;
  notFound?: string[];
  skippedIneligible?: number;
};

type BatchRow = { number: number; startedAt: string; sent: number; failed: number; opened: number; clicked: number };
type BatchData = { status: CampaignStatus; batchSize: number | null; totalBatches: number; recipients: number; delivered: number; nextBatchAt: string | null; batches: BatchRow[] };

/** For a campaign sent in batches: how many batches went out, when the next one is due, and each batch's opens. */
function BatchList({ campaign }: { campaign: Campaign }) {
  const [data, setData] = useState<BatchData | null>(null);
  const [failed, setFailed] = useState(false);
  const sentKey = `${campaign.stats.sent}:${campaign.stats.failed}:${campaign.status}:${campaign.engagement?.opened ?? 0}`;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/broadcast-emails/${campaign._id}/batches`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("failed"))))
      .then((body: BatchData) => {
        if (!cancelled) {
          setData(body);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [campaign._id, sentKey]);

  if (failed && !data) return <p className="adm-hint mt-2">Batch details could not be loaded.</p>;
  if (!data || !data.batchSize) return null;

  const active = data.status === "sending" || data.status === "scheduled";
  const sentBatches = data.batches.length;
  // The people still waiting, split into the batches that are still to go out.
  const waiting = Math.max(0, data.recipients - data.delivered);
  const upcoming: Array<{ number: number; people: number; due: string | null }> = [];
  if (active) {
    let left = waiting;
    let n = sentBatches + 1;
    let due = data.nextBatchAt ? new Date(data.nextBatchAt).getTime() : null;
    while (left > 0 && upcoming.length < 20) {
      const people = Math.min(data.batchSize, left);
      upcoming.push({ number: n, people, due: due ? new Date(due).toISOString() : null });
      left -= people;
      n += 1;
      if (due) due += 15 * 60 * 1000;
    }
  }
  const total = Math.max(data.totalBatches, sentBatches + upcoming.length);
  const pct = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)}%` : "0%");

  return (
    <div className="mt-2.5">
      <p className="text-[12px] text-[var(--mce-admin-text-muted)]">
        <strong className="text-[var(--mce-admin-text)]">{sentBatches} of {total} batches sent</strong>
        {" · "}{data.batchSize} emails per batch, one every 15 minutes
        {active && upcoming[0]?.due ? <> · next batch about <strong className="text-[var(--mce-admin-text)]">{formatDate(upcoming[0].due)}</strong></> : null}
      </p>
      <details className="mt-1.5 rounded-md border border-[var(--mce-admin-border)]">
        <summary className="cursor-pointer select-none px-2.5 py-1.5 text-[12px] font-medium text-[var(--mce-admin-text)]">
          Batch details
        </summary>
        <ul className="divide-y divide-[var(--mce-admin-border)] border-t border-[var(--mce-admin-border)] text-[12px]">
          {data.batches.map((b) => (
            <li key={b.number} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-2.5 py-1.5">
              <span className="font-medium text-[var(--mce-admin-text)]">Batch {b.number} sent · {formatDate(b.startedAt)}</span>
              <span className="text-[var(--mce-admin-text-muted)]">
                {b.sent} delivered{b.failed ? ` · ${b.failed} failed` : ""} · opened {b.opened} ({pct(b.opened, b.sent)}) · clicked {b.clicked}
              </span>
            </li>
          ))}
          {upcoming.map((b) => (
            <li key={`next-${b.number}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-2.5 py-1.5 text-[var(--mce-admin-text-muted)]">
              <span>Batch {b.number} · waiting</span>
              <span>{b.people} people{b.due ? ` · about ${formatDate(b.due)}` : ""}</span>
            </li>
          ))}
          {!data.batches.length && !upcoming.length ? <li className="px-2.5 py-1.5 text-[var(--mce-admin-text-muted)]">Nothing sent yet.</li> : null}
        </ul>
      </details>
    </div>
  );
}

function formatDate(value?: string | null) {
  return formatAdminDate(value);
}

const STATUS_LABEL: Record<CampaignStatus, string> = {
  scheduled: "Scheduled",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
  cancelled: "Cancelled",
};

const STATUS_BADGE_CLASS: Record<CampaignStatus, string> = {
  scheduled: "adm-badge adm-badge--info",
  sending: "adm-badge adm-badge--warning",
  sent: "adm-badge adm-badge--success",
  failed: "adm-badge adm-badge--danger",
  cancelled: "adm-badge",
};

const FLYER_URL = "https://makechurcheazy.com/live-sessions-flyer.png";

/** "2026-12-18T17:00": the value a date-time box wants, in the viewer's own time zone. */
function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A day offset and a time of day, for example tomorrow at 17:00. */
function atTime(dayOffset: number, hour: number, minute = 0): Date {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
}

function describeScheduleTime(date: Date): string {
  return date.toLocaleString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export default function AdminBroadcastEmailPage() {
  const [form, setForm] = useState(defaultForm);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { toasts, notify } = useAdminToast();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recipientsError, setRecipientsError] = useState<string | null>(null);
  const [recipientsReload, setRecipientsReload] = useState(0);
  const [cancelTarget, setCancelTarget] = useState<Campaign | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [deleteTemplateOpen, setDeleteTemplateOpen] = useState(false);
  const [nameTemplateOpen, setNameTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templates, setTemplates] = useState<SavedTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [deletingTemplate, setDeletingTemplate] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewingEmail, setPreviewingEmail] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [appVersionsInUse, setAppVersionsInUse] = useState<AppVersionInUse[]>([]);
  const [discounts, setDiscounts] = useState<ActiveDiscount[]>([]);
  const [openCampaign, setOpenCampaign] = useState<Campaign | null>(null);
  const [recipientFilter, setRecipientFilter] = useState<RecipientFilter>("all");
  const [recipients, setRecipients] = useState<CampaignRecipient[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);

  useEffect(() => {
    if (!openCampaign) return;
    let cancelled = false;
    setLoadingRecipients(true);
    setRecipientsError(null);
    fetch(`/api/admin/broadcast-emails/${openCampaign._id}/recipients?filter=${recipientFilter}`, { credentials: "include" })
      .then((res) => res.json().then((body) => ({ ok: res.ok, body })))
      .then(({ ok, body }) => {
        if (cancelled) return;
        if (!ok) throw new Error(body.error || "Failed to load recipients");
        setRecipients(body.recipients || []);
      })
      .catch((error) => {
        if (!cancelled) setRecipientsError(describeAdminError(error, undefined, "Recipients failed to load"));
      })
      .finally(() => {
        if (!cancelled) setLoadingRecipients(false);
      });
    return () => {
      cancelled = true;
    };
  }, [openCampaign, recipientFilter, recipientsReload]);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [imageUrl, setImageUrl] = useState("");

  // Puts a picture at the top of the message. Plain text is turned into paragraphs first,
  // because a picture needs the HTML body.
  function insertImage(url: string) {
    const src = url.trim();
    if (!/^https:\/\//i.test(src)) return;
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const img = `<p style="margin:0 0 16px;"><img src="${esc(src)}" alt="" width="520" style="display:block;width:100%;max-width:520px;height:auto;border:0;" /></p>`;
    const existing =
      form.bodyMode === "html"
        ? form.bodyHtml.trim()
        : form.bodyText
            .trim()
            .split(/\n\s*\n/)
            .filter(Boolean)
            .map((para) => `<p>${esc(para).replace(/\n/g, "<br />")}</p>`)
            .join("\n");
    updateForm({ bodyMode: "html", bodyHtml: `${img}\n${existing}`.trim() });
    setImageUrl("");
  }

  function updateForm(patch: Partial<typeof form>) {
    setForm((current) => ({ ...current, ...patch }));
    setPreview(null);
  }

  // Scheduling needs a real time in the future; without one the button stays off and says why.
  const scheduleDate = form.scheduledFor ? new Date(form.scheduledFor) : null;
  const scheduleError =
    form.scheduleMode !== "schedule_later"
      ? null
      : !scheduleDate || Number.isNaN(scheduleDate.getTime())
        ? "Choose when to send it."
        : scheduleDate.getTime() <= Date.now() + 60_000
          ? "That time has already passed. Pick a later time."
          : null;

  // "Email user" on a user's page opens this composer for that one person: /admin/broadcast-email?to=<email>.
  useEffect(() => {
    let to = new URLSearchParams(window.location.search).get("to")?.trim();
    if (to === "list") {
      try { to = sessionStorage.getItem("mce-broadcast-recipients") || ""; sessionStorage.removeItem("mce-broadcast-recipients"); } catch { to = ""; }
    }
    if (to) setForm((current) => ({ ...current, audience: "selected_users", recipientEmails: to }));
  }, []);

  /** `silent` is for the background refresh while a send runs: no loading flash, and no re-render when nothing changed. */
  async function load(manual = false, silent = false) {
    if (!silent) {
      if (manual) setRefreshing(true);
      else setLoading(true);
    }
    try {
      const res = await fetch("/api/admin/broadcast-emails", { credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(describeAdminError(body.error, res.status, "Campaigns failed to load"));
      const next: Campaign[] = body.campaigns || [];
      setCampaigns((current) => (silent && JSON.stringify(current) === JSON.stringify(next) ? current : next));
      setAppVersionsInUse(body.appVersions || []);
      setLoadError(null);
    } catch (error) {
      setLoadError(describeAdminError(error, undefined, "Campaigns failed to load"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void load();
    void loadTemplates();
    void loadDiscounts();
  }, []);

  async function loadDiscounts() {
    try {
      const res = await fetch("/api/admin/discounts", { credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error("Discounts failed to load");
      const now = new Date().toISOString();
      setDiscounts(
        ((body.discounts || []) as ActiveDiscount[]).filter(
          (d) => d.status === "active" && d.offerCode && d.offerDiscountPercent > 0 && (!d.expiresAt || d.expiresAt > now)
        )
      );
    } catch {
      notify("error", "Active discounts could not be loaded, so none can be attached right now. Reload to try again.");
    }
  }

  async function loadTemplates() {
    try {
      const res = await fetch("/api/admin/broadcast-email-templates", { credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Failed to load templates");
      setTemplates(body.templates || []);
    } catch {
      notify("error", "Saved templates could not be loaded. You can still write a message by hand; reload to try again.");
    }
  }

  function applyTemplate(template: SavedTemplate) {
    updateForm({
      subject: template.subject,
      bodyMode: template.bodyMode,
      bodyText: template.bodyMode === "text" ? template.bodyText || "" : "",
      bodyHtml: template.bodyMode === "html" ? template.bodyHtml || "" : "",
      ctaLabel: template.ctaLabel || "",
      preheader: template.preheader || "",
      ctaUrl: template.ctaUrl || "",
    });
  }

  function openSaveTemplate() {
    if (!form.subject.trim() || !body) {
      notify("error", "Add a subject and message body before saving a template.");
      return;
    }
    setTemplateName(form.subject.trim());
    setNameTemplateOpen(true);
  }

  async function handleSaveTemplate() {
    const name = templateName.trim();
    if (!name) return;
    setSavingTemplate(true);
    try {
      const res = await fetch("/api/admin/broadcast-email-templates", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          subject: form.subject.trim(),
          bodyMode: form.bodyMode,
          bodyText: form.bodyMode === "text" ? form.bodyText.trim() : undefined,
          bodyHtml: form.bodyMode === "html" ? form.bodyHtml.trim() : undefined,
          ctaLabel: form.ctaLabel.trim() || undefined,
          preheader: form.preheader.trim() || undefined,
          ctaUrl: form.ctaUrl.trim() || undefined,
        }),
      });
      const resBody = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(resBody.error || "Failed to save template");
      notify("success", "Template saved.");
      setNameTemplateOpen(false);
      await loadTemplates();
      setSelectedTemplateId(resBody.template?._id || "");
    } catch (error) {
      notify("error", describeAdminError(error, undefined, "Failed to save template"));
    } finally {
      setSavingTemplate(false);
    }
  }

  async function handleDeleteTemplate() {
    const template = templates.find((t) => t._id === selectedTemplateId);
    if (!template) return;
    setDeletingTemplate(true);
    try {
      const res = await fetch(`/api/admin/broadcast-email-templates/${template._id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const resBody = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(resBody.error || "Failed to delete template");
      notify("success", "Template deleted.");
      setDeleteTemplateOpen(false);
      setSelectedTemplateId("");
      await loadTemplates();
    } catch (error) {
      notify("error", describeAdminError(error, undefined, "Failed to delete template"));
    } finally {
      setDeletingTemplate(false);
    }
  }

  /** Shows a past broadcast again, built from what was saved when it was sent. */
  async function handlePreviewSent(c: Campaign) {
    setPreviewingId(c._id);
    try {
      const render = (withDiscount: boolean) =>
        fetch("/api/admin/broadcast-emails/preview", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: c.subject,
            bodyText: c.bodyHtml ? undefined : c.bodyText,
            bodyHtml: c.bodyHtml || undefined,
            ctaLabel: c.ctaLabel || undefined,
            preheader: c.preheader || undefined,
            ctaUrl: c.ctaUrl || undefined,
            discountCode: withDiscount ? c.discountCode || undefined : undefined,
          }),
        });
      let res = await render(true);
      // A discount that has ended can no longer be rendered, so show the email without its offer box.
      if (!res.ok && c.discountCode) res = await render(false);
      const resBody = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(resBody.error || "Failed to render preview");
      setPreviewHtml(resBody.html);
    } catch (error) {
      notify("error", describeAdminError(error, undefined, "Failed to render preview"));
    } finally {
      setPreviewingId(null);
    }
  }

  async function handlePreviewEmail() {
    if (!form.subject.trim() || !body) {
      notify("error", "Add a subject and message body first.");
      return;
    }
    setPreviewingEmail(true);
    try {
      const res = await fetch("/api/admin/broadcast-emails/preview", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: form.subject.trim(),
          bodyText: form.bodyMode === "text" ? form.bodyText.trim() : undefined,
          bodyHtml: form.bodyMode === "html" ? form.bodyHtml.trim() : undefined,
          ctaLabel: form.ctaLabel.trim() || undefined,
          preheader: form.preheader.trim() || undefined,
          ctaUrl: form.discountCode ? undefined : form.ctaUrl.trim() || undefined,
          discountCode: form.discountCode || undefined,
        }),
      });
      const resBody = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(resBody.error || "Failed to render preview");
      setPreviewHtml(resBody.html);
    } catch (error) {
      notify("error", describeAdminError(error, undefined, "Failed to render preview"));
    } finally {
      setPreviewingEmail(false);
    }
  }

  // While any campaign is still sending, poll the list so stats update live.
  useEffect(() => {
    const hasActiveSend = campaigns.some((c) => c.status === "sending");
    // A send in batches mostly sits waiting for the next batch (one every 15 minutes), so it is
    // checked once a minute. Only a batch that is running right now is checked every few seconds.
    const waitingForNextBatch =
      hasActiveSend && campaigns.filter((c) => c.status === "sending").every((c) => Boolean((c as { nextBatchAt?: string | null }).nextBatchAt));
    const everyMs = waitingForNextBatch ? 60_000 : 5_000;
    if (hasActiveSend && !pollRef.current) {
      pollRef.current = setInterval(() => void load(false, true), everyMs);
    } else if (!hasActiveSend && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [campaigns]);

  function buildBasePayload() {
    return {
      subject: form.subject.trim(),
      bodyText: form.bodyMode === "text" ? form.bodyText.trim() : "",
      bodyHtml: form.bodyMode === "html" ? form.bodyHtml.trim() : undefined,
      ctaLabel: form.ctaLabel.trim() || undefined,
      preheader: form.preheader.trim() || undefined,
      ctaUrl: form.discountCode ? undefined : form.ctaUrl.trim() || undefined,
      audience: form.audience,
      appVersions: form.audience === "selected_users" ? [] : parseVersionList(form.appVersions),
      recipientEmails: form.audience === "selected_users" ? parseEmailList(form.recipientEmails) : undefined,
      discountCode: form.discountCode || undefined,
      scheduledFor: form.scheduleMode === "schedule_later" && form.scheduledFor ? new Date(form.scheduledFor).toISOString() : null,
      dripBatchSize: form.spread ? Number(form.spreadBatch) || 100 : undefined,
      nickname: form.nickname.trim() || undefined,
    };
  }

  const body = form.bodyMode === "html" ? form.bodyHtml.trim() : form.bodyText.trim();

  async function handlePreview() {
    if (!form.subject.trim() || !body) {
      notify("error", "Add a subject and message body first.");
      return;
    }
    if (scheduleError) {
      notify("error", scheduleError);
      return;
    }
    setPreviewing(true);
    try {
      const res = await fetch("/api/admin/broadcast-emails", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...buildBasePayload(), dryRun: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Failed to preview audience");
      setPreview({
        recipientCount: body.recipientCount,
        skippedOptOut: body.skippedOptOut,
        capped: body.capped,
        notFound: body.notFound,
        skippedIneligible: body.skippedIneligible,
      });
      if (!body.recipientCount) {
        notify("error", "No one matches this audience right now, so there is nothing to send. Change the audience or filters and try again.");
        setPreview(null);
      } else {
        setConfirming(true);
      }
    } catch (error) {
      notify("error", describeAdminError(error, undefined, "Failed to preview audience"));
    } finally {
      setPreviewing(false);
    }
  }

  async function handleConfirmSend() {
    if (!preview) return;
    setSending(true);
    try {
      const res = await fetch("/api/admin/broadcast-emails", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...buildBasePayload(), dryRun: false, confirmCount: preview.recipientCount }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Failed to send");
      notify("success", body.status === "scheduled" ? "Broadcast scheduled." : "Broadcast is sending now.");
      setConfirming(false);
      setPreview(null);
      setForm(defaultForm);
      await load();
    } catch (error) {
      notify("error", describeAdminError(error, undefined, "Failed to send broadcast"));
      setConfirming(false);
    } finally {
      setSending(false);
    }
  }

  async function handleCancelScheduled() {
    if (!cancelTarget) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch(`/api/admin/broadcast-emails/${cancelTarget._id}`, { method: "DELETE", credentials: "include" });
      const resBody = await res.json().catch(() => ({}));
      if (res.status === 409) throw new Error("This campaign already finished or was already stopped.");
      if (!res.ok) throw new Error(describeAdminError(resBody.error, res.status, "The campaign could not be cancelled"));
      notify(
        "success",
        cancelTarget.status === "sending"
          ? `Stopped "${cancelTarget.subject}". No more emails will be sent.`
          : `Cancelled the scheduled send of "${cancelTarget.subject}". Nothing was emailed.`,
      );
      setCancelTarget(null);
      await load();
    } catch (error) {
      setCancelError(describeAdminError(error, undefined, "The campaign could not be cancelled"));
    } finally {
      setCancelling(false);
    }
  }

  const audienceEntry = findAudience(form.audience);
  const lastDays = form.audience.startsWith("last_") ? form.audience.slice(5, -1) : null;
  const isSelectedUsers = form.audience === "selected_users";
  const selectedVersions = isSelectedUsers ? [] : parseVersionList(form.appVersions);
  const selectedEmails = parseEmailList(form.recipientEmails);
  const selectedDiscount = discounts.find((d) => d.offerCode === form.discountCode);
  const versionFamilies = majorVersions(appVersionsInUse);
  // Large or whole-user sends must be confirmed by typing the recipient count.
  const needsTypedCount = Boolean(preview && (form.audience === "all_users" || preview.recipientCount > 500));


  function toggleVersion(version: string) {
    const next = selectedVersions.includes(version)
      ? selectedVersions.filter((v) => v !== version)
      : [...selectedVersions, version];
    updateForm({ appVersions: next.join(", ") });
  }

  return (
    <AdminPage
      title="Broadcast Email"
      description={
        <>
          Compose one email and send it to all users or a chosen segment. The automatic email new users get is set in{" "}
          <a href="/admin/settings?tab=notifications" className="underline">Welcome email settings</a>.
        </>
      }
      actions={
        <button type="button" className="adm-icon-btn" onClick={() => void load(true)} disabled={refreshing || loading} aria-label="Refresh broadcasts" title="Refresh">
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
        </button>
      }
    >
      {toasts}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
        <div className="adm-card p-5 space-y-4">
          <div>
            <label className="adm-label" htmlFor="broadcast-template">Template (optional)</label>
            <div className="flex items-center gap-2">
              <select
                id="broadcast-template"
                className="adm-input w-full"
                value={selectedTemplateId}
                onChange={(e) => {
                  setSelectedTemplateId(e.target.value);
                  const template = templates.find((t) => t._id === e.target.value);
                  if (template) applyTemplate(template);
                }}
              >
                <option value="">{templates.length ? "Choose a saved template…" : "No saved templates yet"}</option>
                {templates.map((t) => (
                  <option key={t._id} value={t._id}>{t.name}</option>
                ))}
              </select>
              <button
                type="button"
                className="adm-icon-btn"
                onClick={openSaveTemplate}
                disabled={savingTemplate || !form.subject.trim() || !body}
                title="Save current message as a template"
                aria-label="Save as template"
              >
                {savingTemplate ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              </button>
              <button
                type="button"
                className="adm-icon-btn"
                onClick={() => setDeleteTemplateOpen(true)}
                disabled={deletingTemplate || !selectedTemplateId}
                title="Delete selected template"
                aria-label="Delete template"
              >
                {deletingTemplate ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              </button>
            </div>
            <p className="adm-hint">Pick a saved template to fill the form, or write your message and save it as a new one.</p>
          </div>

          <div>
            <label className="adm-label" htmlFor="broadcast-subject">Subject</label>
            <input
              id="broadcast-subject"
              className="adm-input w-full"
              value={form.subject}
              onChange={(e) => updateForm({ subject: e.target.value })}
              placeholder="An update from MakeChurchEazy"
              maxLength={200}
            />
          </div>

          <div>
            <label className="adm-label" htmlFor="broadcast-preheader">Preview text (optional)</label>
            <input
              id="broadcast-preheader"
              className="adm-input w-full"
              value={form.preheader}
              onChange={(e) => updateForm({ preheader: e.target.value })}
              placeholder="The grey line people see after the subject in their inbox"
              maxLength={150}
            />
            <p className="adm-hint">Keep it under about 90 characters. Leave it empty to show the app name and subject.</p>
          </div>

          <div>
            <label className="adm-label" htmlFor="broadcast-nickname">Nickname for Telegram (optional)</label>
            <input
              id="broadcast-nickname"
              className="adm-input w-full"
              value={form.nickname}
              onChange={(e) => updateForm({ nickname: e.target.value })}
              placeholder="e.g. live-qa"
              maxLength={30}
            />
            <p className="adm-hint">A short name. In Telegram, send <code>/email live-qa</code> to see how many opened and clicked.</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="adm-label !mb-0" htmlFor="broadcast-body">Message</label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px]" htmlFor="broadcast-html-mode">
                <input
                  id="broadcast-html-mode"
                  type="checkbox"
                  role="switch"
                  checked={form.bodyMode === "html"}
                  onChange={(e) => updateForm({ bodyMode: e.target.checked ? "html" : "text" })}
                />
                <Code2 className="h-3.5 w-3.5" /> Paste HTML
              </label>
            </div>
            {form.bodyMode === "text" ? (
              <>
                <textarea
                  id="broadcast-body"
                  className="adm-input w-full min-h-[220px]"
                  value={form.bodyText}
                  onChange={(e) => updateForm({ bodyText: e.target.value })}
                  placeholder={"Hi {name},\n\nWrite your update here. Leave a blank line between paragraphs."}
                  maxLength={20000}
                />
                <p className="adm-hint">Plain text. Blank lines start a new paragraph. An unsubscribe link is added automatically.</p>
              </>
            ) : (
              <>
                <textarea
                  id="broadcast-body"
                  className="adm-input w-full min-h-[220px] font-mono text-[12px]"
                  value={form.bodyHtml}
                  onChange={(e) => updateForm({ bodyHtml: e.target.value })}
                  placeholder="<p>Paste your email HTML here…</p>"
                  maxLength={100000}
                />
                <p className="adm-hint">Sent exactly as pasted, inside our branded header/footer. An unsubscribe link is still added automatically.</p>
              </>
            )}
          </div>

          <div>
            <label className="adm-label" htmlFor="broadcast-image">Add a picture (optional)</label>
            <div className="flex gap-2">
              <input
                id="broadcast-image"
                className="adm-input w-full"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://makechurcheazy.com/live-sessions-flyer.png"
                inputMode="url"
              />
              <button type="button" className="adm-btn" onClick={() => insertImage(imageUrl)} disabled={!/^https:\/\//i.test(imageUrl.trim())}>
                Add to top
              </button>
            </div>
            <p className="adm-hint">
              Puts the picture at the top of your message. Use a public https link.{" "}
              <button type="button" className="underline" onClick={() => insertImage(FLYER_URL)}>Use the live sessions flyer</button>
            </p>
          </div>

          <div>
            <label className="adm-label" htmlFor="broadcast-discount">Attach a discount (optional)</label>
            <select
              id="broadcast-discount"
              className="adm-input w-full"
              value={form.discountCode}
              onChange={(e) => updateForm({ discountCode: e.target.value })}
            >
              <option value="">{discounts.length ? "No discount" : "No active discounts — create one under Discounts"}</option>
              {discounts.map((d) => (
                <option key={d._id} value={d.offerCode}>
                  {d.offerCode} — {d.offerDiscountPercent}% off ({d.title})
                </option>
              ))}
            </select>
            <p className="adm-hint">
              {selectedDiscount
                ? `The email shows the code and a button that opens the Plans page with ${selectedDiscount.offerDiscountPercent}% off already applied. Only people the discount is available to receive it.`
                : "Adds the code to the email with a button that applies it on the user's dashboard."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="adm-label" htmlFor="broadcast-cta-label">CTA button label (optional)</label>
              <input
                id="broadcast-cta-label"
                className="adm-input w-full"
                value={form.ctaLabel}
                onChange={(e) => updateForm({ ctaLabel: e.target.value })}
                placeholder={selectedDiscount ? `Claim ${selectedDiscount.offerDiscountPercent}% off` : "See what's new"}
              />
            </div>
            <div>
              <label className="adm-label" htmlFor="broadcast-cta-url">CTA URL (optional)</label>
              <input
                id="broadcast-cta-url"
                className="adm-input w-full"
                value={selectedDiscount ? "" : form.ctaUrl}
                onChange={(e) => updateForm({ ctaUrl: e.target.value })}
                placeholder={selectedDiscount ? "Set by the discount" : "https://..."}
                disabled={Boolean(selectedDiscount)}
              />
            </div>
          </div>

          <div>
            <label className="adm-label" htmlFor="broadcast-audience">Audience</label>
            <select
              id="broadcast-audience"
              className="adm-input w-full"
              value={lastDays === null ? form.audience : "last_4d"}
              onChange={(e) => updateForm({ audience: e.target.value as Audience })}
            >
              {AUDIENCES.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
            {lastDays !== null ? (
              <div className="mt-2">
                <label className="adm-label" htmlFor="broadcast-days">Number of days</label>
                <input
                  id="broadcast-days"
                  type="number"
                  min={1}
                  max={365}
                  className="adm-input w-full"
                  value={lastDays}
                  onChange={(e) => updateForm({ audience: `last_${e.target.value.replace(/\D/g, "").slice(0, 3)}d` })}
                />
                <p className="adm-hint">
                  {Number(lastDays) >= 1 && Number(lastDays) <= 365
                    ? `People who used the app in the last ${lastDays} day(s)`
                    : "Enter a number from 1 to 365"}
                </p>
              </div>
            ) : audienceEntry ? <p className="adm-hint">{audienceEntry.hint}</p> : null}
            {!isSelectedUsers ? (
              <p className="adm-hint">
                Not sure yet?{" "}
                <button type="button" className="underline" onClick={() => updateForm({ audience: "selected_users" })}>
                  Switch to a test send
                </button>{" "}
                to email only your own address first and check the layout, links and tracking.
              </p>
            ) : null}
          </div>

          {isSelectedUsers ? (
          <div>
            <label className="adm-label" htmlFor="broadcast-recipients">Send to these accounts</label>
            <textarea
              id="broadcast-recipients"
              className="adm-input w-full min-h-[80px]"
              value={form.recipientEmails}
              onChange={(e) => updateForm({ recipientEmails: e.target.value })}
              placeholder={"you@yourchurch.org\nsomeone@example.com"}
            />
            <p className="adm-hint">
              Account emails, one per line or separated by commas (up to 50). Use your own address to test the email, the discount link and the open/click tracking before sending to everyone.
            </p>
          </div>
          ) : (
          <div>
            <label className="adm-label" htmlFor="broadcast-versions">Desktop app version (optional)</label>
            {versionFamilies.length ? (
              <div className="adm-seg flex-wrap mb-2" role="group" aria-label="Version quick picks">
                {versionFamilies.map((v) => (
                  <button
                    key={v.version}
                    type="button"
                    className={`adm-seg__item ${selectedVersions.includes(v.version) ? "adm-seg__item--active" : ""}`}
                    onClick={() => toggleVersion(v.version)}
                    aria-pressed={selectedVersions.includes(v.version)}
                  >
                    Version {v.version} · {v.users.toLocaleString()}
                  </button>
                ))}
              </div>
            ) : null}
            <input
              id="broadcast-versions"
              className="adm-input w-full"
              value={form.appVersions}
              onChange={(e) => updateForm({ appVersions: e.target.value })}
              placeholder="Any version — or e.g. 3, 4.1, 4.2.0"
              list="broadcast-version-options"
            />
            <datalist id="broadcast-version-options">
              {appVersionsInUse.map((v) => (
                <option key={v.version} value={v.version}>{`${v.users} user${v.users === 1 ? "" : "s"}`}</option>
              ))}
            </datalist>
            <p className="adm-hint">
              Only people whose desktop app is on one of these versions. &ldquo;4&rdquo; matches every 4.x release. Leave blank for everyone in the audience.
            </p>
          </div>
          )}

          <div className="adm-card p-4 space-y-3 !bg-[var(--mce-admin-bg)]">
            <div className="adm-seg flex-wrap" role="group" aria-label="When to send">
              <button
                type="button"
                aria-pressed={form.scheduleMode === "send_now"}
                className={`adm-seg__item ${form.scheduleMode === "send_now" ? "adm-seg__item--active" : ""}`}
                onClick={() => updateForm({ scheduleMode: "send_now" })}
              >
                Send now
              </button>
              <button
                type="button"
                aria-pressed={form.scheduleMode === "schedule_later"}
                className={`adm-seg__item ${form.scheduleMode === "schedule_later" ? "adm-seg__item--active" : ""}`}
                onClick={() => updateForm({ scheduleMode: "schedule_later" })}
              >
                Schedule for later
              </button>
            </div>
            {form.scheduleMode === "schedule_later" ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Quick times">
                  {(
                    [
                      ["In 1 hour", new Date(Date.now() + 60 * 60_000)],
                      ["Today 5 PM", atTime(0, 17)],
                      ["Tomorrow 8 AM", atTime(1, 8)],
                      ["Tomorrow 5 PM", atTime(1, 17)],
                    ] as Array<[string, Date]>
                  )
                    .filter(([, date]) => date.getTime() > Date.now() + 60_000)
                    .map(([label, date]) => (
                      <button
                        key={label}
                        type="button"
                        className="adm-btn adm-btn--ghost"
                        onClick={() => updateForm({ scheduledFor: toLocalInputValue(date) })}
                      >
                        {label}
                      </button>
                    ))}
                </div>
                <label className="adm-label" htmlFor="broadcast-schedule">Or pick a date and time</label>
                <input
                  id="broadcast-schedule"
                  type="datetime-local"
                  className="adm-input w-full"
                  value={form.scheduledFor}
                  onChange={(e) => updateForm({ scheduledFor: e.target.value })}
                  // Clicking anywhere in the field opens the calendar, not only the small icon at the right.
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {
                      /* the browser has no picker, or it is already open: typing still works */
                    }
                  }}
                />
                {scheduleError ? (
                  <p className="adm-hint" role="alert" style={{ color: "var(--mce-admin-danger, #f87171)" }}>{scheduleError}</p>
                ) : scheduleDate ? (
                  <p className="adm-hint">
                    It will be sent on <strong>{describeScheduleTime(scheduleDate)}</strong>, in your time zone. It goes out within 15 minutes after that time.
                  </p>
                ) : null}
              </div>
            ) : null}
            <div className="border-t border-[var(--mce-admin-border)] pt-3">
              <label className="flex items-center gap-2 text-[13px] font-medium text-[var(--mce-admin-text)]">
                <input
                  type="checkbox"
                  checked={form.spread}
                  onChange={(e) => updateForm({ spread: e.target.checked })}
                />
                Send in batches (helps avoid spam filters)
              </label>
              {form.spread ? (
                <div className="mt-2 flex items-center gap-2">
                  <select
                    className="adm-input"
                    value={form.spreadBatch}
                    onChange={(e) => updateForm({ spreadBatch: e.target.value })}
                    aria-label="Emails per batch"
                  >
                    {["25", "50", "100", "200", "300"].map((n) => (
                      <option key={n} value={n}>{n} emails</option>
                    ))}
                  </select>
                  <span className="adm-hint !m-0">every 15 minutes until everyone has it. The first batch goes out right away.</span>
                </div>
              ) : (
                <p className="adm-hint">Off: everyone gets the email at once.</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="adm-hint max-w-sm">
              This sends a real email to every matching user and cannot be undone. You will review the recipient count before anything goes out.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="adm-btn adm-btn--ghost"
                onClick={() => void handlePreviewEmail()}
                disabled={previewingEmail || !form.subject.trim() || !body}
              >
                {previewingEmail ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                Preview email
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--primary"
                onClick={() => void handlePreview()}
                disabled={previewing || !form.subject.trim() || !body || Boolean(scheduleError)}
                title={scheduleError ?? undefined}
              >
                {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Review &amp; {form.scheduleMode === "schedule_later" ? "schedule" : "send"}
              </button>
            </div>
          </div>
        </div>

        <div className="adm-card p-5">
          <div className="adm-card__head !border-0 !p-0 !mb-4">
            <div className="adm-card__title">
              <Mail className="inline h-4 w-4 mr-2" aria-hidden="true" />
              Recent broadcasts
            </div>
          </div>
          {loading ? (
            <div role="status" aria-label="Loading broadcasts" className="space-y-3">
              {[0, 1, 2].map((row) => (
                <AdminSkeleton key={row} height={96} />
              ))}
            </div>
          ) : loadError ? (
            <AdminLoadError what="recent broadcasts" message={loadError} onRetry={() => void load()} />
          ) : campaigns.length === 0 ? (
            <div className="adm-empty">No broadcasts sent yet.</div>
          ) : (
            <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
              {campaigns.map((c) => (
                <div key={c._id} className="rounded-lg border border-[var(--mce-admin-border)] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-semibold text-[var(--mce-admin-text)]">
                      {c.subject}
                      {c.nickname ? <span className="ml-2 rounded border border-[var(--mce-admin-border)] px-1.5 py-0.5 align-middle text-[11px] font-normal text-[var(--mce-admin-text-muted)]">{c.nickname}</span> : null}
                    </p>
                    <span className={STATUS_BADGE_CLASS[c.status]}>{STATUS_LABEL[c.status]}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--mce-admin-text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock4 className="h-3 w-3" aria-hidden="true" />
                      {c.status === "scheduled" ? `Sends ${formatDate(c.scheduledFor)}` : formatDate(c.sendCompletedAt || c.createdAt)}
                    </span>
                    {c.createdBy ? <span>Created by {c.createdBy}</span> : null}
                    <span>
                      {c.audience === "selected_users"
                        ? (c.recipientEmails || []).slice(0, 2).join(", ") + ((c.recipientEmails?.length || 0) > 2 ? ` +${(c.recipientEmails?.length || 0) - 2}` : "")
                        : c.audience.startsWith("last_")
                        ? `Active in the last ${c.audience.slice(5, -1)} day(s)`
                        : findAudience(c.audience)?.label || c.audience}
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    <div className="rounded-md bg-[var(--mce-admin-surface-raised)] px-2.5 py-1.5">
                      <div className="adm-stat__label">Recipients</div>
                      <div className="text-[13px] font-semibold text-[var(--mce-admin-text)]">{c.stats.recipients}</div>
                    </div>
                    <div className="rounded-md bg-[var(--mce-admin-surface-raised)] px-2.5 py-1.5">
                      <div className="adm-stat__label">Sent</div>
                      <div className="text-[13px] font-semibold text-[var(--mce-admin-success)]">{c.stats.sent}</div>
                    </div>
                    <div className="rounded-md bg-[var(--mce-admin-surface-raised)] px-2.5 py-1.5">
                      <div className="adm-stat__label">Failed</div>
                      <div className="text-[13px] font-semibold text-[var(--mce-admin-danger)]">{c.stats.failed}</div>
                    </div>
                  </div>
                  {c.dripBatchSize ? <BatchList campaign={c} /> : null}
                  {c.stats.skippedOptOut > 0 ? (
                    <p className="adm-hint mt-1.5">{c.stats.skippedOptOut} skipped (unsubscribed from marketing email)</p>
                  ) : null}
                  {c.status === "scheduled" || c.status === "sending" ? (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        className="adm-btn adm-btn--danger adm-btn--sm"
                        onClick={() => {
                          setCancelError(null);
                          setCancelTarget(c);
                        }}
                      >
                        {c.status === "sending" ? "Stop sending" : "Cancel scheduled send"}
                      </button>
                    </div>
                  ) : c.status === "cancelled" ? (
                    <p className="adm-hint mt-1.5">
                      {c.stats.sent > 0
                        ? `Stopped. ${c.stats.sent.toLocaleString()} of ${c.stats.recipients.toLocaleString()} emails went out before it stopped.`
                        : "Cancelled before it started. Nothing was sent."}
                    </p>
                  ) : (
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--mce-admin-text-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          Opened <strong className="text-[var(--mce-admin-text)]">{c.engagement?.opened ?? 0}</strong> ({percent(c.engagement?.opened ?? 0, c.engagement?.delivered ?? c.stats.sent)})
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MousePointerClick className="h-3 w-3" aria-hidden="true" />
                          Clicked <strong className="text-[var(--mce-admin-text)]">{c.engagement?.clicked ?? 0}</strong> ({percent(c.engagement?.clicked ?? 0, c.engagement?.delivered ?? c.stats.sent)})
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        className="adm-btn adm-btn--ghost adm-btn--sm"
                        onClick={() => void handlePreviewSent(c)}
                        disabled={previewingId === c._id}
                      >
                        {previewingId === c._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                        Preview email
                      </button>
                      <button
                        type="button"
                        className="adm-btn adm-btn--ghost adm-btn--sm"
                        onClick={() => {
                          setRecipientFilter("all");
                          setRecipients([]);
                          setOpenCampaign(c);
                        }}
                      >
                        <Users className="h-3.5 w-3.5" aria-hidden="true" /> Who opened / clicked
                      </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AdminConfirm
        open={Boolean(confirming && preview)}
        title={form.scheduleMode === "schedule_later" ? "Confirm scheduled broadcast" : "Confirm broadcast send"}
        consequences={
          preview
            ? [
                form.scheduleMode === "schedule_later"
                  ? `A real email will be sent to ${preview.recipientCount.toLocaleString()} ${preview.recipientCount === 1 ? "person" : "people"} at the scheduled time. You can cancel it until it starts.`
                  : `A real email goes out now to ${preview.recipientCount.toLocaleString()} ${preview.recipientCount === 1 ? "person" : "people"}. It cannot be recalled once sending starts.`,
                ...(preview.capped ? ["This audience is larger than the per-campaign cap, so only the first batch will be sent."] : []),
              ]
            : ""
        }
        target={form.subject}
        confirmLabel={
          !preview
            ? "Confirm"
            : form.scheduleMode === "schedule_later"
              ? "Confirm schedule"
              : `Send to ${preview.recipientCount.toLocaleString()} ${preview.recipientCount === 1 ? "person" : "people"}`
        }
        typedPhrase={needsTypedCount && preview ? String(preview.recipientCount) : undefined}
        busy={sending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void handleConfirmSend()}
      >
        {preview ? (
          <div className="mt-3 space-y-1.5 rounded-lg border border-[var(--mce-admin-border)] p-3.5 text-[13px]">
            <p>
              <span className="text-[var(--mce-admin-text-muted)]">Audience:</span>{" "}
              <span className="font-medium text-[var(--mce-admin-text)]">{isSelectedUsers ? selectedEmails.join(", ") : lastDays !== null ? `Active in the last ${lastDays} day(s)` : audienceEntry?.label}</span>
            </p>
            {selectedVersions.length ? (
              <p><span className="text-[var(--mce-admin-text-muted)]">App versions:</span> <span className="font-medium text-[var(--mce-admin-text)]">{selectedVersions.join(", ")}</span></p>
            ) : null}
            {selectedDiscount ? (
              <p><span className="text-[var(--mce-admin-text-muted)]">Discount:</span> <span className="font-medium text-[var(--mce-admin-text)]">{selectedDiscount.offerCode}: {selectedDiscount.offerDiscountPercent}% off</span></p>
            ) : null}
            <p><span className="text-[var(--mce-admin-text-muted)]">Recipients right now:</span> <span className="font-semibold text-[var(--mce-admin-text)]">{preview.recipientCount.toLocaleString()}</span></p>
            {preview.skippedOptOut > 0 ? (
              <p className="text-[var(--mce-admin-text-muted)]">{preview.skippedOptOut.toLocaleString()} more opted out of marketing email and will be skipped.</p>
            ) : null}
            {preview.notFound?.length ? (
              <p className="text-[var(--mce-admin-warning)]">No account found for: {preview.notFound.join(", ")}</p>
            ) : null}
            {preview.skippedIneligible ? (
              <p className="text-[var(--mce-admin-warning)]">{preview.skippedIneligible} skipped because the discount is not available to them.</p>
            ) : null}
            {form.spread ? (
              <p>
                <span className="text-[var(--mce-admin-text-muted)]">Batches:</span>{" "}
                <span className="font-medium text-[var(--mce-admin-text)]">
                  {form.spreadBatch} every 15 minutes, about {Math.max(1, Math.ceil(preview.recipientCount / Number(form.spreadBatch))) * 15 - 15} minutes in total
                </span>
              </p>
            ) : null}
            {form.scheduleMode === "schedule_later" ? (
              <p><span className="text-[var(--mce-admin-text-muted)]">Sends at:</span> <span className="font-medium text-[var(--mce-admin-text)]">{formatDate(new Date(form.scheduledFor).toISOString())}</span></p>
            ) : null}
          </div>
        ) : null}
      </AdminConfirm>

      <AdminConfirm
        open={cancelTarget !== null}
        title={cancelTarget?.status === "sending" ? "Stop sending" : "Cancel scheduled send"}
        consequences={
          cancelTarget?.status === "sending"
            ? [
                `No more emails will go out. ${cancelTarget.stats.sent.toLocaleString()} of ${cancelTarget.stats.recipients.toLocaleString()} were already sent and cannot be recalled.`,
                "The campaign stays in the list as Cancelled. It cannot be restarted; compose a new one to send the rest.",
              ]
            : [
                `The email will not be sent${cancelTarget?.scheduledFor ? ` at ${formatDate(cancelTarget.scheduledFor)}` : ""}.`,
                "The campaign stays in the list as Cancelled. It cannot be rescheduled; compose a new one to send it later.",
              ]
        }
        target={cancelTarget?.subject}
        confirmLabel={cancelTarget?.status === "sending" ? "Stop sending" : "Cancel scheduled send"}
        cancelLabel={cancelTarget?.status === "sending" ? "Keep sending" : "Keep it scheduled"}
        tone="danger"
        busy={cancelling}
        error={cancelError}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void handleCancelScheduled()}
      />

      <AdminConfirm
        open={deleteTemplateOpen}
        title="Delete saved template"
        consequences="The template is removed for every admin. Campaigns already sent are not affected."
        target={templates.find((t) => t._id === selectedTemplateId)?.name}
        confirmLabel="Delete template"
        tone="danger"
        busy={deletingTemplate}
        onCancel={() => setDeleteTemplateOpen(false)}
        onConfirm={() => void handleDeleteTemplate()}
      />

      <AdminModal
        open={nameTemplateOpen}
        title="Save as template"
        onClose={() => setNameTemplateOpen(false)}
        footer={
          <>
            <button type="button" className="adm-btn" onClick={() => setNameTemplateOpen(false)} disabled={savingTemplate}>
              Cancel
            </button>
            <button type="button" className="adm-btn adm-btn--primary" onClick={() => void handleSaveTemplate()} disabled={savingTemplate || !templateName.trim()}>
              {savingTemplate ? "Saving…" : "Save template"}
            </button>
          </>
        }
      >
        <label className="adm-label" htmlFor="broadcast-template-name">Template name</label>
        <input
          id="broadcast-template-name"
          className="adm-input w-full"
          data-autofocus
          value={templateName}
          onChange={(e) => setTemplateName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void handleSaveTemplate();
          }}
        />
      </AdminModal>

      <AdminModal
        open={openCampaign !== null}
        size="wide"
        title={openCampaign ? `Recipients: ${openCampaign.subject}` : "Recipients"}
        onClose={() => setOpenCampaign(null)}
        description={
          openCampaign ? (
            <p className="adm-hint">
              Opened {openCampaign.engagement?.opened ?? 0} · Clicked {openCampaign.engagement?.clicked ?? 0} · Delivered {openCampaign.engagement?.delivered ?? openCampaign.stats.sent}.
              Opens are approximate: some mail apps load or block images on their own. Clicks are exact.
            </p>
          ) : undefined
        }
      >
        <div className="mb-3">
          <div className="adm-seg flex-wrap" role="group" aria-label="Filter recipients">
            {RECIPIENT_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={recipientFilter === f.value}
                className={`adm-seg__item ${recipientFilter === f.value ? "adm-seg__item--active" : ""}`}
                onClick={() => setRecipientFilter(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {loadingRecipients ? (
          <div role="status" aria-label="Loading recipients" className="space-y-2">
            {[0, 1, 2, 3].map((row) => (
              <AdminSkeleton key={row} height={20} />
            ))}
          </div>
        ) : recipientsError ? (
          <AdminLoadError what="recipients" message={recipientsError} onRetry={() => setRecipientsReload((n) => n + 1)} />
        ) : recipients.length === 0 ? (
          <div className="adm-empty">No one here yet.</div>
        ) : (
          <div className="adm-tablewrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Email</th>
                  <th scope="col">Opened</th>
                  <th scope="col">Clicked</th>
                </tr>
              </thead>
              <tbody>
                {recipients.map((r) => (
                  <tr key={r._id}>
                    <td className="text-[var(--mce-admin-text)]">
                      {r.email}
                      {r.status === "failed" ? (
                        <div className="text-[var(--mce-admin-danger)]">Not delivered{r.error ? `: ${r.error}` : ""}</div>
                      ) : null}
                    </td>
                    <td>{r.openedAt ? `${formatDate(r.openedAt)}${r.openCount > 1 ? ` · ${r.openCount}×` : ""}` : "—"}</td>
                    <td>
                      {r.clickedAt ? (
                        <>
                          {formatDate(r.clickedAt)}
                          {r.clickCount > 1 ? ` · ${r.clickCount}×` : ""}
                          {[...new Set(r.clicks.map((k) => k.url))].map((url) => (
                            <div key={url} className="max-w-[260px] truncate text-[var(--mce-admin-text)]" title={url}>{url}</div>
                          ))}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminModal>

      <AdminModal open={previewHtml !== null} size="wide" title="Email preview" onClose={() => setPreviewHtml(null)}>
        <div className="overflow-hidden rounded-lg bg-white">
          <iframe title="Broadcast email preview" srcDoc={previewHtml ?? ""} sandbox="" className="h-[70vh] w-full" />
        </div>
      </AdminModal>
    </AdminPage>
  );
}
