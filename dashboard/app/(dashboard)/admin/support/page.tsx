"use client";

import { useTranslations } from "next-intl";
import { AdminPage } from "@/components/admin/AdminUi";
import {
  Mail,
  MessageSquare,
  BookOpen,
  ExternalLink,
  HelpCircle,
  Bug,
  Lightbulb,
  Send,
} from "lucide-react";

const SUPPORT_EMAIL = "support@makechurcheazy.com";
const COMMUNITY_URL = "https://chat.whatsapp.com/EQIuXfpCTBOG7YOSf2nKqU?mode=gi_t";
const TELEGRAM_URL = "https://t.me/makechurcheasy";
const DOCS_URL = "https://github.com/jolamyfoodsng/makechurcheasy-releases/wiki";

export default function AdminSupportPage() {
  const t = useTranslations();

  const supportChannels = [
    {
      icon: MessageSquare,
      title: t("admin.support.liveChat"),
      description: t("admin.support.liveChatDescription"),
      action: COMMUNITY_URL,
    },
    {
      icon: Send,
      title: t("admin.support.telegram"),
      description: t("admin.support.telegramDescription"),
      action: TELEGRAM_URL,
    },
    {
      icon: Mail,
      title: t("admin.support.emailSupport"),
      description: t("admin.support.emailDescription"),
      action: `mailto:${SUPPORT_EMAIL}`,
    },
    {
      icon: BookOpen,
      title: t("admin.support.documentation"),
      description: t("admin.support.documentationDescription"),
      action: DOCS_URL,
    },
  ];

  const quickActions = [
    {
      icon: Bug,
      title: t("admin.support.reportBug"),
      description: t("admin.support.reportBugDescription"),
      action: `mailto:${SUPPORT_EMAIL}?subject=Bug%20Report%20-%20MakeChurchEazy`,
    },
    {
      icon: Lightbulb,
      title: t("admin.support.featureRequest"),
      description: t("admin.support.featureRequestDescription"),
      action: `mailto:${SUPPORT_EMAIL}?subject=Feature%20Request%20-%20MakeChurchEazy`,
    },
    {
      icon: HelpCircle,
      title: t("admin.support.faq"),
      description: t("admin.support.faqDescription"),
      action: DOCS_URL,
    },
  ];

  return (
    <AdminPage title={t("admin.support.title")} description={t("admin.support.description")}>
      <div style={{ display: "grid", gap: 24 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          {supportChannels.map((channel) => {
            const Icon = channel.icon;
            const external = channel.action.startsWith("http");
            return (
              <a
                key={channel.title}
                href={channel.action}
                target={external ? "_blank" : undefined}
                rel={external ? "noopener noreferrer" : undefined}
                className="adm-card"
                style={{ padding: 16, display: "block", color: "inherit", textDecoration: "none" }}
              >
                <Icon className="h-5 w-5" style={{ color: "var(--mce-admin-text-muted)", marginBottom: 12 }} aria-hidden="true" />
                <h2 className="adm-card__title" style={{ marginBottom: 4 }}>
                  {channel.title}
                </h2>
                <p className="adm-subtitle" style={{ marginBottom: 12 }}>
                  {channel.description}
                </p>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 500, color: "var(--mce-admin-accent-bright)" }}>
                  {t("admin.support.openLink")}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  {external ? <span className="sr-only">(opens in a new tab)</span> : null}
                </span>
              </a>
            );
          })}
        </div>

        <section className="adm-card" style={{ padding: 20 }} aria-labelledby="support-quick-actions">
          <h2 id="support-quick-actions" className="adm-card__title" style={{ marginBottom: 12 }}>
            {t("admin.support.quickActions")}
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            {quickActions.map((action) => {
              const Icon = action.icon;
              const external = action.action.startsWith("http");
              return (
                <a
                  key={action.title}
                  href={action.action}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  className="adm-card"
                  style={{ padding: 14, display: "flex", gap: 12, background: "var(--mce-admin-surface-raised)", color: "inherit", textDecoration: "none" }}
                >
                  <Icon className="h-5 w-5" style={{ flex: "none", color: "var(--mce-admin-text-muted)" }} aria-hidden="true" />
                  <div>
                    <h3 className="adm-card__title">{action.title}</h3>
                    <p className="adm-hint">{action.description}</p>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      </div>
    </AdminPage>
  );
}
