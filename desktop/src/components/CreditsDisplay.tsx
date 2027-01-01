/**
 * CreditsDisplay — Reusable inline badge showing the user's credit balance.
 *
 * When a userId is provided, refreshes on mount, on visibility restore,
 * and on a low-frequency background interval. Local credit mutations still
 * update immediately through the shared event bus.
 */

import { useTranslation } from "react-i18next";
import { Zap, CloudOff } from "./icons/NativeIcons";
import { useEffect, useRef, useState } from "react";
import {
  getCreditsBalance,
  onCreditChange,
  syncCreditsWithBackend,
  getPendingCount,
  getOfflineCreditBalance,
  getTRANSCRIPTION_CREDITS_PER_MINUTE,
} from "../services/credits";
import { getDashboardUrl, openExternalUrl } from "../services/subscriptionNavigation";
import { creditsToMinutes, formatAiTime } from "../utils/aiTime";
import "./CreditsDisplay.css";

interface CreditsDisplayProps {
  /** Force a re-render when external state changes (e.g. after deduction). */
  refreshKey?: number;
  /** User ID for backend sync. When provided, enables authenticated refreshes. */
  userId?: string;
  /** Credits being consumed right now (e.g. during a live session). Subtracted from displayed balance. */
  sessionCreditsUsed?: number;
}

const BACKGROUND_REFRESH_MS = 10 * 60 * 1000;
/** Time left at which the badge turns into a warning. */
const LOW_MINUTES = 10;

function PendingBadge({ count }: { count: number }) {
  const { t: tr } = useTranslation();
  if (count <= 0) return null;
  return (
    <span className="credits-pill__pending" title={tr("ui.theseWillBeCountedWhenYouAre")}>
      <CloudOff size={12} aria-hidden="true" />
      {count} {tr("ui.waitingToSync")}
    </span>
  );
}

export default function CreditsDisplay({ refreshKey, userId, sessionCreditsUsed = 0 }: CreditsDisplayProps) {
  const { t: tr } = useTranslation();
  const [balance, setBalance] = useState<number>(0);
  const [isUnlimited, setIsUnlimited] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [synced, setSynced] = useState(false);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Generation counter: incremented on every local deduction so stale poll
  // responses (initiated before the deduction) are discarded.
  const genRef = useRef(0);

  // Sync from backend on mount, on visibility restore, and on a low-frequency timer.
  useEffect(() => {
    if (!userId) return;

    let cancelled = false;

    async function sync(force = false) {
      const genBefore = genRef.current;
      const result = await syncCreditsWithBackend({ force });
      // If a deduction happened while the fetch was in flight, discard
      // the stale response — the deduction already set the correct balance.
      if (!cancelled && genBefore === genRef.current) {
        if (result === null) {
          setSynced(false);
        } else if (result === -1) {
          setIsUnlimited(true);
          setSynced(true);
        } else if (result >= 0) {
          setIsUnlimited(false);
          setBalance(result);
          setSynced(true);
        }
      }
      // Refresh pending count — sync may have flushed offline queue
      setPendingCount(getPendingCount());
    }

    // Initial sync
    void sync();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void sync(true);
      }
    };

    pollingRef.current = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void sync(true);
    }, BACKGROUND_REFRESH_MS);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      if (pollingRef.current) clearInterval(pollingRef.current);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [userId]);

  // Also update when refreshKey changes (local deduction)
  useEffect(() => {
    setBalance(getCreditsBalance());
    setPendingCount(getPendingCount());
  }, [refreshKey]);

  // Live-update when credits change anywhere in the app
  useEffect(() => {
    const unsub = onCreditChange((newBalance) => {
      genRef.current += 1;
      if (newBalance === -1) {
        setIsUnlimited(true);
      } else {
        setIsUnlimited(false);
        setBalance(newBalance);
      }
      setPendingCount(getPendingCount());
    });
    return unsub;
  }, []);

  // The price of a minute is set by the plan, so ask rather than assume.
  const [perMinute, setPerMinute] = useState(1);
  useEffect(() => {
    let cancelled = false;
    getTRANSCRIPTION_CREDITS_PER_MINUTE()
      .then((cost) => { if (!cancelled) setPerMinute(cost); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  if (isUnlimited) {
    return (
      <div className="credits-pill" title={tr("ui.yourPlanIncludesUnlimitedVerseAiTime")}>
        <Zap size={14} aria-hidden="true" />
        <span>{tr("ui.unlimitedCredits")}</span>
        <PendingBadge count={pendingCount} />
      </div>
    );
  }

  const credits = Math.max(0, getOfflineCreditBalance(balance) - sessionCreditsUsed);
  const minutes = creditsToMinutes(credits, perMinute);
  const loading = !synced && Boolean(userId);
  const empty = !loading && credits <= 0;
  const low = !loading && !empty && minutes <= LOW_MINUTES;

  return (
    <div
      className={`credits-pill${empty ? " credits-pill--empty" : low ? " credits-pill--low" : ""}`}
      title={tr("ui.aboutOfVerseAiTimeLeft", { value: formatAiTime(minutes) })}
    >
      <Zap size={14} aria-hidden="true" />
      <span role={low || empty ? "status" : undefined}>
        {loading
          ? tr("ui.checkingCredits")
          : empty
            ? tr("ui.noCreditsLeft")
            : low
              ? tr("ui.aboutLeft", { value: formatAiTime(minutes) })
              : tr("ui.creditsCount", { number: credits })}
      </span>
      <PendingBadge count={pendingCount} />
      {(low || empty) && (
        <button type="button" className="app-btn" onClick={() => void openExternalUrl(getDashboardUrl("/credits"))}>{tr("ui.addCredits")}</button>
      )}
    </div>
  );
}
