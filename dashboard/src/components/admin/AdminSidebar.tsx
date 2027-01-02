"use client";

import {
  LayoutDashboard,
  LayoutTemplate,
  Users,
  Landmark,
  CreditCard,
  Zap,
  BarChart3,
  Monitor,
  Crown,
  Headset,
  FileText,
  Settings,
  MailOpen,
  Mail,
  Megaphone,
  UploadCloud,
  X,
  Gift,
  FlaskConical,
  GraduationCap,
  PlayCircle,
  ArrowLeft,
  Percent,
  Repeat2,
  AlertTriangle,
  LifeBuoy,
  ShieldAlert,
  Newspaper,
  Radio,
  MonitorPlay,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AdminUserSearchButton } from "./AdminUserSearch";

interface NavItem {
  path: string;
  labelKey?: string;
  label?: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  exact?: boolean;
  /** Only active when this query value is present, e.g. ?tab=notifications. */
  query?: { key: string; value: string };
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

/** Grouped by the job someone is doing, not by feature type. */
const NAV_GROUPS: NavGroup[] = [
  {
    title: "People and plans",
    items: [
      { path: "/admin", labelKey: "admin.sidebar.dashboard", icon: LayoutDashboard, exact: true },
      { path: "/admin/users", labelKey: "admin.sidebar.users", icon: Users },
      { path: "/admin/churches", labelKey: "admin.sidebar.churches", icon: Landmark },
      { path: "/admin/subscriptions", labelKey: "admin.sidebar.subscriptions", icon: CreditCard },
      { path: "/admin/ambassadors", labelKey: "admin.sidebar.ambassadors", icon: Crown },
      { path: "/admin/devices", labelKey: "admin.sidebar.devices", icon: Monitor },
    ],
  },
  {
    title: "Billing and offers",
    items: [
      { path: "/admin/credits", label: "Credits and AI usage", icon: Zap },
      { path: "/admin/discounts", label: "Discounts", icon: Percent },
      { path: "/admin/offers", label: "Win-back offers", icon: Repeat2 },
      { path: "/admin/referrals", label: "Referrals", icon: Gift },
      { path: "/admin/analytics", labelKey: "admin.sidebar.analytics", icon: BarChart3 },
    ],
  },
  {
    title: "Messages",
    items: [
      { path: "/admin/announcements", label: "Announcements", icon: Megaphone },
      { path: "/admin/live-help", label: "Live help", icon: Radio },
      { path: "/admin/broadcast-email", label: "Broadcast email", icon: Send },
      { path: "/admin/email-previews", label: "Email previews", icon: MailOpen },
      { path: "/admin/settings", query: { key: "tab", value: "notifications" }, label: "Welcome email", icon: Mail },
    ],
  },
  {
    title: "Content",
    items: [
      { path: "/admin/blog", label: "Blog and stories", icon: Newspaper },
      { path: "/admin/tutorials", label: "Tutorials", icon: GraduationCap },
      { path: "/admin/tutorial-buttons", label: "Tutorial buttons", icon: PlayCircle },
      { path: "/admin/broadcast-graphics", label: "Broadcast graphics", icon: MonitorPlay },
      { path: "/admin/designs", label: "Multi-View and countdowns", icon: LayoutTemplate },
      { path: "/admin/release-mirror", label: "Release mirror", icon: UploadCloud },
    ],
  },
  {
    title: "Health and logs",
    items: [
      { path: "/admin/problems", label: "Problems people hit", icon: LifeBuoy },
      { path: "/admin/error-logs", label: "Error logs", icon: AlertTriangle },
      { path: "/admin/security-events", label: "Security events", icon: ShieldAlert },
      { path: "/admin/audit-logs", labelKey: "admin.sidebar.auditLogs", icon: FileText },
      { path: "/admin/multistream", label: "Multi-stream usage", icon: Radio },
      { path: "/admin/activation", label: "Activation", icon: FlaskConical },
      { path: "/admin/support", labelKey: "admin.sidebar.support", icon: Headset },
    ],
  },
  {
    title: "System",
    items: [{ path: "/admin/settings", labelKey: "admin.sidebar.settings", icon: Settings }],
  },
];

export function AdminSidebar({ isOpen, setIsOpen, collapsed, header }: { isOpen?: boolean; setIsOpen?: (v: boolean) => void; collapsed?: boolean; header?: React.ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const [search, setSearch] = useState("");

  // The query string is only needed to tell "Welcome email" apart from "Settings".
  useEffect(() => {
    setSearch(window.location.search);
  }, [pathname]);
  useEffect(() => {
    const onPop = () => setSearch(window.location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const params = new URLSearchParams(search);
  const hasQueryItemHere = NAV_GROUPS.some((g) => g.items.some((i) => i.query && pathname.startsWith(i.path) && params.get(i.query.key) === i.query.value));

  const isItemActive = (item: NavItem): boolean => {
    if (item.query) return pathname.startsWith(item.path) && params.get(item.query.key) === item.query.value;
    if (item.exact) return pathname === item.path;
    // Settings stays inactive while the "Welcome email" shortcut owns the highlight.
    if (item.path === "/admin/settings" && hasQueryItemHere) return false;
    return pathname.startsWith(item.path);
  };

  const href = (item: NavItem) => (item.query ? `${item.path}?${item.query.key}=${item.query.value}` : item.path);

  return (
    <>
      {isOpen && <div className="adm-nav__scrim md:hidden" onClick={() => setIsOpen?.(false)} aria-hidden="true" />}

      <aside
        aria-label="Admin navigation"
        className={`mce-admin-sidebar adm-nav fixed left-0 top-0 h-full w-[260px] flex flex-col z-50 select-none transition-transform duration-300 ${isOpen ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "md:-translate-x-full" : "md:translate-x-0"}`}
      >
        <div className="mce-admin-sidebar__brand adm-nav__brand">
          <Link href="/admin" className="adm-nav__brandlink">
            <span className="adm-nav__mark" aria-hidden="true">
              M
            </span>
            <span className="adm-nav__brandtext">
              <span className="adm-nav__name">
                MakeChurchEazy <span className="adm-nav__tag">Admin</span>
              </span>
              <span className="adm-nav__sub">Church operations</span>
            </span>
          </Link>
          <button type="button" className="adm-icon-btn md:hidden" aria-label="Close navigation" onClick={() => setIsOpen?.(false)}>
            <X className="w-4 h-4" aria-hidden={true} />
          </button>
        </div>

        <div className="adm-nav__header">{header || <AdminUserSearchButton />}</div>

        <nav className="adm-nav__scroll" aria-label="Admin sections">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="adm-nav__group">
              <div className="adm-nav__grouplabel">{group.title}</div>
              <ul className="adm-nav__list">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item);
                  const label = item.labelKey ? t(item.labelKey) : item.label;
                  return (
                    <li key={`${item.path}-${item.query?.value || ""}`}>
                      <Link
                        href={href(item)}
                        onClick={() => setIsOpen?.(false)}
                        aria-current={active ? "page" : undefined}
                        className={`adm-nav__link ${active ? "adm-nav__link--active" : ""}`}
                      >
                        <Icon className="w-4 h-4" aria-hidden={true} />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="mce-admin-sidebar__footer adm-nav__footer">
          <Link href="/dashboard" onClick={() => setIsOpen?.(false)} className="adm-nav__link">
            <ArrowLeft className="w-4 h-4" aria-hidden={true} />
            Back to user app
          </Link>
        </div>
      </aside>
    </>
  );
}
