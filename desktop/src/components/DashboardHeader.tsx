/**
 * DashboardHeader.tsx — the top row of the Dashboard: the greeting on the left, and on the right a
 * Tutorials link, the workspace menu (OBS, vMix or Studio Mode) and one action for that workspace.
 *
 * Tutorials always gives a gentle pulse so people keep noticing it. The pulse is one small ring
 * (opacity and scale only) with a long pause between pulses, and is off when the system asks for
 * reduced motion. Styles: dashboardHeader.css (theme tokens only).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Globe, Monitor, MonitorPlay, Play, Presentation, Radio } from "./icons/NativeIcons";
import { INTERFACE_LOCALES } from "../i18n/localeCatalog";
import { applyInterfaceLanguagePreference, getResolvedInterfaceLanguage } from "../services/interfaceLanguage";
import { openVmixDockWindow } from "../services/vmixDockWindow";
import type { PreferredWorkspace } from "../services/workspacePreference";
import "./dashboardHeader.css";

/**
 * How this church sends to its screens. All three are listed, not just the one they picked, because a
 * church that chose OBS at setup had no way of learning vMix was supported at all, and the one with
 * no other software needs to see that Studio Mode exists.
 */
const WORKSPACES: ReadonlyArray<{
  id: PreferredWorkspace;
  icon: "broadcast" | "tv" | "present";
  labelKey: string;
  label: string;
  noteKey: string;
  note: string;
}> = [
  { id: "obs", icon: "broadcast", labelKey: "dashboard.workspace.obs", label: "OBS", noteKey: "dashboard.workspace.obsNote", note: "Broadcast tools" },
  { id: "vmix", icon: "tv", labelKey: "dashboard.workspace.vmix", label: "vMix", noteKey: "dashboard.workspace.vmixNote", note: "Titles and overlays" },
  { id: "studio", icon: "present", labelKey: "dashboard.workspace.studio", label: "Studio Mode", noteKey: "dashboard.workspace.studioNote", note: "No other software" },
];

function WorkspaceIcon({ icon, size = 18 }: { icon: "broadcast" | "tv" | "present"; size?: number }) {
  if (icon === "broadcast") return <Radio size={size} aria-hidden="true" />;
  if (icon === "tv") return <MonitorPlay size={size} aria-hidden="true" />;
  return <Presentation size={size} aria-hidden="true" />;
}

interface DashboardHeaderProps {
  /** Already translated, e.g. "Good morning". */
  greeting: string;
  userName: string;
  workspace: PreferredWorkspace | null;
  obsConnected: boolean;
  onChooseWorkspace: (workspace: PreferredWorkspace) => void;
  onNavigate: (path: string) => void;
  onOpenTutorials: () => void;
}

