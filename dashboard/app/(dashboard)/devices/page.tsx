"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Globe,
  Laptop,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  Shield,
  Smartphone,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { useSubscription } from "@/lib/useSubscription";
import { usePairingCode } from "@/lib/usePairingCode";
import {
  getDevices,
  deleteDevice,
  getSecuritySessions,
  formatPairingCodeForDisplay,
  type Device,
  type SecuritySession,
} from "@/lib/api";
import { Button, ConfirmDialog } from "@/components/ui";
import { StudioLaptop } from "@/components/StudioLaptop";

type Translator = ReturnType<typeof useTranslations>;

function detectDeviceIcon(platform: string) {
  const lower = (platform || "").toLowerCase();
  if (lower.includes("mac")) return "laptop";
  if (lower.includes("windows") || lower.includes("win")) return "desktop";
  if (lower.includes("linux")) return "desktop";
  if (lower.includes("android") || lower.includes("ios")) return "phone";
  return "desktop";
}

function DeviceIcon({ type, className }: { type: string; className?: string }) {
  switch (type) {
    case "laptop":
      return <Laptop className={className} />;
    case "phone":
      return <Smartphone className={className} />;
    default:
      return <Monitor className={className} />;
  }
}

function timeAgo(date: Date, t: Translator): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return t("devices.activeJustNow") || "Active just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t("devices.minutesAgo", { count: minutes }) || `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("devices.hoursAgo", { count: hours }) || `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return t("devices.daysAgo", { count: days }) || `${days}d ago`;
}

function formatDate(dateStr: string, t: Translator): string {
  try {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return t("common.unknown") || "Unknown";
  }
}

