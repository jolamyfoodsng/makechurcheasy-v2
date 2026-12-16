"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { AppUpdatesSection } from "./sections/AppUpdatesSection";
import { TrialSection } from "./sections/TrialSection";
import { CreditsSection } from "./sections/CreditsSection";
import { AmbassadorSection } from "./sections/AmbassadorSection";
import { EarlyAccessSection } from "./sections/EarlyAccessSection";
import { SpecialOffersSection } from "./sections/SpecialOffersSection";
import { NotificationsSection } from "./sections/NotificationsSection";
import { EmailBrandingSection } from "./sections/EmailBrandingSection";
import { SecuritySection } from "./sections/SecuritySection";
import { CountryPricingSection } from "./sections/CountryPricingSection";
import { SystemControlsSection } from "./sections/SystemControlsSection";
import { ControlsSection } from "./sections/ControlsSection";
import {
  AdminPage,
  AdminTabs,
  AdminConfirm,
  AdminLoadError,
  AdminBanner,
  AdminSkeleton,
  useAdminToast,
  useQueryState,
  describeAdminError,
} from "@/components/admin/AdminUi";
import { type PlatformSettings, DEFAULT_SETTINGS } from "./types";

export type { PlatformSettings };

const TABS = [
  { id: "app-updates", label: "App Updates" },
  { id: "trial", label: "Trial" },
  { id: "credits", label: "Credits" },
  { id: "ambassador", label: "Ambassador" },
  { id: "early-access", label: "Early Access" },
  { id: "special-offers", label: "Special Offers" },
  { id: "notifications", label: "Notifications" },
  { id: "brand-email", label: "Brand & Email" },
  { id: "security", label: "Security" },
  { id: "controls", label: "Controls" },
  { id: "country-pricing", label: "Country Pricing" },
] as const;

export type TabId = (typeof TABS)[number]["id"];

const STORAGE_KEY = "admin-settings-active-tab";

/** Which saved settings sections each tab edits (tabs not listed manage their own data). */
const TAB_SECTIONS: Partial<Record<TabId, Array<keyof PlatformSettings>>> = {
  "app-updates": ["appUpdates"],
  trial: ["trial"],
  ambassador: ["ambassador"],
  "early-access": ["earlyAccess"],
  notifications: ["notifications"],
  "brand-email": ["emailBranding"],
  security: ["security"],
  controls: ["system", "controls"],
};

const SECTION_LABELS: Record<string, string> = {
  appUpdates: "App Updates",
  trial: "Trial",
  ambassador: "Ambassador",
  earlyAccess: "Early Access",
  notifications: "Notifications",
  emailBranding: "Brand & Email",
  security: "Security",
  system: "Registrations and payments",
  controls: "Controls",
};

const PROVIDER_NAMES: Record<string, string> = {
  flutterwave: "Flutterwave",
  paystack: "Paystack",
  mtnMomo: "MTN Mobile Money",
  nowpayments: "Crypto checkout",
  bachs: "Bachs.io",
};

const FEATURE_NAMES: Record<string, string> = {
  speechToScripture: "Speech to Scripture",
  liveTranslation: "Live translation",
  mobileRemote: "Mobile remote",
  multistream: "Multistream",
  presentationLink: "Presentation link",
};

interface RiskyChange {
  lines: string[];
  typedPhrase?: string;
}

/** Lists the consequences of saving a section when it switches something off (or on for everyone). */
function describeRisk(section: keyof PlatformSettings, now: PlatformSettings, saved: PlatformSettings): RiskyChange | null {
  const lines: string[] = [];
  let typedPhrase: string | undefined;

  if (section === "system") {
    if (saved.system.allowPayments && !now.system.allowPayments) {
      lines.push("All payments stop at once: no one can pay, renew or buy top-ups until this is turned back on.");
      typedPhrase = "STOP PAYMENTS";
    }
    if (saved.system.allowRegistrations && !now.system.allowRegistrations) {
      lines.push("New account creation is rejected for everyone until this is turned back on.");
      typedPhrase = typedPhrase ? "STOP PAYMENTS" : "STOP REGISTRATIONS";
    }
  }

  if (section === "controls") {
    for (const key of Object.keys(now.controls.paymentProviders) as Array<keyof typeof now.controls.paymentProviders>) {
      const was = saved.controls.paymentProviders[key] !== false;
      const is = now.controls.paymentProviders[key] !== false;
      if (was && !is) lines.push(`${PROVIDER_NAMES[key] || key} checkout is switched off for every user.`);
    }
    for (const key of Object.keys(now.controls.features) as Array<keyof typeof now.controls.features>) {
      const was = saved.controls.features[key] !== false;
      const is = now.controls.features[key] !== false;
      if (was && !is) lines.push(`${FEATURE_NAMES[key] || key} is switched off for every user immediately.`);
    }
    if (saved.controls.signup.blockDisposableEmails !== false && now.controls.signup.blockDisposableEmails === false) {
      lines.push("Sign-ups from temporary email addresses are allowed again, which makes trial abuse easier.");
    }
    if (lines.some((line) => line.includes("checkout"))) typedPhrase = "SWITCH OFF";
  }

  if (section === "appUpdates") {
    if (!saved.appUpdates.emergencyLock && now.appUpdates.emergencyLock) {
      lines.push("The emergency lock blocks every desktop app that is not on the latest version.");
      typedPhrase = "LOCK APPS";
    }
    if (!saved.appUpdates.forceUpdatesEnabled && now.appUpdates.forceUpdatesEnabled) {
      lines.push("Forced updates start for every user running an older version.");
    }
  }

  return lines.length ? { lines, typedPhrase } : null;
}

