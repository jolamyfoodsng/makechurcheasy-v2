/**
 * WatchTutorialButton — "Watch tutorial" at the top right of a page. Opens the page's video in
 * the browser. Draws nothing when the admin switched the page off or gave it no link.
 */
import { useTranslation } from "react-i18next";
import { openExternalUrl } from "../services/subscriptionNavigation";
import { useTutorialLink } from "../services/tutorialButtons";
import type { TutorialPageKey } from "../services/tutorialPages";
import { ArrowUpRight } from "./icons/NativeIcons";
import "./WatchTutorialButton.css";

interface Props {
  page: TutorialPageKey;
  /** "compact" is as tall as toolbar buttons. "tight" also drops the words in narrow windows. */
  size?: "compact" | "tight";
}

/** The YouTube mark, in its own colours. */
function YouTubeMark() {
  return (
    <svg className="watch-tutorial__mark" viewBox="0 0 28 20" aria-hidden="true">
      <rect width="28" height="20" rx="5" fill="#FF0000" />
      <path d="M11 5.5v9l8-4.5z" fill="#FFFFFF" />
    </svg>
  );
}

export default function WatchTutorialButton({ page, size }: Props) {
  const { t } = useTranslation();
  const link = useTutorialLink(page);
  if (!link) return null;
  const label = t("tutorial.watch", "Watch tutorial");
  return (
    <button
      type="button"
      className={`watch-tutorial${size ? " watch-tutorial--compact" : ""}${size === "tight" ? " watch-tutorial--tight" : ""}`}
      onClick={() => void openExternalUrl(link)}
      aria-label={label}
      title={`${label}. ${t("tutorial.opensInBrowser", "Opens in your browser")}`}
    >
      <YouTubeMark />
      <span className="watch-tutorial__label">{label}</span>
      <ArrowUpRight className="watch-tutorial__arrow" size={16} aria-hidden="true" />
    </button>
  );
}
