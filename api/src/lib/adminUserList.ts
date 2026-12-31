/**
 * adminUserList.ts — the data behind Admin > Users, in two parts so the page can show people at once.
 *
 *   loadAdminUserBasics    who they are, plan, billing, credits, devices (quick)
 *   loadAdminUserActivity  scores, last used, last opened, retention (reads the activity history)
 */
import type { Db } from "mongodb";
import { calculateBulkCredits } from "@/lib/credits";
import { checkAndApplyScheduledDowngrade } from "@/lib/scheduledDowngrade";
import { getEffectivePlan } from "@/lib/trial";
import { loadUserEngagement, scoreUserEngagement, presentsOf } from "@/lib/userEngagement";
import { loadActivityHistory } from "@/lib/userActivityHistory";
import { classifyRetention } from "@/lib/userRetention";
import { hasFutureDate } from "@/lib/adminSegments";
import { GROWTH_REACTIVATION_CAMPAIGN_KEY } from "@/lib/reactivationAudience";

export async function loadAdminUserBasics(db: Db) {
  let users = await db
    .collection("users")
    .find({ status: { $ne: "deleted" } }, {
      projection: {
        password: 0,
      },
    })
    .sort({ createdAt: -1 })
    .toArray();

  users = await Promise.all(
    users.map((u) => {
      const scheduledAt =
        u.scheduledDowngradeAt ||
        (u.adminManagedSubscription?.active ? u.adminManagedSubscription.expiresAt : null);
      const scheduledMs = scheduledAt ? new Date(String(scheduledAt)).getTime() : NaN;
      if ((u.plan || "free") !== "free" && Number.isFinite(scheduledMs) && scheduledMs <= Date.now()) {
        return checkAndApplyScheduledDowngrade(u._id.toString(), u);
      }
      return u;
    }),
  );

  const userIds = users.map((u) => u._id.toString());
  const userObjectIds = users.map((u) => u._id);

  const reactivationOfferMap = new Map<string, {
    status: string;
    offeredAt: string | null;
    grantedAt: string | null;
    expiresAt: string | null;
  }>();
  // Query device counts and app versions per user
  const deviceCountMap = new Map<string, number>();
  const deviceAppMap = new Map<string, {
    appVersion: string;
    appPlatform: string;
    appVersions: string[];
    appPlatforms: string[];
  }>();
  // Query usage per user from user_usage collection
  const usageMap = new Map<string, { bibleSearches: number; songsCreated: number; mediaUploaded: number; transcriptCount: number; aiHoursUsed: number }>();
  // Query transcription balances
  const transcriptionBalanceMap = new Map<
    string,
    {
      includedSeconds: number;
      purchasedSeconds: number;
      totalAvailableSeconds: number;
      includedHours: number;
      purchasedHours: number;
      totalAvailableHours: number;
      totalAvailableCredits: number;
    }
  >();
  // Query subscriptions to get real billing cycles & statuses
  const subscriptionMap = new Map<string, {
    plan: string;
    billingCycle: string;
    status: string;
    currentPeriodEnd: string | null;
    gracePeriodEndsAt: string | null;
  }>();
  let subs: any[] = [];
  const loadOffers = async () => {
    try {
      const offers = await db.collection("reactivation_offers")
        .find(
          { campaignKey: GROWTH_REACTIVATION_CAMPAIGN_KEY, userId: { $in: userIds } },
          { projection: { userId: 1, status: 1, offeredAt: 1, grantedAt: 1, expiresAt: 1 } },
        )
        .toArray();
      for (const offer of offers) {
        reactivationOfferMap.set(String(offer.userId), {
          status: String(offer.status || "available"),
          offeredAt: offer.offeredAt?.toISOString?.() || offer.offeredAt || null,
          grantedAt: offer.grantedAt?.toISOString?.() || offer.grantedAt || null,
          expiresAt: offer.expiresAt?.toISOString?.() || offer.expiresAt || null,
        });
      }
    } catch (err) {
      console.warn("Could not query reactivation offers:", err);
    }
  };

  const loadDevices = async () => {
    try {
      const deviceAgg = await db
        .collection("devices")
        .aggregate<{
          _id: string;
          count: number;
          latestVersion?: string | null;
          latestPlatform?: string | null;
          versions?: Array<string | null>;
          platforms?: Array<string | null>;
        }>([
          { $match: { userId: { $in: userIds }, $or: [{ status: "active" }, { status: { $exists: false } }] } },
          { $sort: { lastSeen: -1 } },
          {
            $group: {
              _id: "$userId",
              count: { $sum: 1 },
              latestVersion: { $first: "$appVersion" },
              latestPlatform: { $first: "$appPlatform" },
              versions: { $addToSet: "$appVersion" },
              platforms: { $addToSet: "$appPlatform" },
            },
          },
        ])
        .toArray();
      for (const d of deviceAgg) {
        if (d._id) {
          const clean = (list?: Array<string | null>) =>
            Array.from(new Set((list || []).map((v) => String(v || "").trim()).filter(Boolean)));
          deviceAppMap.set(String(d._id), {
            appVersion: String(d.latestVersion || "").trim(),
            appPlatform: String(d.latestPlatform || "").trim(),
            appVersions: clean(d.versions),
            appPlatforms: clean(d.platforms),
          });
          deviceCountMap.set(String(d._id), d.count);
        }
      }
    } catch (err) {
      console.warn("Could not aggregate devices:", err);
    }
  };

  const loadUsage = async () => {
    try {
      const usageDocs = await db
        .collection("user_usage")
        .find({
          $or: [
            { userId: { $in: userIds } },
            { userId: { $in: userObjectIds } },
          ],
        })
        .toArray();
      for (const u of usageDocs) {
        const uid = String(u.userId);
        usageMap.set(uid, {
          bibleSearches: (u.bibleSearches || 0) + (u.bibleSearchVersions || 0),
          songsCreated: u.songs || 0,
          mediaUploaded: (u.images || 0) + (u.videos || 0),
          transcriptCount: u.transcripts || 0,
          aiHoursUsed: u.aiHoursUsed || 0,
        });
      }
    } catch (err) {
      console.warn("Could not query user_usage:", err);
    }
  };

  const loadTranscription = async () => {
    try {
      const transDocs = await db.collection("transcription_balances").find({ userId: { $in: userIds } }).toArray();
      for (const tb of transDocs) {
        const inc = tb.includedSeconds || 0;
        const pur = tb.purchasedSeconds || 0;
        const tot = inc + pur;
        transcriptionBalanceMap.set(tb.userId, {
          includedSeconds: inc,
          purchasedSeconds: pur,
          totalAvailableSeconds: tot,
          includedHours: Math.round((inc / 3600) * 10) / 10,
          purchasedHours: Math.round((pur / 3600) * 10) / 10,
          totalAvailableHours: Math.round((tot / 3600) * 10) / 10,
          totalAvailableCredits: Math.round(tot / 60),
        });
      }
    } catch (err) {
      console.warn("Could not query transcription_balances:", err);
    }
  };

  const loadSubscriptions = async () => {
    try {
      subs = await db
        .collection("subscriptions")
        .find({ userId: { $in: userIds } })
        .sort({ createdAt: -1 })
        .toArray();
      for (const s of subs) {
        const uid = String(s.userId);
        if (!subscriptionMap.has(uid)) {
          subscriptionMap.set(uid, {
            plan: s.plan || "free",
            billingCycle: s.billingCycle || "monthly",
            status: s.status || "active",
            currentPeriodEnd: s.currentPeriodEnd || null,
            gracePeriodEndsAt: s.gracePeriodEndsAt || null,
          });
        }
      }
    } catch (err) {
      console.warn("Could not query subscriptions:", err);
    }
  };

  const [creditBalances] = await Promise.all([
    calculateBulkCredits(
      users.map((u) => ({
        id: u._id.toString(),
        role: u.role,
        plan: u.plan,
        trial: u.trial,
        ambassador: u.ambassador,
        adminTemporaryPlan: u.adminTemporaryPlan,
        adminManagedSubscription: u.adminManagedSubscription,
        subscriptionExpiresAt: u.subscriptionExpiresAt,
      })),
    ),
    loadOffers(),
    loadDevices(),
    loadUsage(),
    loadTranscription(),
    loadSubscriptions(),
  ]);

  // Customer segment per user, same rules as adminSegments (same rows as above).
  const payingIds = new Set<string>();
  const grantedSubIds = new Set<string>();
  for (const s of subs) {
    if (s.status !== "active") continue;
    if (!s.plan || s.plan === "free" || !hasFutureDate(s.currentPeriodEnd)) continue;
    const uid = String(s.userId);
    if (s.adminManaged === true || !(Number(s.price) > 0)) grantedSubIds.add(uid);
    else payingIds.add(uid);
  }

  return users.map((u) => {
    const id = u._id.toString();
    const userSub = subscriptionMap.get(id) || null;
    const effectivePlan = getEffectivePlan(u as any);
    const billingCycle = userSub?.billingCycle || u.adminManagedSubscription?.billingCycle || (effectivePlan !== "free" ? "monthly" : null);
    const trial =
      effectivePlan === "trial"
        ? u.trial || null
        : u.trial
          ? { ...u.trial, active: false }
          : null;

    const userUsage = usageMap.get(id) || null;

    const managedLive =
      u.adminManagedSubscription?.active === true && hasFutureDate(u.adminManagedSubscription?.expiresAt);
    const isGranted =
      grantedSubIds.has(id) ||
      managedLive ||
      u.adminTemporaryPlan?.active === true ||
      u.ambassador?.active === true;
    const segment: "paying" | "granted" | "trial" | "free" = payingIds.has(id)
      ? "paying"
      : isGranted
        ? "granted"
        : effectivePlan === "trial"
          ? "trial"
          : "free";

    const effectiveExpiresAt =
      u.adminManagedSubscription?.active && u.adminManagedSubscription.expiresAt
        ? u.adminManagedSubscription.expiresAt
        : u.adminTemporaryPlan?.active && u.adminTemporaryPlan.expiresAt
          ? u.adminTemporaryPlan.expiresAt
          : effectivePlan === "trial" && (trial?.expiresAt || trial?.endsAt)
            ? (trial.expiresAt || trial.endsAt)
            : (effectivePlan !== "free" && u.subscriptionExpiresAt)
              ? u.subscriptionExpiresAt
              : u.scheduledDowngradeAt || null;

    return {
      id,
      name: u.name || "",
      email: u.email || "",
      phone: u.phone || u.phoneNumber || "",
      avatar: u.avatar || "",
      churchName: u.churchName || "",
      churchRole: u.churchRole || u.roleInChurch || "",
      country: u.country || "",
      role: u.role || "user",
      accountStatus: u.isActive === false ? "suspended" : "active",
      segment,
      billingCycle,
      subscriptionStatus: userSub?.status || null,
      credits: creditBalances.get(id) ?? 0,
      transcriptionBalance: transcriptionBalanceMap.get(id) || null,
      // Display the effective entitlement, not a stale stored paid plan.
      // Active trials remain labelled Free so the existing trial badge is shown.
      plan: effectivePlan === "trial" ? "free" : effectivePlan,
      signupDate: u.createdAt?.toISOString?.() || u.createdAt || null,
      // Where they came from (ChatGPT, TikTok, a friend...). Null for accounts made before this was recorded.
      signupSource: u.signupSource || null,
      createdAt: u.createdAt?.toISOString?.() || u.createdAt || null,
      lastLogin: u.lastLogin?.toISOString?.() || u.lastLogin || null,
      appId: u.appId || "",
      // Desktop app details from the user's devices (latest device first).
      deviceCount: deviceCountMap.get(id) ?? 0,
      appVersion: deviceAppMap.get(id)?.appVersion || u.appVersion || "",
      appPlatform: deviceAppMap.get(id)?.appPlatform || u.appPlatform || "",
      appVersions: deviceAppMap.get(id)?.appVersions ?? (u.appVersion ? [String(u.appVersion)] : []),
      appPlatforms: deviceAppMap.get(id)?.appPlatforms ?? (u.appPlatform ? [String(u.appPlatform)] : []),
      trial,
      ambassador: u.ambassador || null,
      adminTemporaryPlan: u.adminTemporaryPlan || null,
      adminManagedSubscription: u.adminManagedSubscription || null,
      subscriptionExpiresAt: effectiveExpiresAt,
      scheduledDowngradeAt: u.scheduledDowngradeAt || null,
      activationMilestones: u.activationMilestones || null,
      reactivationOffer: reactivationOfferMap.get(id) || null,
      usage: userUsage,
    };
  });
}

