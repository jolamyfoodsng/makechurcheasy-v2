/**
 * PreAppSupport.tsx — "Need help?" on the screens before the app opens (sign in, sign up,
 * onboarding). The sidebar's Support isn't there yet, so this corner card gives churches a way
 * to reach us while they get set up. Same content as the Support window (Admin → Settings → Controls).
 */
import { knownText } from "../i18n/knownText";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import SupportDialog, { supportChannelHref, visibleSupportChannels } from "./SupportDialog";
import { Headphones, HelpCircle, MessageCircle } from "./icons/NativeIcons";
import { useAdminControls } from "../hooks/useAdminControls";
import "./preAppSupport.css";

/** `inline` is one line of text for a page that has its own place for help, instead of the corner card. */
export default function PreAppSupport({ inline = false }: { inline?: boolean }) {
  const { t } = useTranslation();
  const support = useAdminControls().support;
  const [open, setOpen] = useState(false);
  const { primary } = visibleSupportChannels(support);
  const chat = primary?.kind === "whatsapp" || primary?.kind === "telegram" ? primary : null;

  if (inline) {
    return (
      <>
        <p className="pre-app-help-line">
          <Headphones size={24} aria-hidden="true" />
          <span>{t("setup.needHelpSettingUp", "Need help setting up?")}</span>
          {chat ? (
            <a className="pre-app-help-line__link" href={supportChannelHref(chat)} target="_blank" rel="noopener noreferrer" title={chat.label}>
              {t("setup.chatWithUs", "Chat with us")}
            </a>
          ) : (
            <button type="button" className="pre-app-help-line__link" onClick={() => setOpen(true)}>
              {t("setup.getHelp", "Get help")}
            </button>
          )}
        </p>
        {open && <SupportDialog content={support} onClose={() => setOpen(false)} />}
      </>
    );
  }

  return (
    <>
      <aside className="pre-app-support" aria-label={t("setup.support", "Support")}>
        <div className="pre-app-support__copy">
          <strong>
            {t("setup.needHelpGettingSetUp", "Need help getting set up?")}
          </strong>
          <span>{knownText(support.status.text) || t("setup.chatWithOurTeamAnyTime", "Chat with our team any time.")}</span>
        </div>
        <div className="pre-app-support__actions">
          {chat && (
            <a
              className="pre-app-support__btn pre-app-support__btn--primary"
              href={supportChannelHref(chat)}
              target="_blank"
              rel="noopener noreferrer"
              title={chat.label}
            >
              <MessageCircle size={14} aria-hidden="true" />
              {t("setup.chatWithUs", "Chat with us")}
            </a>
          )}
          <button type="button" className="pre-app-support__btn" onClick={() => setOpen(true)} title={t("setup.allTheWaysToReachUs", "All the ways to reach us")}>
            <HelpCircle size={14} aria-hidden="true" />
            {chat ? t("setup.more", "More") : t("setup.getHelp", "Get help")}
          </button>
        </div>
      </aside>
      {open && <SupportDialog content={support} onClose={() => setOpen(false)} />}
    </>
  );
}
