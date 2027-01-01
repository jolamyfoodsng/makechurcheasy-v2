/**
 * SupportDialog.tsx — the Support window (sidebar → Support).
 *
 * Every word, link and number comes from Admin → Settings → Controls (useAdminControls().support,
 * see services/supportContent.ts): the title, the live-support line, the contact channels in the
 * admin's order with the main one as the large button, and the Sunday emergency hotline.
 * Built on the shared ModalDialog; styles in supportDialog.css (theme tokens only).
 */
import { knownText } from "../i18n/knownText";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import type { ReactNode } from "react";
import ModalDialog from "./ModalDialog";
import { ExternalLink, Globe, Headphones, Mail, MessageCircle, Phone, Send, Video } from "./icons/NativeIcons";
import { whatsappChatLink, type SupportChannel, type SupportChannelKind, type SupportContent } from "../services/supportContent";
import "./supportDialog.css";

const CHANNEL_ICONS: Record<SupportChannelKind, (size: number) => ReactNode> = {
  whatsapp: (size) => <MessageCircle size={size} />,
  telegram: (size) => <Send size={size} />,
  email: (size) => <Mail size={size} />,
  phone: (size) => <Phone size={size} />,
  youtube: (size) => <Video size={size} />,
  website: (size) => <Globe size={size} />,
};

/** The big card's heading: what kind of support it is. */
const CHANNEL_HEADINGS: Record<SupportChannelKind, string> = {
  get whatsapp() { return i18n.t("ui.whatsappSupport"); },
  get telegram() { return i18n.t("ui.telegramSupport"); },
  get email() { return i18n.t("ui.emailSupport"); },
  get phone() { return i18n.t("ui.phoneSupport"); },
  get youtube() { return i18n.t("ui.helpVideos"); },
  get website() { return i18n.t("ui.supportWebsite"); },
};

/** The link a channel opens: a web address, mailto: or tel:. */
export function supportChannelHref(channel: Pick<SupportChannel, "kind" | "value">): string {
  if (channel.kind === "email") return `mailto:${channel.value}`;
  if (channel.kind === "phone") return `tel:${channel.value.replace(/[^\d+]/g, "")}`;
  return channel.value;
}

/** Channels that can be shown: switched on and with a link or number. */
export function visibleSupportChannels(content: SupportContent): { primary: SupportChannel | null; others: SupportChannel[] } {
  const shown = content.channels.filter((c) => c.enabled && c.value);
  const primary = shown.find((c) => c.id === content.primaryChannelId) ?? null;
  return { primary, others: shown.filter((c) => c !== primary) };
}

function linkProps(channel: SupportChannel) {
  const external = channel.kind !== "email" && channel.kind !== "phone";
  return {
    href: supportChannelHref(channel),
    ...(external ? { target: "_blank", rel: "noopener noreferrer" } : {}),
  };
}

/** The hotline opens a WhatsApp chat with the number (a computer can't place a phone call). */
function emergencyLink(phone: string) {
  const chat = whatsappChatLink(phone);
  return chat
    ? { href: chat, target: "_blank", rel: "noopener noreferrer", title: i18n.t("ui.chatOnWhatsapp") }
    : { href: supportChannelHref({ kind: "phone", value: phone }) };
}

export default function SupportDialog({ content, onClose }: { content: SupportContent; onClose: () => void }) {
  const { t: tr } = useTranslation();
  const { primary, others } = visibleSupportChannels(content);
  const emergency = content.emergency.enabled && content.emergency.phone ? content.emergency : null;
  const hasColumns = Boolean(primary) && others.length > 0;

  return (
    <ModalDialog
      className="support-modal"
      icon={<Headphones size={32} />}
      title={knownText(content.title)}
      width={760}
      onClose={onClose}
      actions={[]}
      extra={
        <div className="support-dialog">
          {(primary || others.length > 0) && (
            <div className={`support-grid${hasColumns ? " support-grid--two" : ""}`}>
              {primary && (
                <div className="support-primary">
                  <span className="support-primary__icon" aria-hidden="true">{CHANNEL_ICONS[primary.kind](40)}</span>
                  <h3 className="support-primary__title">{CHANNEL_HEADINGS[primary.kind]}</h3>
                  {content.status.text && (
                    <p className={`support-status${content.status.online ? " is-online" : ""}`}>
                      <span className="support-status__dot" aria-hidden="true" />
                      {knownText(content.status.text)}
                    </p>
                  )}
                  <a className="support-primary__button" {...linkProps(primary)}>
                    {primary.label}
                    <ExternalLink size={16} aria-hidden="true" />
                  </a>
                </div>
              )}

              {others.length > 0 && (
                <ul className="support-channels" aria-label={tr("ui.otherWaysToReachUs")}>
                  {others.map((channel) => (
                    <li key={channel.id}>
                      <a className="support-channel" {...linkProps(channel)}>
                        <span className="support-channel__icon" aria-hidden="true">{CHANNEL_ICONS[channel.kind](24)}</span>
                        <span className="support-channel__text">
                          <strong>{knownText(channel.label)}</strong>
                          {channel.description && <span>{knownText(channel.description)}</span>}
                        </span>
                        <ExternalLink size={16} aria-hidden="true" className="support-channel__go" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {emergency && (
            <a className="support-emergency" {...emergencyLink(emergency.phone)}>
              <span className="support-emergency__icon" aria-hidden="true"><Phone size={22} /></span>
              <span className="support-emergency__text">
                <strong>{knownText(emergency.title)}</strong>
                {emergency.description && <span>{knownText(emergency.description)}</span>}
              </span>
              <span className="support-emergency__number">
                {whatsappChatLink(emergency.phone) && <MessageCircle size={18} aria-label={tr("ui.whatsapp")} />}
                {emergency.phone}
              </span>
            </a>
          )}

          {!primary && others.length === 0 && !emergency && (
            <p className="support-empty">{tr("ui.supportContactsArenTAvailableRightNow")}</p>
          )}
        </div>
      }
    >
      {content.subtitle ? knownText(content.subtitle) : null}
    </ModalDialog>
  );
}
