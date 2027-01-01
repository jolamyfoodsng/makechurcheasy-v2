/**
 * VerificationModal.tsx — On-launch modal for critical tier
 *
 * Shown when offline for 21-27 days (critical tier).
 * Modal appears on launch — user can dismiss to continue,
 * but it re-appears on next launch if still not verified.
 */

import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useState, useCallback } from "react";
import { retryVerification } from "../services/internetVerificationService";
import Icon from "./Icon";

interface Props {
  daysOffline: number;
  daysUntilNextTier: number | null;
  onDismiss: () => void;
}

type VerifyStatus = "idle" | "verifying" | "success" | "error";

export default function VerificationModal({ daysOffline, daysUntilNextTier, onDismiss }: Props) {
  const { t: tr } = useTranslation();
  const [status, setStatus] = useState<VerifyStatus>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleVerify = useCallback(async () => {
    setStatus("verifying");
    setErrorMsg(null);
    try {
      const success = await retryVerification();
      if (success) {
        setStatus("success");
        setTimeout(() => onDismiss(), 1200);
      } else {
        setStatus("error");
        setErrorMsg(i18n.t("ui.verificationFailedPleaseCheckYourInternetConnection2"));
      }
    } catch {
      setStatus("error");
      setErrorMsg(i18n.t("ui.verificationFailedPleaseTryAgainLater"));
    }
  }, [onDismiss]);

  const handleRetry = useCallback(() => {
    setStatus("idle");
    setErrorMsg(null);
  }, []);

  const lockWarning = daysUntilNextTier !== null
    ? tr("ui.accessRestrictedInDays", { count: daysUntilNextTier })
    : i18n.t("ui.pleaseVerifyYourAccountToContinueUsing");

  return (
    <div className="verification-overlay">
      <div className="verification-modal">
        {/* Banner */}
        <div className="verification-modal__banner">
          <Icon name="wifi_off" size={14} />
          <span>{tr("ui.verificationRequired")}</span>
        </div>

        {/* Header */}
        <div className="verification-modal__header">
          <Icon name="verified_user" size={24} />
          <div>
            <h2 className="verification-modal__title">{tr("ui.accountVerificationNeeded")}</h2>
            <p className="verification-modal__subtitle">
              {tr("ui.deviceOfflineDays", { count: daysOffline })}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="verification-modal__body">
          <p className="verification-modal__message">
            {tr("ui.makechurcheazyNeedsToVerifyYourAccountPeriodically")}
          </p>

          <div className="verification-modal__warning">
            <Icon name="schedule" size={14} />
            <span>{lockWarning}</span>
          </div>

          {status === "success" && (
            <div className="verification-modal__success">
              <Icon name="check_circle" size={14} />
              <span>{tr("ui.accountVerifiedSuccessfully")}</span>
            </div>
          )}

          {status === "error" && errorMsg && (
            <div className="verification-modal__error">
              <Icon name="error_outline" size={14} />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="verification-modal__actions">
          {status !== "success" && (
            <button
              type="button"
              className="verification-modal__btn verification-modal__btn--secondary"
              onClick={onDismiss}
             title={tr("ui.continue")}>
              {tr("ui.continueOffline")}
            </button>
          )}

          {status === "idle" || status === "error" ? (
            <button
              type="button"
              className="verification-modal__btn verification-modal__btn--primary"
              onClick={status === "error" ? handleRetry : handleVerify}
             title={tr("ui.verifyNow")}>
              <Icon name={status === "error" ? "refresh" : "wifi"} size={14} />
              {status === "error" ? tr("ui.tryAgain2") : tr("ui.verifyNow")}
            </button>
          ) : status === "verifying" ? (
            <button
              type="button"
              className="verification-modal__btn verification-modal__btn--primary"
              disabled
             title={tr("ui.sync")}>
              <Icon name="sync" size={14} className="verification-modal__icon--spin" />
              {tr("ui.verifying")}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