/** Keyed by user id. Throws when a lookup fails: a missing answer must not read as "never used". */
export async function loadAdminUserActivity(db: Db) {
  const users = await db
    .collection("users")
    .find({ status: { $ne: "deleted" } }, { projection: { createdAt: 1, lastActive: 1, lastLogin: 1 } })
    .toArray();
  const userIds = users.map((u) => u._id.toString());
  const userObjectIds = users.map((u) => u._id);

  // Query latest active session per user from security_sessions
  const sessionMap = new Map<string, string>();
  const deviceLastSeenMap = new Map<string, string>();
  const loadSessions = async () => {
    const latestSessions = await db
      .collection("security_sessions")
      .aggregate<{ _id: string; latestActive: string }>([
        { $match: { userId: { $in: [...userIds, ...userObjectIds] }, lastActive: { $ne: null } } },
        { $group: { _id: "$userId", latestActive: { $max: "$lastActive" } } },
      ])
      .toArray();
    for (const s of latestSessions) {
      if (s._id && s.latestActive) {
        sessionMap.set(String(s._id), String(s.latestActive));
      }
    }
  };

  const loadDeviceTimes = async () => {
    const rows = await db
      .collection("devices")
      .aggregate<{ _id: string; latestSeen?: string | Date }>([
        { $match: { userId: { $in: userIds }, $or: [{ status: "active" }, { status: { $exists: false } }] } },
        { $group: { _id: "$userId", latestSeen: { $max: "$lastSeen" } } },
      ])
      .toArray();
    for (const d of rows) {
      if (d._id && d.latestSeen) deviceLastSeenMap.set(String(d._id), new Date(d.latestSeen).toISOString());
    }
  };

  const [history, engagementMap] = await Promise.all([
    loadActivityHistory(db, userIds),
    // Real usage in the last 24h / 7 days / 30 days (drives the activity scores).
    loadUserEngagement(db, userIds),
    loadSessions(),
    loadDeviceTimes(),
  ]);

  return Object.fromEntries(users.map((u) => {
    const id = u._id.toString();
    const timestamps = [u.lastActive, u.lastLogin, sessionMap.get(id), deviceLastSeenMap.get(id), history.lastSeen.get(id)]
      .map((t) => (t ? new Date(t).getTime() : NaN))
      .filter((n) => Number.isFinite(n) && n > 0);
    const engagement = engagementMap.get(id);
    const activity = engagement ? scoreUserEngagement(engagement) : null;
    const realUse = history.realUse.get(id);
    const retention = classifyRetention({
      createdAt: u.createdAt,
      lastUseAt: realUse?.lastUseAt,
      firstUseAt: realUse?.firstUseAt,
    });

    return [id, {
      // "Last opened": any sign of life — app launch, sign-in, update check, device ping or any event.
      // It says the app is installed and running, not that the church used it.
      lastOpened: timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null,
      // "Last used": the last time they presented, searched, imported, uploaded or used voice.
      lastUsed: retention.lastUseAt,
      // Active means real use in the last 30 days; opening the app alone does not count.
      isActive: retention.lastUseAt
        ? new Date(retention.lastUseAt).getTime() > Date.now() - 30 * 24 * 60 * 60 * 1000
        : false,
      activityScore: activity
        ? {
          score: activity.score,
          grade: activity.grade,
          color: activity.color,
          badgeBg: activity.badgeBg,
          barColor: activity.barColor,
          daily: activity.daily,
          weekly: activity.weekly,
          monthly: activity.monthly,
          method: activity.method,
        }
        : null,
      retention,
      overall: history.overall.get(id) ?? null,
      engagement30d: engagement
        ? {
          activeDays: engagement.month.activeDays,
          presented: presentsOf(engagement.month),
          multistreamSeconds: engagement.month.multistreamSeconds,
        }
        : null,
    }];
  }));
}
