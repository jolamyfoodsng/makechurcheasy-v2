"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, BookOpen, Music, Mic, FileText, Monitor } from "lucide-react";
import { useTranslations } from "next-intl";
import { getCountryDisplayName } from "@/lib/countryDisplay";
import { AdminLoadError, AdminPage, AdminSkeleton, describeAdminError, formatAdminDate } from "@/components/admin/AdminUi";

interface ChurchDetail {
  id: string;
  name: string;
  email: string;
  churchName: string;
  role: string;
  credits: number;
  plan: string;
  country: string;
  createdAt: string | null;
  lastLogin: string | null;
  appId: string;
  usage: {
    bibleSearches: number;
    songsCreated: number;
    mediaUploaded: number;
    aiHoursUsed: number;
    transcriptCount: number;
  };
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "6px 0" }}>
      <dt className="adm-hint">{label}</dt>
      <dd style={{ margin: 0, fontSize: 13, fontWeight: 500, color: "var(--mce-admin-text)", textAlign: "right", wordBreak: "break-all" }}>{value}</dd>
    </div>
  );
}

function UsageStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ display: "flex", justifyContent: "center", color: "var(--mce-admin-text-muted)", marginBottom: 6 }} aria-hidden="true">
        {icon}
      </div>
      <p className="adm-stat__value" style={{ marginTop: 0 }}>
        {value.toLocaleString()}
      </p>
      <p className="adm-hint">{label}</p>
    </div>
  );
}

export default function AdminChurchDetailPage() {
  const params = useParams();
  const t = useTranslations();
  const [church, setChurch] = useState<ChurchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchChurch = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${params.id}`, {
        credentials: "include",
      });
      if (!res.ok) {
        if (res.status === 404) throw new Error("This church was not found. It may have been deleted.");
        throw new Error(describeAdminError((await res.json().catch(() => ({})))?.error, res.status));
      }
      const data = await res.json();
      setChurch({
        id: data.id || data._id,
        name: data.name,
        email: data.email,
        churchName: data.churchName,
        role: data.role,
        credits: data.credits,
        plan: data.plan,
        country: data.country || "",
        createdAt: data.createdAt,
        lastLogin: data.lastLogin,
        appId: data.appId,
        usage: data.usage || {
          bibleSearches: 0,
          songsCreated: 0,
          mediaUploaded: 0,
          aiHoursUsed: 0,
          transcriptCount: 0,
        },
      });
    } catch (err) {
      setError(describeAdminError(err, undefined, "Could not load this church"));
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    fetchChurch();
  }, [fetchChurch]);

  useEffect(() => {
    fetchChurch();
  }, [fetchChurch]);

  const backLink = (
    <Link href="/admin/churches" className="adm-btn adm-btn--ghost adm-btn--sm">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {t("admin.churches.detail.backToChurches")}
    </Link>
  );

  if (loading) {
    return (
      <AdminPage title={t("admin.churches.detail.title")} actions={backLink}>
        <div style={{ display: "grid", gap: 16 }} role="status" aria-label="Loading">
          <AdminSkeleton height={24} width="40%" />
          <AdminSkeleton height={180} />
          <AdminSkeleton height={120} />
        </div>
      </AdminPage>
    );
  }

  if (error || !church) {
    return (
      <AdminPage title={t("admin.churches.detail.title")} actions={backLink}>
        <AdminLoadError what="this church" message={error || "The church was not found."} onRetry={fetchChurch} />
      </AdminPage>
    );
  }

  const planTone = church.plan && church.plan !== "free" ? (church.plan === "ambassador" ? "adm-badge--info" : "adm-badge--success") : "";

  return (
    <AdminPage
      title={church.churchName || church.name || t("admin.churches.detail.title")}
      description={[church.name ? `${t("admin.churches.detail.pastor")}: ${church.name}` : "", church.email, church.country ? getCountryDisplayName(church.country) : ""].filter(Boolean).join(" · ")}
      actions={backLink}
    >
      <div style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
          <section className="adm-card" style={{ padding: 20 }}>
            <h2 className="adm-card__title" style={{ marginBottom: 8 }}>
              {t("admin.churches.detail.churchInformation")}
            </h2>
            <dl style={{ margin: 0 }}>
              <InfoRow label={t("admin.churches.detail.churchName")} value={church.churchName || "—"} />
              <InfoRow label={t("admin.churches.detail.pastor")} value={church.name || "—"} />
              <InfoRow label={t("admin.churches.detail.country")} value={getCountryDisplayName(church.country, "—")} />
              <InfoRow label={t("admin.churches.detail.plan")} value={church.plan || "free"} />
            </dl>
            <div style={{ marginTop: 12 }}>
              <span className={`adm-badge ${planTone}`} style={{ textTransform: "capitalize" }}>
                {church.plan || "free"}
              </span>
            </div>
          </section>

          <section className="adm-card" style={{ padding: 20 }}>
            <h2 className="adm-card__title" style={{ marginBottom: 8 }}>
              {t("admin.churches.detail.accountInformation")}
            </h2>
            <dl style={{ margin: 0 }}>
              <InfoRow label={t("admin.churches.detail.email")} value={church.email || "—"} />
              <InfoRow label={t("admin.churches.detail.joined")} value={formatAdminDate(church.createdAt, { time: false })} />
              <InfoRow label={t("admin.churches.detail.lastLogin")} value={formatAdminDate(church.lastLogin)} />
              <InfoRow label={t("admin.churches.detail.userRole")} value={church.role || "—"} />
              <InfoRow label={t("admin.churches.detail.credits")} value={(church.credits ?? 0).toLocaleString()} />
              <InfoRow label={t("admin.churches.detail.appId")} value={church.appId || t("admin.churches.detail.appIdNA")} />
            </dl>
          </section>
        </div>

        <section className="adm-card" style={{ padding: 20 }}>
          <h2 className="adm-card__title" style={{ marginBottom: 16 }}>
            {t("admin.userDetail.usage.title")}
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 16 }}>
            <UsageStat icon={<BookOpen className="h-4 w-4" />} label={t("admin.userDetail.usage.bibleSearches")} value={church.usage.bibleSearches} />
            <UsageStat icon={<Music className="h-4 w-4" />} label={t("admin.userDetail.usage.songsCreated")} value={church.usage.songsCreated} />
            <UsageStat icon={<Monitor className="h-4 w-4" />} label={t("admin.userDetail.usage.mediaUploaded")} value={church.usage.mediaUploaded} />
            <UsageStat icon={<Mic className="h-4 w-4" />} label={t("admin.userDetail.usage.aiHours")} value={church.usage.aiHoursUsed} />
            <UsageStat icon={<FileText className="h-4 w-4" />} label={t("admin.userDetail.usage.transcripts")} value={church.usage.transcriptCount} />
          </div>
        </section>
      </div>
    </AdminPage>
  );
}
