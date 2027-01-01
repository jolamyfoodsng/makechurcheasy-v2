/**
 * VerificationLockScreen.tsx — Full lock screen for locked tier
 *
 * Shown when offline for 28+ days (locked tier).
 * No dismiss — user MUST verify to continue.
 */

import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useState, useCallback } from "react";
import { retryVerification } from "../services/internetVerificationService";
import Icon from "./Icon";

interface Props {
  daysOffline: number;
}

type VerifyStatus = "idle" | "verifying" | "error";

export default function VerificationLockScreen({ daysOffline }: Props) {
  const { t: tr } = useTranslation();
  const [status, setStatus] = useState<VerifyStatus>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleVerify = useCallback(async () => {
    setStatus("verifying");
    setErrorMsg(null);
    try {
      const success = await retryVerification();
      if (success) {
        // The VerificationGate will detect the tier change and unmount this
        setStatus("idle");
      } else {
        setStatus("error");
        setErrorMsg(i18n.t("ui.verificationFailedPleaseCheckYourInternetConnection"));
      }
    } catch {
      setStatus("error");
      setErrorMsg(i18n.t("ui.verificationFailedPleaseTryAgainLater"));
    }
  }, []);

  return (
    <div className="verification-overlay verification-overlay--locked">
      <div className="verification-lock">
        {/* Lock icon */}
        <div className="verification-lock__icon">
          <Icon name="lock" size={32} />
        </div>

        {/* Title */}
        <h1 className="verification-lock__title">{tr("ui.accountVerificationRequired")}</h1>
        <p className="verification-lock__subtitle">
          {tr("ui.deviceOfflineDays", { count: daysOffline })}.
        </p>

        {/* Message */}
        <p className="verification-lock__message">
          {tr("ui.makechurcheazyRequiresPeriodicInternetVerificationToEnsure")}
        </p>

        {/* Error */}
        {status === "error" && errorMsg && (
          <div className="verification-lock__error">
            <Icon name="error_outline" size={14} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Verify button */}
        <button
          type="button"
          className="verification-lock__btn"
          onClick={handleVerify}
          disabled={status === "verifying"}
         title={tr("ui.sync")}>
          {status === "verifying" ? (
            <>
              <Icon name="sync" size={16} className="verification-lock__icon--spin" />
              {tr("ui.verifying")}
            </>
          ) : (
            <>
              <Icon name="wifi" size={16} />
              {tr("ui.verifyAccount")}
            </>
          )}
        </button>

        <p className="verification-lock__help">
          {tr("ui.connectToTheInternetThenClickVerify")}
        </p>
      </div>
    </div>
  );
}