/** "just now", "3 min ago", "2 hours ago", "4 days ago" */
function agoLong(date: Date): string {
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

/* Shared looks for this page. Colours come from the theme tokens in globals.css. */
const CARD = "rounded-xl border border-border-subtle bg-surface shadow-xs";
const LINK =
  "inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-brand-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const BTN_PRIMARY =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-brand-blue px-6 text-base font-semibold text-white transition-colors hover:bg-brand-blue-dark disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";
const BTN_SECONDARY =
  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-border bg-surface px-6 text-base font-semibold text-text-primary transition-colors hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue";

function SectionTitle({ icon: Icon, id, children }: { icon: LucideIcon; id: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand-blue-tint text-brand-blue" aria-hidden="true">
        <Icon className="h-6 w-6" />
      </span>
      <h2 id={id} className="text-2xl font-bold tracking-tight text-text-primary">{children}</h2>
    </div>
  );
}

export default function DevicesPage() {
  const t = useTranslations();
  const { mongoUser } = useAuth();
  const { planLabel, planTier, isUnlimited } = useSubscription();
  const userId = mongoUser?._id || "";

  const [devices, setDevices] = useState<Device[]>([]);
  const [sessions, setSessions] = useState<SecuritySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [deviceToDelete, setDeviceToDelete] = useState<Device | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedDeviceId, setCopiedDeviceId] = useState<string | null>(null);
  const [showPairingSuccess, setShowPairingSuccess] = useState(false);

  const pairing = usePairingCode({
    onPaired: () => {
      setShowPairingSuccess(true);
      setTimeout(() => setShowPairingSuccess(false), 4000);
      fetchData();
    },
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [devicesData, sessionsData] = await Promise.all([
        getDevices(),
        userId ? getSecuritySessions(userId) : Promise.resolve([]),
      ]);
      setDevices(devicesData);
      setSessions(sessionsData);
    } catch {
      setDevices([]);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const confirmDelete = async () => {
    if (!deviceToDelete) return;
    setDeleting(true);
    try {
      await deleteDevice(deviceToDelete.id);
      setDevices((prev) => prev.filter((d) => d.id !== deviceToDelete.id));
    } catch {
      // keep current state
    } finally {
      setDeleting(false);
      setDeviceToDelete(null);
    }
  };

  const copyCode = () => {
    if (pairing.code) {
      navigator.clipboard.writeText(pairing.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const copyDeviceId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedDeviceId(id);
    setTimeout(() => setCopiedDeviceId((cur) => (cur === id ? null : cur)), 2000);
  };

  const deviceLimit = planTier?.entitlements?.devices ?? 1;
  const isDeviceUnlimited = deviceLimit === -1 || isUnlimited;
  const now = Date.now();

  const pairedProgress = isDeviceUnlimited || deviceLimit <= 0 ? undefined : (devices.length / deviceLimit) * 100;

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full space-y-6 pb-16">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-text-primary">Devices</h1>
          <p className="mt-1 text-base text-text-muted">Manage connected computers and browser sessions.</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <button type="button" onClick={fetchData} className={BTN_SECONDARY}>
            <RefreshCw className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={pairing.generate}
            disabled={pairing.generating || pairing.isActive}
            className={BTN_PRIMARY}
          >
            {pairing.generating ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Plus className="h-5 w-5" aria-hidden="true" />}
            {pairing.isActive ? "Pairing active" : "Generate pairing code"}
          </button>
        </div>
      </header>

      {showPairingSuccess && (
        <div role="status" className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-emerald-900">
              {t("devices.devicePairedSuccess") || "Device Paired Successfully!"}
            </p>
            <p className="mt-0.5 text-sm text-emerald-800">
              Your presentation library, offline Bibles, and sermon AI credentials have synced to the device.
            </p>
          </div>
        </div>
      )}

      {pairing.error && (
        <div role="alert" className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          <p className="text-sm font-medium text-red-800">{pairing.error}</p>
        </div>
      )}

      {pairing.isActive && (
        <section aria-label="Pairing code" className="rounded-xl border border-brand-blue/25 bg-brand-blue-tint p-5 sm:p-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-xl font-bold tracking-tight text-text-primary">Pair MakeChurchEazy Studio in 30 seconds</h2>
                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                  {pairing.countdown}
                </span>
              </div>
              <ol className="mt-3 space-y-1.5 text-sm text-text-secondary">
                <li>1. Open MakeChurchEazy Studio on your computer.</li>
                <li>2. Click <strong>Remote Sync</strong> in the top header.</li>
                <li>3. Enter the 6-digit code shown here.</li>
              </ol>
            </div>

            <div className={`${CARD} flex min-w-[240px] shrink-0 flex-col items-center gap-2 p-5`}>
              <span className="text-sm text-text-muted">Pairing code</span>
              <p className="font-mono text-3xl font-bold tracking-[0.3em] text-text-primary">
                {formatPairingCodeForDisplay(pairing.code)}
              </p>
              <button type="button" onClick={copyCode} className={`${BTN_SECONDARY} mt-1 min-h-[40px] w-full px-4 text-sm`}>
                {copied ? <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copied ? "Copied" : "Copy code"}
              </button>
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <div className={`${CARD} flex flex-col items-center justify-center py-24`}>
          <Loader2 className="mb-3 h-8 w-8 animate-spin text-brand-blue" aria-hidden="true" />
          <p className="text-sm font-medium text-text-muted">{t("devices.loadingDevices") || "Loading connected devices..."}</p>
        </div>
      ) : (
        <>
          <section aria-labelledby="presentation-devices-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <SectionTitle icon={Monitor} id="presentation-devices-heading">Presentation devices</SectionTitle>
              <div className="flex items-center gap-3">
                <span className="text-base font-semibold text-text-primary">
                  {isDeviceUnlimited ? `${devices.length} paired` : `${devices.length} of ${deviceLimit} paired`}
                </span>
                {typeof pairedProgress === "number" && (
                  <>
                    <div className="h-2 w-32 overflow-hidden rounded-full bg-elevated sm:w-48" aria-hidden="true">
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(pairedProgress, 4))}%` }} />
                    </div>
                    <span className="text-sm text-text-muted" aria-hidden="true">{Math.round(pairedProgress)}%</span>
                  </>
                )}
              </div>
            </div>

            {!isDeviceUnlimited && devices.length >= deviceLimit && (
              <Link href="/subscription/plans" className={LINK}>
                Need more devices? Upgrade plan
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}

            {devices.length === 0 ? (
              <div className={`${CARD} px-6 py-14 text-center`}>
                <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-lg bg-brand-blue-tint text-brand-blue" aria-hidden="true">
                  <Monitor className="h-7 w-7" />
                </span>
                <h3 className="mb-1 text-lg font-semibold text-text-primary">
                  {t("devices.noDevicesConnected") || "No Presentation Devices Paired Yet"}
                </h3>
                <p className="mx-auto mb-6 max-w-md text-sm text-text-secondary">
                  {t("devices.noDevicesConnectedDescription") ||
                    "Pair MakeChurchEazy Studio on your laptop to unlock automated OBS sync, unlimited offline Bibles, and sermon speech-to-scripture."}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button type="button" onClick={pairing.generate} disabled={pairing.generating || pairing.isActive} className={BTN_PRIMARY}>
                    <Plus className="h-5 w-5" aria-hidden="true" />
                    Generate pairing code
                  </button>
                  <Link href="/downloads" className={BTN_SECONDARY}>
                    <Download className="h-5 w-5" aria-hidden="true" />
                    Download Studio for Mac / Windows
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="space-y-4">
                {devices.map((device) => {
                  const deviceType = detectDeviceIcon(device.deviceName);
                  const isOnline = now - new Date(device.lastSeen).getTime() < 5 * 60 * 1000;
                  return (
                    <li key={device.id} className={`${CARD} flex flex-col overflow-hidden md:flex-row`}>
                      <div className="flex shrink-0 items-center justify-center bg-gradient-to-br from-brand-blue-tint to-surface p-6 md:w-[34%]">
                        {deviceType === "phone" ? (
                          <span className="flex h-24 w-24 items-center justify-center rounded-2xl bg-surface text-brand-blue shadow-xs">
                            <Smartphone className="h-12 w-12" aria-hidden="true" />
                          </span>
                        ) : (
                          <StudioLaptop className="w-full max-w-[280px]" />
                        )}
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between gap-5 border-t border-border-subtle p-6 md:border-l md:border-t-0">
                        <div>
                          <div className="flex flex-wrap items-center gap-3">
                            <h3 className="truncate text-2xl font-bold tracking-tight text-text-primary">
                              {device.deviceName || t("devices.unknownDevice") || "Device"}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                                isOnline ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-border-subtle bg-elevated text-text-secondary"
                              }`}
                            >
                              <span className={`h-2 w-2 rounded-full ${isOnline ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden="true" />
                              {isOnline ? t("devices.online") || "Online" : t("devices.offline") || "Offline"}
                            </span>
                          </div>
                          <p className="mt-1 text-base text-text-muted">{timeAgo(new Date(device.lastSeen), t)}</p>
                        </div>

                        <dl className="grid gap-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-border-subtle">
                          <div className="sm:pr-6">
                            <dt className="text-sm text-text-muted">App</dt>
                            <dd className="text-base font-semibold text-text-primary">MakeChurchEazy Studio</dd>
                          </div>
                          <div className="sm:px-6">
                            <dt className="text-sm text-text-muted">Paired</dt>
                            <dd className="text-base font-semibold text-text-primary">{formatDate(device.createdAt, t)}</dd>
                          </div>
                          <div className="sm:pl-6">
                            <dt className="text-sm text-text-muted">Device ID</dt>
                            <dd className="flex items-center gap-2 text-base font-semibold text-text-primary">
                              <span className="font-mono">{device.id.slice(0, 8)}…</span>
                              <button
                                type="button"
                                onClick={() => copyDeviceId(device.id)}
                                aria-label="Copy device ID"
                                className="flex h-8 w-8 items-center justify-center rounded-md text-brand-blue hover:bg-brand-blue-tint focus-visible:outline-2 focus-visible:outline-brand-blue"
                              >
                                {copiedDeviceId === device.id ? <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                              </button>
                            </dd>
                          </div>
                        </dl>

                        <div className="flex justify-end border-t border-border-subtle pt-3">
                          <button
                            type="button"
                            onClick={() => setDeviceToDelete(device)}
                            className="inline-flex items-center gap-2 rounded-md px-2 py-2 text-base font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600"
                          >
                            <Trash2 className="h-5 w-5" aria-hidden="true" />
                            Unpair device
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {sessions.length > 0 && (
            <section aria-labelledby="web-logins-heading" className="space-y-4 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <SectionTitle icon={Shield} id="web-logins-heading">Web dashboard logins</SectionTitle>
                <Link href="/security" className={`${LINK} text-base`}>
                  Manage security & 2FA
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className={`${CARD} overflow-hidden p-2`}>
                <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-4 rounded-lg bg-elevated px-4 py-3 text-sm font-semibold text-text-secondary">
                  <span>Browser</span>
                  <span>Last active</span>
                  <span>Status</span>
                </div>
                <ul className="divide-y divide-border-subtle px-2">
                  {sessions.slice(0, 5).map((s, i) => (
                    <li
                      key={s._id || s.sessionId || i}
                      title={s.location || s.ipAddress || undefined}
                      className="grid grid-cols-[1.4fr_1fr_1fr] items-center gap-4 py-3.5"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Globe className="h-5 w-5 shrink-0 text-text-muted" aria-hidden="true" />
                        <span className="truncate text-base font-semibold text-text-primary">
                          {s.browser || "Web Browser"} on {s.deviceOs || "Desktop"}
                        </span>
                        {s.isCurrent && (
                          <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                            This browser
                          </span>
                        )}
                      </span>
                      <span className="text-base text-text-secondary">{agoLong(new Date(s.lastActive))}</span>
                      <span className="text-base text-text-secondary">Active session</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </>
      )}

      {/* Confirmation Dialog for Unpairing */}
      <ConfirmDialog
        open={!!deviceToDelete}
        title="Unpair Device?"
        description={`Are you sure you want to disconnect "${deviceToDelete?.deviceName || "this device"}"? It will lose access to offline Bible synchronization and sermon AI until paired again.`}
        confirmLabel="Unpair Device"
        cancelLabel="Keep Device"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeviceToDelete(null)}
      />
    </div>
  );
}
