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

    // ── Activity feed (last 20 events) ───────────────────────────────────

    const recentEvents = await eventsCol
      .find({ userId: { $ne: null }, timestamp: { $ne: null } })
      .sort({ timestamp: -1 })
      .limit(20)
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

    const EVENT_LABELS: Record<string, string> = {
      user_signup: "signed up for MakeChurchEazy",
      user_login: "logged in",
      device_paired: "paired a device",
      bible_search: "searched the Bible",
      bible_present: "presented a Bible verse",
      worship_song_created: "created a worship song",
      worship_song_imported: "imported a worship song",
      worship_song_presented: "presented worship lyrics",
      media_uploaded: "uploaded media",
      media_presented: "presented media",
      voice_session_started: "started a voice session",
      voice_session_completed: "completed a voice session",
      transcript_created: "created a transcript",
      transcript_exported: "exported a transcript",
      translation_generated: "generated a translation",
      theme_created: "created a theme",
      theme_applied: "applied a theme",
      app_started: "opened the app",
      obs_connected: "connected to OBS",
    };

    const EVENT_TYPES: Record<string, "signup" | "usage" | "export" | "theme" | "song" | "transcript"> = {
      user_signup: "signup",
      bible_search: "usage",
      bible_present: "usage",
      worship_song_created: "song",
      worship_song_imported: "song",
      worship_song_presented: "song",
      media_uploaded: "usage",
      media_presented: "usage",
      voice_session_started: "usage",
      voice_session_completed: "usage",
      transcript_created: "transcript",
      transcript_exported: "export",
      translation_generated: "export",
      theme_created: "theme",
      theme_applied: "theme",
    };

    const activity = recentEvents.map((e, i) => ({
      id: e._id?.toString() || `evt-${i}`,
      userId: String(e.userId),
      message: `${userMap[e.userId] || "Someone"} ${EVENT_LABELS[e.event] || e.event}`,
      timestamp: e.timestamp?.toISOString?.() || String(e.timestamp),
      type: EVENT_TYPES[e.event] || "usage",
    }));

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
