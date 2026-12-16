/**
 * One definition of "who are our users" for every admin screen, so the Overview
 * and Analytics pages can never disagree.
 *
 * Every non-deleted user falls in exactly one group:
 *  - paying:  a real subscription with time left that nobody gave them
 *  - granted: a paid plan given by an admin or the ambassador programme
 *  - trial:   on a free trial that has not ended
 *  - free:    everyone else
 * so paying + granted + trial + free always equals the total.
 */
import { ObjectId, type Db } from "mongodb";
import { COLLECTIONS } from "@/lib/db";

export function hasFutureDate(value?: string | Date | null): boolean {
  if (!value) return false;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) && ms > Date.now();
}

/** Church names differ only by case and spacing in practice ("Grace Church", "grace  church "). */
export function churchKey(name: unknown): string {
  return typeof name === "string" ? name.trim().replace(/\s+/g, " ").toLowerCase() : "";
}

const COUNTRY_ALIASES: Record<string, string> = {
  ghana: "GH",
  nigeria: "NG",
  "united arab emirates": "AE",
  uae: "AE",
  "united kingdom": "GB",
  uk: "GB",
  "united states": "US",
  "united states of america": "US",
  usa: "US",
};

export async function buildCountryAliases(db: Db): Promise<Map<string, string>> {
  const aliases = new Map<string, string>();
  for (const [name, code] of Object.entries(COUNTRY_ALIASES)) {
    aliases.set(name, code);
    aliases.set(code, code);
  }
  try {
    const countries = await db
      .collection(COLLECTIONS.COUNTRIES)
      .find({}, { projection: { iso2: 1, iso3: 1, name: 1 } })
      .toArray();
    for (const country of countries) {
      const iso2 = typeof country.iso2 === "string" ? country.iso2.trim().toUpperCase() : "";
      if (!/^[A-Z]{2}$/.test(iso2)) continue;
      aliases.set(iso2, iso2);
      const iso3 = typeof country.iso3 === "string" ? country.iso3.trim().toUpperCase() : "";
      if (/^[A-Z]{3}$/.test(iso3)) aliases.set(iso3, iso2);
      const name = typeof country.name === "string" ? country.name.trim().toLowerCase().replace(/\s+/g, " ") : "";
      if (name) aliases.set(name, iso2);
    }
  } catch {
    // The countries collection is optional.
  }
  return aliases;
}

export function normalizeCountryForCounting(value: unknown, aliases: Map<string, string>): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^[a-z]{2}$/i.test(trimmed)) return trimmed.toUpperCase();
  const key = trimmed.toLowerCase().replace(/\s+/g, " ");
  return aliases.get(key) || aliases.get(trimmed.toUpperCase()) || trimmed.toUpperCase();
}

export interface CustomerSegments {
  paying: number;
  granted: number;
  trial: number;
  free: number;
  /** Paying customers by plan tier, from their subscription (not the user's plan field, which can be stale). */
  payingByTier: Record<string, number>;
}

const toObjectIds = (ids: Iterable<string>) =>
  [...ids].filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));

export async function getCustomerSegments(db: Db, paidTiers: string[], now = new Date()): Promise<CustomerSegments> {
  const usersCol = db.collection("users");
  const subscriptions = await db
    .collection(COLLECTIONS.SUBSCRIPTIONS)
    .find({ status: "active", plan: { $in: paidTiers } })
    .toArray();

  const payingUserIds = new Set<string>();
  const grantedUserIds = new Set<string>();
  const tierByUser = new Map<string, string>();

  for (const subscription of subscriptions) {
    if (!hasFutureDate(subscription.currentPeriodEnd)) continue;
    if (!subscription.userId) continue;
    const id = String(subscription.userId);
    if (subscription.adminManaged === true || !(Number(subscription.price) > 0)) {
      grantedUserIds.add(id);
    } else {
      payingUserIds.add(id);
      tierByUser.set(id, String(subscription.plan));
    }
  }

  const grantedUsers = await usersCol
    .find(
      {
        status: { $ne: "deleted" },
        $or: [
          { "adminManagedSubscription.active": true, "adminManagedSubscription.plan": { $in: paidTiers } },
          { "adminTemporaryPlan.active": true },
          { "ambassador.active": true },
        ],
      },
      { projection: { adminManagedSubscription: 1, adminTemporaryPlan: 1, ambassador: 1 } },
    )
    .toArray();
  for (const user of grantedUsers) {
    const userId = user._id?.toString?.() || "";
    if (!userId) continue;
    const managed = user.adminManagedSubscription || {};
    const managedLive = managed.active === true && hasFutureDate(managed.expiresAt);
    if (managedLive || user.adminTemporaryPlan?.active === true || user.ambassador?.active === true) {
      grantedUserIds.add(userId);
    }
  }
  // Someone who really pays is a customer, whatever else is on their account.
  for (const id of payingUserIds) grantedUserIds.delete(id);

  const trialRows = await db
    .collection("trials")
    .distinct("userId", { status: "active", endsAt: { $gt: now.toISOString() } });
  const trialUserIds = new Set<string>(trialRows.map((id) => String(id)));
  for (const id of [...payingUserIds, ...grantedUserIds]) trialUserIds.delete(id);

  const live = { status: { $ne: "deleted" } };
  const payingOids = toObjectIds(payingUserIds);
  const grantedOids = toObjectIds(grantedUserIds);
  const trialOids = toObjectIds(trialUserIds);

  const [paying, granted, trial, free, payingDocs] = await Promise.all([
    usersCol.countDocuments({ _id: { $in: payingOids }, ...live }),
    usersCol.countDocuments({ _id: { $in: grantedOids }, ...live }),
    usersCol.countDocuments({ _id: { $in: trialOids }, ...live }),
    usersCol.countDocuments({ _id: { $nin: [...payingOids, ...grantedOids, ...trialOids] }, ...live }),
    usersCol.find({ _id: { $in: payingOids }, ...live }, { projection: { _id: 1 } }).toArray(),
  ]);

  const payingByTier: Record<string, number> = {};
  for (const doc of payingDocs) {
    const tier = tierByUser.get(String(doc._id));
    if (tier) payingByTier[tier] = (payingByTier[tier] || 0) + 1;
  }
  return { paying, granted, trial, free, payingByTier };
}
