/**
 * multistreamHours.ts — Extra multi-stream hours a church buys.
 *
 * Bought hours never expire and are only used after the plan's hours for the month run out.
 * One document per church in `multistream_hour_balances` (_id = userId) holds what is left.
 *
 * Plan usage is read from `multistream_sessions`, which is deleted after 90 days, so bought hours
 * cannot be worked out from history: each new stretch of streaming is charged once, as it is seen.
 */

import type { Db } from "mongodb";

const HOUR = 3600;
const BALANCES = "multistream_hour_balances";
const PURCHASES = "multistream_hour_purchases";
export const MULTISTREAM_PAYSTACK_INTENTS = "multistream_hour_paystack_intents";
export const MULTISTREAM_HOURS_PURCHASE = "multistream_hours";

/** How many packs one checkout may hold. */
export const PACK_QUANTITIES = [1, 2, 4] as const;

export interface MultistreamHoursSettings {
  enabled: boolean;
  packHours: number;
  packPriceNGN: number;
}

export interface MultistreamHourPack {
  id: string;
  hours: number;
  price: number;
  currency: string;
}

interface BalanceDoc {
  _id: string;
  purchasedSeconds: number;
  /** Month ("2026-12") and streamed seconds already accounted for. */
  monthKey: string;
  countedSeconds: number;
  references?: string[];
}

export function monthKeyOf(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/** The part of the newly streamed time that is beyond the plan's hours. */
export function secondsBeyondPlan(countedSeconds: number, usedSeconds: number, planSeconds: number): number {
  const fresh = Math.max(0, usedSeconds - countedSeconds);
  return Math.min(fresh, Math.max(0, usedSeconds - planSeconds));
}

/** Rounds up to a price people can pay: whole units for large amounts, cents for small ones. */
export function convertPackPrice(priceNGN: number, ngnPerUsd: number, currencyPerUsd: number): number {
  const raw = (priceNGN / ngnPerUsd) * currencyPerUsd;
  const step = raw >= 100 ? 1 : 0.01;
  return Number((Math.ceil(raw / step - 1e-9) * step).toFixed(2));
}

export function buildPacks(
  settings: MultistreamHoursSettings,
  currency: string,
  rates: { ngn: number | null; target: number | null },
): MultistreamHourPack[] {
  if (!settings.enabled || !(settings.packHours > 0) || !(settings.packPriceNGN > 0)) return [];
  // Without a live rate, charge the naira price rather than guess one.
  const local = currency !== "NGN" && rates.ngn && rates.target ? currency : "NGN";
  return PACK_QUANTITIES.map((quantity) => {
    const naira = settings.packPriceNGN * quantity;
    return {
      id: `x${quantity}`,
      hours: settings.packHours * quantity,
      price: local === "NGN" ? naira : convertPackPrice(naira, rates.ngn!, rates.target!),
      currency: local,
    };
  });
}

/**
 * Charge newly streamed time beyond the plan to the bought hours and return what is left.
 * Safe to call from several requests at once: only the first to see a stretch charges it.
 */
export async function settlePurchasedSeconds(
  db: Db,
  userId: string,
  usage: { monthKey: string; usedSeconds: number; planSeconds: number; chargeable: boolean },
): Promise<number> {
  const balances = db.collection<BalanceDoc>(BALANCES);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const doc = await balances.findOne({ _id: userId });
    if (!doc) return 0;
    const counted = doc.monthKey === usage.monthKey ? doc.countedSeconds : 0;
    if (doc.monthKey === usage.monthKey && usage.usedSeconds <= counted) return doc.purchasedSeconds;
    const charge = usage.chargeable ? secondsBeyondPlan(counted, usage.usedSeconds, usage.planSeconds) : 0;
    const updated = await balances.findOneAndUpdate(
      { _id: userId, monthKey: doc.monthKey, countedSeconds: doc.countedSeconds },
      [{
        $set: {
          purchasedSeconds: { $max: [0, { $subtract: ["$purchasedSeconds", charge] }] },
          monthKey: usage.monthKey,
          countedSeconds: usage.usedSeconds,
          updatedAt: "$$NOW",
        },
      }],
      { returnDocument: "after" },
    );
    if (updated) return updated.purchasedSeconds;
  }
  return (await balances.findOne({ _id: userId }))?.purchasedSeconds ?? 0;
}

/**
 * Add bought hours, once per payment reference. Time already streamed this month is marked as
 * counted first, so streaming past the plan before paying is not taken out of the new hours.
 */
export async function creditPurchasedHours(
  db: Db,
  input: {
    userId: string;
    reference: string;
    hours: number;
    amount: number;
    currency: string;
    provider: string;
    monthKey: string;
    usedSeconds: number;
  },
): Promise<{ credited: boolean }> {
  if (!(input.hours > 0) || !input.reference) throw new Error("Invalid multi-stream hours purchase");
  const balances = db.collection<BalanceDoc>(BALANCES);
  await balances.updateOne(
    { _id: input.userId },
    { $setOnInsert: { purchasedSeconds: 0, monthKey: input.monthKey, countedSeconds: input.usedSeconds, references: [] } },
    { upsert: true },
  );
  const result = await balances.updateOne(
    { _id: input.userId, references: { $ne: input.reference } },
    {
      $inc: { purchasedSeconds: Math.round(input.hours * HOUR) },
      $push: { references: input.reference },
    },
  );
  await db.collection<{ _id: string }>(PURCHASES).updateOne(
    { _id: input.reference },
    {
      $setOnInsert: {
        userId: input.userId,
        hours: input.hours,
        amount: input.amount,
        currency: input.currency,
        provider: input.provider,
        createdAt: new Date(),
      },
    },
    { upsert: true },
  );
  return { credited: result.modifiedCount === 1 };
}

export async function listHourPurchases(db: Db, userId: string) {
  const rows = await db.collection<any>(PURCHASES).find({ userId }).sort({ createdAt: -1 }).limit(10).toArray();
  return rows.map((row) => ({
    reference: String(row._id),
    hours: Number(row.hours),
    amount: Number(row.amount),
    currency: String(row.currency),
    createdAt: row.createdAt,
  }));
}