export default function AdminSettingsPage() {
  const t = useTranslations();
  const { toasts, notify } = useAdminToast();
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [savedSettings, setSavedSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [rawTab, setTab] = useQueryState("tab", "app-updates");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [pendingSave, setPendingSave] = useState<{ section: keyof PlatformSettings; risk: RiskyChange } | null>(null);
  const [pendingTab, setPendingTab] = useState<TabId | null>(null);

  // Old links used ?tab=system-controls; it is now part of Controls.
  const normalisedTab = rawTab === "system-controls" ? "controls" : rawTab;
  const activeTab: TabId = TABS.some((tab) => tab.id === normalisedTab) ? (normalisedTab as TabId) : "app-updates";

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/admin/platform-settings");
      if (!res.ok) throw new Error(`Failed to load settings (${res.status})`);
      const data = await res.json();
      const merged = { ...DEFAULT_SETTINGS, ...data } as PlatformSettings;
      setSettings(merged);
      setSavedSettings(merged);
    } catch (err) {
      setLoadError(describeAdminError(err, undefined, "Failed to load settings"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // With no ?tab= in the link, reopen the last tab used.
    if (!new URLSearchParams(window.location.search).get("tab")) {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && TABS.some((tab) => tab.id === saved) && saved !== "app-updates") setTab(saved);
    }
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isSectionDirty = useCallback(
    (section: keyof PlatformSettings) => JSON.stringify(settings[section]) !== JSON.stringify(savedSettings[section]),
    [settings, savedSettings],
  );
  const isTabDirty = useCallback(
    (tab: TabId) => (TAB_SECTIONS[tab] || []).some((section) => isSectionDirty(section)),
    [isSectionDirty],
  );
  const dirtyTabs = useMemo(() => TABS.filter((tab) => isTabDirty(tab.id)).map((tab) => tab.id), [isTabDirty]);

  // Warn before closing the page with unsaved edits.
  useEffect(() => {
    if (dirtyTabs.length === 0) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirtyTabs.length]);

  const switchTab = (tabId: TabId) => {
    setTab(tabId);
    localStorage.setItem(STORAGE_KEY, tabId);
  };

  const handleTabChange = (tabId: TabId) => {
    if (tabId === activeTab) return;
    if (isTabDirty(activeTab)) {
      setPendingTab(tabId);
      return;
    }
    switchTab(tabId);
  };

  const discardAndSwitch = () => {
    if (!pendingTab) return;
    const sections = TAB_SECTIONS[activeTab] || [];
    setSettings((prev) => {
      const next = { ...prev };
      for (const section of sections) (next as Record<string, unknown>)[section] = savedSettings[section];
      return next;
    });
    switchTab(pendingTab);
    setPendingTab(null);
  };

  const saveSection = async (section: keyof PlatformSettings) => {
    if (loadError) return;
    setSaving(section);
    try {
      const res = await fetch("/api/admin/platform-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, data: settings[section] }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw Object.assign(new Error(body.error || "Failed to save"), { status: res.status });
      }
      // Merge server-managed fields (e.g. enforcementStartedAt) back into state.
      const saved = await res.json().catch(() => null);
      const value = saved && saved[section] !== undefined ? saved[section] : settings[section];
      setSettings((prev) => ({ ...prev, [section]: value }));
      setSavedSettings((prev) => ({ ...prev, [section]: value }));
      notify("success", `${SECTION_LABELS[section] || section} settings saved.`);
      setPendingSave(null);
    } catch (err) {
      notify("error", describeAdminError(err, (err as { status?: number }).status, "Failed to save"));
      setPendingSave(null);
    } finally {
      setSaving(null);
    }
  };

  /** Every Save button goes through here: risky changes need a confirmation first. */
  const requestSave = async (section: keyof PlatformSettings) => {
    const risk = describeRisk(section, settings, savedSettings);
    if (risk) {
      setPendingSave({ section, risk });
      return;
    }
    await saveSection(section);
  };

  const updateSection = <K extends keyof PlatformSettings>(section: K, data: PlatformSettings[K]) => {
    setSettings((prev) => ({ ...prev, [section]: data }));
  };

  const pageTitle = String(t("admin.settings.title"));
  const pageDescription = String(t("admin.settings.description"));

  if (loading) {
    return (
      <AdminPage title={pageTitle} description={pageDescription}>
        <div role="status" aria-label="Loading settings" style={{ display: "grid", gap: 12 }}>
          <AdminSkeleton height={36} />
          <AdminSkeleton height={240} />
          <AdminSkeleton height={160} />
        </div>
      </AdminPage>
    );
  }

  if (loadError) {
    return (
      <AdminPage title={pageTitle} description={pageDescription}>
        <AdminLoadError
          what="platform settings"
          message={`${loadError} Saving is disabled so live settings are not overwritten.`}
          onRetry={loadSettings}
        />
      </AdminPage>
    );
  }

  const renderSection = () => {
    switch (activeTab) {
      case "app-updates":
        return (
          <AppUpdatesSection
            data={settings.appUpdates}
            onChange={(d) => updateSection("appUpdates", d)}
            onSave={() => requestSave("appUpdates")}
            saving={saving === "appUpdates"}
          />
        );
      case "trial":
        return (
          <TrialSection
            data={settings.trial}
            onChange={(d) => updateSection("trial", d)}
            onSave={() => requestSave("trial")}
            saving={saving === "trial"}
          />
        );
      case "credits":
        return <CreditsSection />;
      case "ambassador":
        return (
          <AmbassadorSection
            data={settings.ambassador}
            onChange={(d) => updateSection("ambassador", d)}
            onSave={() => requestSave("ambassador")}
            saving={saving === "ambassador"}
          />
        );
      case "early-access":
        return (
          <EarlyAccessSection
            data={settings.earlyAccess}
            onChange={(d) => updateSection("earlyAccess", d)}
            onSave={() => requestSave("earlyAccess")}
            saving={saving === "earlyAccess"}
          />
        );
      case "special-offers":
        return <SpecialOffersSection />;
      case "notifications":
        return (
          <NotificationsSection
            data={settings.notifications}
            onChange={(d) => updateSection("notifications", d)}
            onSave={() => requestSave("notifications")}
            saving={saving === "notifications"}
          />
        );
      case "brand-email":
        return (
          <EmailBrandingSection
            data={settings.emailBranding}
            onChange={(d) => updateSection("emailBranding", d)}
            onSave={() => requestSave("emailBranding")}
            saving={saving === "emailBranding"}
          />
        );
      case "security":
        return (
          <SecuritySection
            data={settings.security}
            onChange={(d) => updateSection("security", d)}
            onSave={() => requestSave("security")}
            saving={saving === "security"}
          />
        );
      case "controls":
        return (
          <div style={{ display: "grid", gap: 32 }}>
            <SystemControlsSection
              system={settings.system}
              onSystemChange={(d) => updateSection("system", d)}
              onSaveSystem={() => requestSave("system")}
              savingSystem={saving === "system"}
            />
            <ControlsSection
              data={settings.controls}
              onChange={(d) => updateSection("controls", d)}
              onSave={() => requestSave("controls")}
              saving={saving === "controls"}
            />
          </div>
        );
      case "country-pricing":
        return <CountryPricingSection />;
      default:
        return null;
    }
  };

  const tabItems = TABS.map((tab) => ({
    id: tab.id,
    label: tab.label,
    badge: dirtyTabs.includes(tab.id) ? (
      <span title="Unsaved changes">
        <span aria-hidden="true">*</span>
        <span className="sr-only"> (unsaved changes)</span>
      </span>
    ) : undefined,
  }));

  return (
    <AdminPage title={pageTitle} description={pageDescription}>
      {toasts}
      <AdminTabs label="Settings sections" tabs={tabItems} value={activeTab} onChange={handleTabChange} />
      <div style={{ height: 16 }} />

      {isTabDirty(activeTab) ? (
        <div style={{ marginBottom: 16 }}>
          <AdminBanner tone="warning">
            <strong>Unsaved changes.</strong> Use Save in this section to apply them. Switching tabs will ask before discarding them.
          </AdminBanner>
        </div>
      ) : null}

      <div role="tabpanel" id={`adm-tab-panel-${activeTab}`} aria-labelledby={`adm-tab-${activeTab}`}>
        {renderSection()}
      </div>

      <AdminConfirm
        open={Boolean(pendingSave)}
        title={`Save ${pendingSave ? SECTION_LABELS[pendingSave.section] || pendingSave.section : ""} changes`}
        consequences={pendingSave?.risk.lines || []}
        typedPhrase={pendingSave?.risk.typedPhrase}
        tone="danger"
        confirmLabel="Save changes"
        busy={Boolean(saving)}
        onConfirm={() => pendingSave && saveSection(pendingSave.section)}
        onCancel={() => setPendingSave(null)}
      />

      <AdminConfirm
        open={Boolean(pendingTab)}
        title="Discard unsaved changes"
        consequences={["You have edits in this tab that are not saved. Leaving the tab throws them away."]}
        confirmLabel="Discard and switch"
        cancelLabel="Keep editing"
        tone="danger"
        onConfirm={discardAndSwitch}
        onCancel={() => setPendingTab(null)}
      />
    </AdminPage>
  );
}
