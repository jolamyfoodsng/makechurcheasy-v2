/**
 * GET /api/admin/analytics — Business Analytics + Product Analytics.
 *
 * Business Analytics: Derived from database records (users, churches,
 *   subscriptions, ambassadors, credits, devices, transcripts, themes).
 *   Always shows data when records exist.
 *
 * Product Analytics: Derived from activity_events and daily_metrics.
 *   Shows feature usage, signup trends, and retention.
 *
 * Supports ?period=7|30|90 query param (default 30) for Product Analytics.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";
import { COLLECTIONS, getPlanConfig } from "@/lib/db";
import { getGatewayPaymentAnalytics } from "@/lib/paymentAnalytics";
import {
  buildCountryAliases,
  churchKey,
  getCustomerSegments,
  normalizeCountryForCounting,
} from "@/lib/adminSegments";

export const dynamic = "force-dynamic";

// ── Helpers ──────────────────────────────────────────────────────────────────

function coerceDateExpression(field: string) {
  return {
    $switch: {
      branches: [
        {
          case: { $eq: [{ $type: `$${field}` }, "date"] },
          then: `$${field}`,
        },
        {
          case: { $eq: [{ $type: `$${field}` }, "string"] },
          then: {
            $dateFromString: {
              dateString: `$${field}`,
              onError: null,
              onNull: null,
            },
          },
        },
      ],
      default: null,
    },
  };
}

/** Build a month-keyed chart array from aggregation results. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildMonthChart(agg: any[], fallbackCount = 0): { month: string; count: number }[] {
  const now = new Date();
  const months: { month: string; count: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
    const doc = agg.find(
      (a) => a._id?.year === year && a._id?.month === month,
    );
    months.push({ month: label, count: doc?.count ?? fallbackCount });
  }
  return months;
}

function percentOf(count: number, total: number): number {
  return total > 0 ? +((count / total) * 100).toFixed(1) : 0;
}

function displayBucket(value: unknown, fallback = "Unknown"): string {
  const label = String(value ?? "").trim();
  return label || fallback;
}

// ── Route ────────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAdmin(req);
    if (!authResult.ok) return authResult.response;

    const url = new URL(req.url);
    const requestedDays = Number.parseInt(url.searchParams.get("period") || "30", 10);
    const days = Number.isFinite(requestedDays) ? Math.max(1, Math.min(requestedDays, 90)) : 30;
    const paymentAnalyticsPromise = getGatewayPaymentAnalytics(days);

    const client = await clientPromise;
    const db = client.db();
    const usersCol = db.collection("users");
    const eventsCol = db.collection("activity_events");
    const metricsCol = db.collection("daily_metrics");
    const creditTxCol = db.collection("credit_transactions");

    const config = await getPlanConfig();
    const paidTiers = Object.keys(config.plans).filter((t) => t !== "free" && t !== "trial");
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // ════════════════════════════════════════════════════════════════════════
    //  BUSINESS ANALYTICS — derived from database records
    // ════════════════════════════════════════════════════════════════════════

    // ── Overview KPIs ───────────────────────────────────────────────────

    const liveUsers = { status: { $ne: "deleted" } };
    const [totalUsers, activeUsersAgg, ambassadorCount, churchNames, segments] = await Promise.all([
      usersCol.countDocuments(liveUsers),
      usersCol.aggregate([
        { $match: liveUsers },
        { $addFields: { normalizedLastLogin: coerceDateExpression("lastLogin") } },
        { $match: { normalizedLastLogin: { $gte: thirtyDaysAgo } } },
        { $count: "count" },
      ]).toArray(),
      usersCol.countDocuments({ "ambassador.active": true, ...liveUsers }),
      usersCol.distinct("churchName", liveUsers),
      getCustomerSegments(db, paidTiers, now),
    ]);
    const activeUsers = activeUsersAgg[0]?.count || 0;
    const paidCount = segments.paying;
    const totalChurches = new Set(churchNames.map(churchKey).filter(Boolean)).size;
    const countryAliases = await buildCountryAliases(db);

    // Countries and demographics from user/church profile documents.
    const [rawCountryAgg, genderAgg, profileChurchSizeAgg, userChurchSizeAgg, churchProfileCount] = await Promise.all([
      usersCol.aggregate([
        { $match: { country: { $exists: true, $nin: [null, ""] }, ...liveUsers } },
        { $group: { _id: "$country", count: { $sum: 1 } } },
      ]).toArray(),
      usersCol.aggregate([
        { $match: { gender: { $exists: true, $nin: [null, ""] }, ...liveUsers } },
        { $group: { _id: "$gender", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]).toArray(),
      db.collection(COLLECTIONS.CHURCH_PROFILES).aggregate([
        { $match: { churchSize: { $exists: true, $nin: [null, ""] } } },
        { $group: { _id: "$churchSize", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]).toArray(),
      usersCol.aggregate([
        { $match: { churchSize: { $exists: true, $nin: [null, ""] } } },
        { $group: { _id: "$churchSize", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]).toArray(),
      db.collection(COLLECTIONS.CHURCH_PROFILES).countDocuments({}),
    ]);

    // "Nigeria", "NG" and "nigeria " are one country.
    const countryTotals = new Map<string, number>();
    for (const row of rawCountryAgg) {
      const key = normalizeCountryForCounting(row._id, countryAliases);
      if (key) countryTotals.set(key, (countryTotals.get(key) || 0) + (row.count || 0));
    }
    const userCountryAgg = [...countryTotals.entries()]
      .map(([country, count]) => ({ _id: country, count }))
      .sort((a, b) => b.count - a.count);
    const usersWithCountry = userCountryAgg.reduce((sum, c) => sum + (c.count || 0), 0);
    const usersWithGender = genderAgg.reduce((sum, g) => sum + (g.count || 0), 0);
    const churchSizeSource = profileChurchSizeAgg.length > 0 ? profileChurchSizeAgg : userChurchSizeAgg;
    const churchProfilesWithSize = churchSizeSource.reduce((sum, s) => sum + (s.count || 0), 0);

    const countriesRepresented = userCountryAgg.length;
    let supportedCountries = countriesRepresented;
    try {
      const pricingDoc = await db
        .collection(COLLECTIONS.COUNTRY_PRICING)
        .findOne({ _id: "default" } as any, { projection: { countries: 1 } });
      const countries = pricingDoc?.countries && typeof pricingDoc.countries === "object"
        ? pricingDoc.countries
        : {};
      supportedCountries = Math.max(Object.keys(countries).length, countriesRepresented);
    } catch {
      supportedCountries = countriesRepresented;
    }

    const countryDistribution = userCountryAgg.slice(0, 15).map((c) => ({
      country: displayBucket(c._id, "Unknown"),
      count: c.count || 0,
      percentage: percentOf(c.count || 0, usersWithCountry),
    }));

    const genderDistribution = genderAgg.map((g) => ({
      gender: displayBucket(g._id, "Unknown"),
      count: g.count || 0,
      percentage: percentOf(g.count || 0, usersWithGender),
    }));

    const churchSizeDistribution = churchSizeSource.map((s) => ({
      range: displayBucket(s._id, "Unknown"),
      count: s.count || 0,
      percentage: percentOf(s.count || 0, churchProfilesWithSize),
    }));

    const countryCoverage = {
      represented: countriesRepresented,
      supported: supportedCountries,
      percentage: percentOf(countriesRepresented, supportedCountries),
      usersWithoutCountry: Math.max(0, totalUsers - usersWithCountry),
    };

    const dataHealth = {
      usersWithoutCountry: Math.max(0, totalUsers - usersWithCountry),
      usersWithoutGender: Math.max(0, totalUsers - usersWithGender),
      usersWithCountry,
      usersWithGender,
      churchProfiles: churchProfilesWithSize || churchProfileCount,
    };

    // ── User Growth (monthly for last 12 months) ────────────────────────

    const userGrowthAgg = await usersCol
      .aggregate([
        { $addFields: { normalizedCreatedAt: coerceDateExpression("createdAt") } },
        { $match: { normalizedCreatedAt: { $ne: null }, ...liveUsers } },
        {
          $group: {
            _id: {
              year: { $year: "$normalizedCreatedAt" },
              month: { $month: "$normalizedCreatedAt" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ])
      .toArray();
    const userGrowthChart = buildMonthChart(userGrowthAgg);

    // ── Church Growth (monthly for last 12 months) ──────────────────────
    // A church is counted once, in the month its first member signed up.

    const churchFirstSeen = await usersCol
      .aggregate([
        { $addFields: { normalizedCreatedAt: coerceDateExpression("createdAt") } },
        {
          $match: {
            churchName: { $exists: true, $nin: [null, ""] },
            normalizedCreatedAt: { $ne: null },
            ...liveUsers,
          },
        },
        {
          $group: {
            _id: { $toLower: { $trim: { input: "$churchName" } } },
            firstSignup: { $min: "$normalizedCreatedAt" },
          },
        },
      ])
      .toArray();

    const churchMonthCounts = new Map<string, number>();
    for (const row of churchFirstSeen) {
      const d = new Date(row.firstSignup);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      churchMonthCounts.set(key, (churchMonthCounts.get(key) || 0) + 1);
    }
    const churchGrowthAgg = [...churchMonthCounts.entries()].map(([key, count]) => {
      const [year, month] = key.split("-").map(Number);
      return { _id: { year, month }, count };
    });
    const churchGrowthChart = buildMonthChart(churchGrowthAgg);

    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const churchesThisMonth = churchFirstSeen.filter((r) => new Date(r.firstSignup) >= startOfMonth).length;
    const churchesLastMonth = churchFirstSeen.filter(
      (r) => new Date(r.firstSignup) >= startOfLastMonth && new Date(r.firstSignup) < startOfMonth,
    ).length;

    const churchGrowth = churchesLastMonth > 0
      ? +(((churchesThisMonth - churchesLastMonth) / churchesLastMonth) * 100).toFixed(1)
      : churchesThisMonth > 0
        ? 100
        : 0;

    // ── Ambassador Analytics ────────────────────────────────────────────

    const ambassadorDetails = await usersCol
      .find(
        { "ambassador.active": { $exists: true } },
        { projection: { name: 1, email: 1, plan: 1, ambassador: 1, createdAt: 1 } },
      )
      .toArray();

    const activeAmbassadors = ambassadorDetails.filter((u) => u.ambassador?.active).length;
    const expiredAmbassadors = ambassadorDetails.filter(
      (u) => u.ambassador && !u.ambassador.active,
    ).length;

    const thirtyDaysFromNow = new Date(now);
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
    const expiringSoon = ambassadorDetails.filter((u) => {
      if (!u.ambassador?.active || !u.ambassador?.endDate) return false;
      const endDate = new Date(u.ambassador.endDate);
      return endDate > now && endDate <= thirtyDaysFromNow;
    }).length;

    // ── Subscription Analytics ──────────────────────────────────────────

    // Groups that add up to the total: customers by plan, then given, trial and free.
    const planDistribution = [
      { plan: "Free", tier: "free", count: segments.free },
      { plan: "On a free trial", tier: "trial", count: segments.trial },
      ...Object.entries(config.plans)
        .filter(([tier]) => tier !== "free" && tier !== "trial")
        .map(([tier, cfg]) => ({ plan: cfg.label || tier, tier, count: segments.payingByTier[tier] || 0 })),
      { plan: "Plan given by us", tier: "granted", count: segments.granted },
    ];

    // ── Credit Analytics ────────────────────────────────────────────────

    const creditAgg = await creditTxCol
      .aggregate([
        { $group: { _id: "$type", total: { $sum: "$amount" }, count: { $sum: 1 } } },
      ])
      .toArray();

    const creditStats = {
      totalConsumed: 0,
      totalGranted: 0,
      totalRefunded: 0,
      transactionCount: 0,
    };

    for (const doc of creditAgg) {
      creditStats.transactionCount += doc.count;
      if (doc._id === "usage") {
        creditStats.totalConsumed = Math.abs(doc.total);
      } else if (doc._id === "admin_grant") {
        creditStats.totalGranted += doc.total;
      } else if (doc._id === "refund") {
        creditStats.totalRefunded += Math.abs(doc.total);
      }
    }

    // ── Content Analytics (from user_usage if exists, else zeros) ────────

    let contentStats = {
      totalSongs: 0,
      totalMedia: 0,
      totalThemes: 0,
      totalTranscripts: 0,
    };

    try {
      const usageCol = db.collection("user_usage");
      const usageAgg = await usageCol
        .aggregate([
          {
            $group: {
              _id: null,
              totalSongs: { $sum: { $ifNull: ["$songs", 0] } },
              totalMedia: { $sum: { $ifNull: ["$media", 0] } },
              totalThemes: { $sum: { $ifNull: ["$themes", 0] } },
            },
          },
        ])
        .toArray();

      if (usageAgg.length > 0) {
        contentStats = {
          totalSongs: usageAgg[0].totalSongs,
          totalMedia: usageAgg[0].totalMedia,
          totalThemes: usageAgg[0].totalThemes,
          totalTranscripts: 0,
        };
      }
    } catch {
      // user_usage collection may not exist
    }

    // ════════════════════════════════════════════════════════════════════════
    //  PRODUCT ANALYTICS — derived from activity_events and daily_metrics
    // ════════════════════════════════════════════════════════════════════════

    const since = new Date(now);
    since.setDate(since.getDate() - days);
    const sinceStr = since.toISOString().slice(0, 10);

    // ── Feature Usage ───────────────────────────────────────────────────

    const featureAgg = await eventsCol
      .aggregate([
        { $match: { timestamp: { $gte: since } } },
        { $group: { _id: "$event", count: { $sum: 1 } } },
      ])
      .toArray();

    const eventCounts: Record<string, number> = {};
    for (const doc of featureAgg) {
      eventCounts[doc._id] = doc.count;
    }

    const featureUsage = {
      bibleSearches:
        (eventCounts["bible_search"] || 0) + (eventCounts["bible_search_version"] || 0),
      worshipPresentations: eventCounts["worship_song_presented"] || 0,
      mediaPresentations: eventCounts["media_presented"] || 0,
      // Each count is one kind of event, so the label says what it counts.
      voiceSessions: eventCounts["voice_session_started"] || 0,
      transcriptViews: eventCounts["transcript_created"] || 0,
      themesCreated: eventCounts["theme_created"] || 0,
    };

    // ── Signup Chart ────────────────────────────────────────────────────

    const metricsDocs = await metricsCol
      .find({ date: { $gte: sinceStr } })
      .sort({ date: 1 })
      .toArray();

    const signupChart: { date: string; signups: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const doc = metricsDocs.find((m) => m.date === key);
      signupChart.push({ date: label, signups: doc?.signups || 0 });
    }

    // ── Bible Analytics ─────────────────────────────────────────────────

    const bibleEvents = await eventsCol
      .aggregate([
        { $match: { event: { $in: ["bible_search", "bible_search_version"] }, timestamp: { $gte: since } } },
        { $group: { _id: { $ifNull: ["$properties.version", "Unknown"] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ])
      .toArray();

    const totalBibleSessions = await eventsCol.countDocuments({
      event: { $in: ["bible_search", "bible_search_version"] },
      timestamp: { $gte: since },
    });

    // ── Worship Analytics ───────────────────────────────────────────────

    const worshipAgg = await eventsCol
      .aggregate([
        { $match: { event: { $in: ["worship_song_created", "worship_song_imported", "worship_song_presented"] }, timestamp: { $gte: since } } },
        { $group: { _id: "$event", count: { $sum: 1 } } },
      ])
      .toArray();

    const worshipCounts: Record<string, number> = {};
    for (const doc of worshipAgg) {
      worshipCounts[doc._id] = doc.count;
    }

    // ── Media Analytics ─────────────────────────────────────────────────

    const mediaAgg = await eventsCol
      .aggregate([
        { $match: { event: { $in: ["media_uploaded", "media_presented"] }, timestamp: { $gte: since } } },
        { $group: { _id: "$event", count: { $sum: 1 } } },
      ])
      .toArray();

    const mediaCounts: Record<string, number> = {};
    for (const doc of mediaAgg) {
      mediaCounts[doc._id] = doc.count;
    }

    // ── Transcript Analytics ────────────────────────────────────────────

    const transcriptAgg = await eventsCol
      .aggregate([
        { $match: { event: { $in: ["transcript_created", "transcript_exported", "translation_generated"] }, timestamp: { $gte: since } } },
        { $group: { _id: "$event", count: { $sum: 1 } } },
      ])
      .toArray();

    const transcriptCounts: Record<string, number> = {};
    for (const doc of transcriptAgg) {
      transcriptCounts[doc._id] = doc.count;
    }

    // ── Weekly activity ─────────────────────────────────────────────────
    // Average daily active users in each week. (This used to be shown as
    // "retention", but it only measured how many days had any activity.)

    const weekMap = new Map<string, { sum: number; days: number }>();
    for (const doc of metricsDocs) {
      const d = new Date(doc.date);
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - d.getDay());
      const weekKey = weekStart.toISOString().slice(0, 10);
      const bucket = weekMap.get(weekKey) || { sum: 0, days: 0 };
      bucket.sum += doc.activeUsers || 0;
      bucket.days += 1;
      weekMap.set(weekKey, bucket);
    }
    const retentionData = [...weekMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, bucket]) => ({ date, value: bucket.days > 0 ? Math.round(bucket.sum / bucket.days) : 0 }));

    // ════════════════════════════════════════════════════════════════════════
    //  RESPONSE
    // ════════════════════════════════════════════════════════════════════════

    const paymentAnalytics = await paymentAnalyticsPromise;

    return NextResponse.json({
      payments: paymentAnalytics,
      business: {
        overview: {
          totalUsers,
          activeUsers,
          paidSubscribers: paidCount,
          ambassadors: ambassadorCount,
          totalChurches,
          countriesRepresented,
          conversionRate: totalUsers > 0 ? +((paidCount / totalUsers) * 100).toFixed(2) : 0,
        },
        countryDistribution,
        countryCoverage,
        genderDistribution,
        churchSizeDistribution,
        dataHealth,
        church: {
          total: totalChurches,
          newThisMonth: churchesThisMonth,
          growth: churchGrowth,
        },
        ambassadors: {
          active: activeAmbassadors,
          expired: expiredAmbassadors,
          expiringSoon,
        },
        subscriptions: planDistribution,
        credits: creditStats,
        content: contentStats,
        userGrowthChart,
        churchGrowthChart,
      },
      product: {
        featureUsage,
        signupChart,
        retentionData,
        bibleAnalytics: {
          mostUsedVersions: bibleEvents.map((e) => ({ name: e._id, count: e.count })),
          totalBibleSessions,
        },
        worshipAnalytics: {
          songsCreated: worshipCounts["worship_song_created"] || 0,
          songsImported: worshipCounts["worship_song_imported"] || 0,
          totalWorshipSlides: worshipCounts["worship_song_presented"] || 0,
        },
        mediaAnalytics: {
          imagesUploaded: mediaCounts["media_uploaded"] || 0,
          mediaPresentations: mediaCounts["media_presented"] || 0,
        },
        transcriptAnalytics: {
          totalTranscripts: transcriptCounts["transcript_created"] || 0,
          exportsGenerated: transcriptCounts["transcript_exported"] || 0,
          translationsGenerated: transcriptCounts["translation_generated"] || 0,
        },
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Admin analytics error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
