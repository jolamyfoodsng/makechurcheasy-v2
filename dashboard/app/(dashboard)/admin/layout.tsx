"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Shield } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { AdminBanner } from "@/components/admin/AdminUi";
import { AdminUserSearch } from "@/components/admin/AdminUserSearch";

interface PlatformStatus {
  maintenanceMode: boolean;
  allowPayments: boolean;
  allowRegistrations: boolean;
}

/**
 * Tells every admin, on every page, when something global is switched off. A kill-switch
 * flipped last week must never be a surprise today.
 */
function PlatformStatusBanner() {
  const [status, setStatus] = useState<PlatformStatus | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/platform-settings", { credentials: "include" });
      if (!res.ok) return;
      const body = (await res.json()) as Record<string, any>;
      const settings = body.settings ?? body;
      setStatus({
        maintenanceMode: Boolean(settings?.security?.maintenanceMode),
        allowPayments: settings?.system?.allowPayments !== false,
        allowRegistrations: settings?.system?.allowRegistrations !== false,
      });
    } catch {
      // The banner is a courtesy. A failed check must not block the page, and pages show their own load errors.
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!status) return null;
  const off: string[] = [];
  if (status.maintenanceMode) off.push("Maintenance mode is ON: users are locked out");
  if (!status.allowPayments) off.push("Payments are OFF: nobody can check out");
  if (!status.allowRegistrations) off.push("Registrations are OFF: nobody can sign up");
  if (!off.length) return null;

  return (
    <div style={{ padding: "12px 28px 0" }}>
      <AdminBanner tone="warning">
        <strong>Platform switches are changed.</strong> {off.join(". ")}.{" "}
        <Link href="/admin/settings?tab=controls" style={{ textDecoration: "underline" }}>
          Review in Settings
        </Link>
      </AdminBanner>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const { mongoUser, loading } = useAuth();

  if (loading) {
    return (
      <div className="adm-page" role="status" aria-live="polite">
        <p className="adm-empty">{t("common.loading")}</p>
      </div>
    );
  }

  if (mongoUser?.role !== "admin") {
    return (
      <div className="adm-page" style={{ maxWidth: 560, textAlign: "center", paddingTop: 80 }}>
        <Shield className="mx-auto" style={{ width: 40, height: 40, color: "var(--mce-admin-text-muted)" }} aria-hidden="true" />
        <h1 className="adm-title" style={{ marginTop: 16 }}>
          {t("admin.layout.accessDenied")}
        </h1>
        <p className="adm-subtitle">{t("admin.layout.noPermission")}</p>
        <div style={{ marginTop: 20, display: "flex", justifyContent: "center", gap: 8 }}>
          <Link href="/dashboard" className="adm-btn adm-btn--primary">
            Back to the app
          </Link>
          <Link href="/login" className="adm-btn">
            Sign in as another account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <PlatformStatusBanner />
      <AdminUserSearch />
      {children}
    </>
  );
}