export default function DashboardHeader({
  greeting,
  userName,
  workspace,
  obsConnected,
  onChooseWorkspace,
  onNavigate,
  onOpenTutorials,
}: DashboardHeaderProps) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const current = WORKSPACES.find((w) => w.id === workspace) || null;

  // Interface language: a small menu next to Tutorials so it is easy to find.
  const [langOpen, setLangOpen] = useState(false);
  const [language, setLanguage] = useState(() => getResolvedInterfaceLanguage());
  const langRef = useRef<HTMLDivElement>(null);
  const langTriggerRef = useRef<HTMLButtonElement>(null);
  const currentLocale = INTERFACE_LOCALES.find((l) => l.code === language) || null;
  const languageShort = (currentLocale?.code || language).split("-")[0].toUpperCase();

  useEffect(() => {
    if (!langOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!langRef.current?.contains(event.target as Node)) setLangOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setLangOpen(false);
        langTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [langOpen]);

  const chooseLanguage = useCallback((code: string) => {
    setLangOpen(false);
    void applyInterfaceLanguagePreference(code, { broadcast: true }).then(setLanguage);
  }, []);

  // Close the menu on an outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  // Opening the menu puts the keyboard on the chosen workspace (or the first one).
  useEffect(() => {
    if (!menuOpen) return;
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]');
    const index = Math.max(0, WORKSPACES.findIndex((w) => w.id === workspace));
    items?.[index]?.focus();
  }, [menuOpen, workspace]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') || []);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  const choose = useCallback(
    (id: PreferredWorkspace) => {
      setMenuOpen(false);
      onChooseWorkspace(id);
    },
    [onChooseWorkspace],
  );

  const openTutorials = () => onOpenTutorials();

  // One action for the workspace they use.
  const action = (() => {
    if (workspace === "vmix") {
      return {
        label: t("dashboard.header.openVmixDock", "Open vMix Dock"),
        title: t("dashboard.header.openVmixDockHint", "Opens the Dock beside vMix. It has the setup steps, and shows verses, lyrics and lower thirds over your cameras."),
        external: true,
        run: () => {
          setActionError("");
          openVmixDockWindow().catch((err) => setActionError(err instanceof Error ? err.message : String(err)));
        },
      };
    }
    if (workspace === "obs") {
      return {
        label: t("dashboard.header.openObsSetup", "OBS setup"),
        title: t("dashboard.header.openObsSetupHint", "Connect to OBS and add the MakeChurchEazy Dock."),
        external: false,
        run: () => onNavigate("/setup?software=obs"),
      };
    }
    if (workspace === "studio") {
      return {
        label: t("dashboard.header.openStudio", "Open Studio"),
        title: t("dashboard.header.openStudioHint", "Project to your screens, no other software needed."),
        external: false,
        run: () => onNavigate("/studio"),
      };
    }
    return null;
  })();

  const workspaceLabel = current ? t(current.labelKey, current.label) : t("dashboard.workspace.choose", "Choose workspace");

  // OBS keeps a live connection, so its state sits beside the name instead of only inside the menu.
  const connectionLabel = workspace === "obs"
    ? (obsConnected ? t("dashboard.workspace.connected", "Connected") : t("dashboard.workspace.notConnected", "Not connected"))
    : null;

  return (
    <header className="dash-head">
      <h2 className="dash-head__title">
        {greeting}, {userName || t("home.friend")}
      </h2>

      <div className="dash-head__right">
        <div className="dash-head__menu" ref={langRef}>
          <button
            type="button"
            ref={langTriggerRef}
            className="dash-head__workspace"
            aria-haspopup="menu"
            aria-expanded={langOpen}
            aria-label={t("dashboard.header.language", "Change language")}
            title={t("dashboard.header.language", "Change language")}
            onClick={() => setLangOpen((open) => !open)}
          >
            <Globe size={18} aria-hidden="true" />
            <span className="dash-head__workspace-name">{languageShort}</span>
            <ChevronDown size={16} aria-hidden="true" className="dash-head__chevron" />
          </button>

          {langOpen && (
            <div className="dash-head__popover" role="menu" aria-label={t("dashboard.header.language", "Change language")}>
              {INTERFACE_LOCALES.map((locale) => {
                const active = locale.code === language;
                return (
                  <button
                    key={locale.code}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={`dash-head__option${active ? " dash-head__option--active" : ""}`}
                    onClick={() => chooseLanguage(locale.code)}
                  >
                    <span className="dash-head__option-copy">
                      <span className="dash-head__option-label">{locale.nativeName || locale.name}</span>
                      {locale.nativeName && locale.nativeName !== locale.name && (
                        <span className="dash-head__option-note">{locale.name}</span>
                      )}
                    </span>
                    {active && <Check size={16} aria-hidden="true" className="dash-head__option-check" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          className="dash-head__tutorials dash-head__tutorials--pulse"
          onClick={openTutorials}
        >
          <span className="dash-head__play" aria-hidden="true">
            <Play size={12} />
          </span>
          <span>{t("dashboard.header.tutorials", "Watch tutorials")}</span>
        </button>

        <span className="dash-head__divider" aria-hidden="true" />

        <div className="dash-head__menu" ref={menuRef} onKeyDown={onMenuKeyDown}>
          <button
            type="button"
            ref={triggerRef}
            className="dash-head__workspace"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={[t("dashboard.workspace.label", "How you send to your screens"), workspaceLabel, connectionLabel].filter(Boolean).join(", ")}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {current ? <WorkspaceIcon icon={current.icon} size={20} /> : <Monitor size={20} aria-hidden="true" />}
            <span className="dash-head__workspace-name">{workspaceLabel}</span>
            {connectionLabel && (
              <span className={`dash-head__status${obsConnected ? " dash-head__status--on" : ""}`}>
                <span className="dash-head__status-dot" aria-hidden="true" />
                {connectionLabel}
              </span>
            )}
            <ChevronDown size={16} aria-hidden="true" className="dash-head__chevron" />
          </button>

          {menuOpen && (
            <div className="dash-head__popover" role="menu" aria-label={t("dashboard.workspace.label", "How you send to your screens")}>
              {WORKSPACES.map((choice) => {
                const active = workspace === choice.id;
                const note =
                  choice.id === "obs" && obsConnected
                    ? t("dashboard.workspace.connected", "Connected")
                    : t(choice.noteKey, choice.note);
                return (
                  <button
                    key={choice.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={`dash-head__option${active ? " dash-head__option--active" : ""}`}
                    onClick={() => choose(choice.id)}
                  >
                    <WorkspaceIcon icon={choice.icon} />
                    <span className="dash-head__option-copy">
                      <span className="dash-head__option-label">{t(choice.labelKey, choice.label)}</span>
                      <span className="dash-head__option-note">{note}</span>
                    </span>
                    {active && <Check size={16} aria-hidden="true" className="dash-head__option-check" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {action && (
          <button type="button" className="dash-head__action" onClick={action.run} title={action.title}>
            <span>{action.label}</span>
            {action.external ? <ArrowUpRight size={16} aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}
          </button>
        )}
      </div>

      {actionError && (
        <p className="obs-error dash-head__error" role="alert">
          {actionError}
        </p>
      )}
    </header>
  );
}
