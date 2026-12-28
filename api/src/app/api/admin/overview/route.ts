/**
 * GET /api/admin/overview — Dashboard overview data.
 *
 * Returns KPIs, signup chart data, and recent activity feed.
 * All data derived from real MongoDB collections (users, daily_metrics, activity_events).
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";
import { getPlanConfig } from "@/lib/db";
import { getGatewayPaymentAnalytics } from "@/lib/paymentAnalytics";
import { ObjectId } from "mongodb";
import { afterName, describeActivityOrName } from "@/lib/activityDescribe";
import {
  buildCountryAliases,
  churchKey,
  getCustomerSegments,
  normalizeCountryForCounting,
} from "@/lib/adminSegments";

export const dynamic = "force-dynamic";

/** Midnight in Lagos (UTC+1, no daylight saving) as a UTC instant, so "today" matches where most users are. */
function startOfLagosDay(now: Date): Date {
  const offsetMs = 60 * 60 * 1000;
  const local = new Date(now.getTime() + offsetMs);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - offsetMs);
}

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAdmin(req);
    if (!authResult.ok) return authResult.response;
    const paymentAnalyticsPromise = getGatewayPaymentAnalytics(30);

    const client = await clientPromise;
    const db = client.db();
    const usersCol = db.collection("users");
    const metricsCol = db.collection("daily_metrics");
    const eventsCol = db.collection("activity_events");
    const config = await getPlanConfig();

    // ── KPIs ──────────────────────────────────────────────────────────────

    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const paidTiers = Object.keys(config.plans).filter((t) => t !== "free" && t !== "trial");

    const startOfToday = startOfLagosDay(now);
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const [totalUsers, activeToday, activeThisWeek, activeUsers, churchNames, ambassadorCount, rawCountries, deviceCount] = await Promise.all([
      usersCol.countDocuments({ status: { $ne: "deleted" } }),
      usersCol.countDocuments({ lastLogin: { $gte: startOfToday }, status: { $ne: "deleted" } }),
      usersCol.countDocuments({ lastLogin: { $gte: sevenDaysAgo }, status: { $ne: "deleted" } }),
      usersCol.countDocuments({
        lastLogin: { $gte: thirtyDaysAgo },
        status: { $ne: "deleted" },
      }),
      usersCol.distinct("churchName", { status: { $ne: "deleted" } }),
      usersCol.countDocuments({ "ambassador.active": true }),
      usersCol.distinct("country", { status: { $ne: "deleted" } }),
      db.collection("devices").countDocuments({ status: { $ne: "deleted" } }),
    ]);
    const churchCount = new Set(churchNames.map(churchKey).filter(Boolean)).size;
    const countryAliases = await buildCountryAliases(db);
    const countries = new Set(rawCountries.map((country) => normalizeCountryForCounting(country, countryAliases)).filter(Boolean)).size;

    const segments = await getCustomerSegments(db, paidTiers, now);
    const payingCount = segments.paying;
    const grantedCount = segments.granted;
    const trialCount = segments.trial;
    const freeUsers = segments.free;

    // ── Signup chart (last 30 days) ───────────────────────────────────────

    const thirtyDaysStr = thirtyDaysAgo.toISOString().slice(0, 10);
    const metricsDocs = await metricsCol
      .find({ date: { $gte: thirtyDaysStr } })
      .sort({ date: 1 })
      .toArray();

    // Build a full 30-day array, filling zeros for missing days
    const signupChart: { date: string; signups: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const doc = metricsDocs.find((m) => m.date === key);
      signupChart.push({ date: label, signups: doc?.signups || 0 });
    }

    // ── Activity feed (last 30 rows) ───────────────────────────────────

    const recentEvents = await eventsCol
      // Closing the app and linking a computer (sent with every sign-in) would only push out useful rows.
      .find({ userId: { $ne: null }, timestamp: { $ne: null }, event: { $nin: ["app_closed", "device_paired"] } })
      .sort({ timestamp: -1 })
      .limit(120)
      .toArray();

    // Batch-fetch user names for the events
    const userIds = [...new Set(recentEvents.map((e) => e.userId).filter(Boolean))];
    let userMap: Record<string, string> = {};
    if (userIds.length > 0) {
        const objectIds = userIds
        .filter((id) => {
          try { new ObjectId(id); return true; } catch { return false; }
        })
        .map((id) => new ObjectId(id));
      if (objectIds.length > 0) {
        const users = await usersCol
          .find({ _id: { $in: objectIds } }, { projection: { name: 1 } })
          .toArray();
        userMap = Object.fromEntries(users.map((u) => [u._id.toString(), u.name || "Unknown"]));
      }
    }

    const activity: Array<{ id: string; userId: string; name: string; message: string; detail: string; tone: string; timestamp: string }> = [];
    let repeats = 1;
    for (const e of recentEvents) {
      const what = describeActivityOrName(String(e.event || ""), e.properties);
      const name = userMap[e.userId] || "Someone";
      const message = `${name} ${afterName(what.title)}`;
      const previous = activity[activity.length - 1];
      // One person showing twenty verses in a row is one row, so other people stay visible.
      if (previous && what.tone === "use" && previous.userId === String(e.userId) && previous.message === message) {
        repeats += 1;
        previous.detail = `${repeats} times in a row`;
        continue;
      }
      if (activity.length === 30) break;
      repeats = 1;
      activity.push({
        id: e._id?.toString() || `evt-${activity.length}`,
        userId: String(e.userId),
        name,
        message,
        detail: what.detail,
        tone: what.tone,
        timestamp: e.timestamp?.toISOString?.() || String(e.timestamp),
      });
    }

    const paymentAnalytics = await paymentAnalyticsPromise;

    return NextResponse.json({
      kpis: {
        totalUsers,
        activeUsers,
        activeToday,
        activeThisWeek,
        activeThisMonth: activeUsers,
        churches: churchCount,
        paidSubscribers: payingCount,
        payingCustomers: payingCount,
        adminGrantedUsers: grantedCount,
        trialUsers: trialCount,
        freeUsers,
        countries,
        devices: deviceCount,
        paymentAnalytics,
        ambassadorCount,
      },
      signupChart,
      activity,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Admin overview error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
