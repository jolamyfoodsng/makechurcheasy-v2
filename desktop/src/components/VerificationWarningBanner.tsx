/**
 * VerificationWarningBanner.tsx — Non-blocking floating warning banner
 *
 * Shown when offline for 14-21 days (warning tier).
 * Dismissible — user can continue using the app.
 * Re-appears on next launch if still not verified.
 */

import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useState, useCallback, useEffect, useRef } from "react";
import { retryVerification, dismissWarningBanner, isWarningBannerDismissed } from "../services/internetVerificationService";
import Icon from "./Icon";

interface Props {
  daysOffline: number;
  daysUntilNextTier: number | null;
}

export default function VerificationWarningBanner({ daysOffline, daysUntilNextTier }: Props) {
  const { t: tr } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (isWarningBannerDismissed()) return;
    animFrameRef.current = requestAnimationFrame(() => setVisible(true));
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    dismissWarningBanner();
  }, []);

  const handleRetry = useCallback(async () => {
    setVerifying(true);
    setError(null);
    try {
      const success = await retryVerification();
      if (success) {
        setVisible(false);
      } else {
        setError(tr("ui.verificationFailedPleaseCheckYourInternetConnection"));
      }
    } catch {
      setError(tr("ui.verificationFailedPleaseTryAgainLater"));
    } finally {
      setVerifying(false);
    }
  }, []);

  if (!visible) return null;

  const urgencyMessage = daysUntilNextTier !== null && daysUntilNextTier <= 7
    ? tr("ui.accessRestrictedInDays", { count: daysUntilNextTier })
    : i18n.t("ui.connectToTheInternetToVerifyYour");

  return (
    <div className="verification-banner verification-banner--visible">
      <div className="verification-banner__card">
        <button
          type="button"
          className="verification-banner__close"
          onClick={handleDismiss}
          aria-label={tr("ui.dismissVerificationWarning")}
          title={tr("ui.dismiss")}
        >
          <Icon name="close" size={14} />
        </button>

        <div className="verification-banner__header">
          <Icon name="wifi_off" size={16} className="verification-banner__icon" />
          <span className="verification-banner__title">{tr("ui.internetVerificationNeeded")}</span>
        </div>

        <div className="verification-banner__body">
          <p className="verification-banner__message">
            {tr("ui.deviceOfflineDays", { count: daysOffline })}.
            {" "}{urgencyMessage}
          </p>

          {error && (
            <div className="verification-banner__error">
              <Icon name="error_outline" size={12} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="verification-banner__actions">
          <button
            type="button"
            className="verification-banner__btn verification-banner__btn--dismiss"
            onClick={handleDismiss}
           title={tr("ui.dismiss")}>
            {tr("ui.dismiss")}
          </button>
          <button
            type="button"
            className="verification-banner__btn verification-banner__btn--retry"
            onClick={handleRetry}
            disabled={verifying}
           title={verifying ? tr("ui.verifying") : tr("ui.verifyNow")}>
            {verifying ? tr("ui.verifying") : tr("ui.verifyNow")}
          </button>
        </div>
      </div>
    </div>
  );
}
