/**
 * When to warn that a paid plan is about to expire. The warning is a yellow bar at the top of the dashboard.
 *
 * Stages (days left, counted up to the end date): 14 (8 to 14 days), 7 (4 to 7), 3 (2 to 3) and 1 (today or
 * tomorrow). The count in the message ticks down every day; the stage only decides how urgent it looks and
 * whether it can be dismissed.
 */
import type { Translate } from "@/i18n/translate";

export type ExpiryStage = 14 | 7 | 3 | 1;

export interface PlanExpiryWarning {
  stage: ExpiryStage;
  /** Whole days left, rounded up (1 means it ends within the next 24 hours). */
  daysLeft: number;
  /** True when the plan ends on today's calendar date. */
  endsToday: boolean;
  expiresAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** The first warning is this many days ahead. */
export const WARN_FROM_DAYS = 14;

export function stageForDaysLeft(daysLeft: number): ExpiryStage | null {
  if (daysLeft < 1 || daysLeft > WARN_FROM_DAYS) return null;
  if (daysLeft <= 1) return 1;
  if (daysLeft <= 3) return 3;
  if (daysLeft <= 7) return 7;
  return 14;
}

export function getPlanExpiryWarning(expiresAt: Date | string | null | undefined, now: Date = new Date()): PlanExpiryWarning | null {
  if (!expiresAt) return null;
  const end = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (!Number.isFinite(end.getTime())) return null;
  const msLeft = end.getTime() - now.getTime();
  if (msLeft <= 0) return null;
  const daysLeft = Math.ceil(msLeft / DAY_MS);
  const stage = stageForDaysLeft(daysLeft);
  if (!stage) return null;
  const endsToday =
    end.getFullYear() === now.getFullYear() && end.getMonth() === now.getMonth() && end.getDate() === now.getDate();
  return { stage, daysLeft, endsToday, expiresAt: end };
}

/** The sentence shown in the bar, e.g. "Your Growth plan expires in 7 days (Dec 24)." */
export function expiryMessage(say: Translate, plan: string, warning: Pick<PlanExpiryWarning, "daysLeft" | "endsToday" | "stage">, dateLabel: string): string {
  if (warning.stage === 1) {
    return warning.endsToday ? say("ui.planExpiresToday", { plan }) : say("ui.planExpiresTomorrow", { plan, date: dateLabel });
  }
  return say("ui.planExpiresInDays", { plan, count: warning.daysLeft, date: dateLabel });
}
