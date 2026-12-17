/**
 * GET /api/admin/churches — one row per church.
 *
 * Users are grouped by the normalised church name (same rule as the Overview
 * segments), deleted users are left out, and "active" means a member really
 * used the product in the last 30 days.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";
import { churchKey } from "@/lib/adminSegments";
import { getEffectivePlan } from "@/lib/trial";
import { loadRealUseTimes } from "@/lib/userRetention";

const PLAN_RANK: Record<string, number> = { free: 0, trial: 0, basic: 1, growth: 2 };
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAdmin(req);
    if (!authResult.ok) return authResult.response;

    const client = await clientPromise;
    const db = client.db();

    const users = await db
      .collection("users")
      .find(
        { status: { $ne: "deleted" }, churchName: { $type: "string", $ne: "" } },
        {
          projection: {
            name: 1, churchName: 1, country: 1, plan: 1, createdAt: 1, lastLogin: 1,
            trial: 1, role: 1, adminManagedSubscription: 1, adminTemporaryPlan: 1,
            ambassador: 1, subscriptionExpiresAt: 1,
          },
        },
      )
      .sort({ createdAt: 1 })
      .toArray();

    let useTimes = new Map<string, { firstUseAt: string; lastUseAt: string }>();
    try {
      useTimes = await loadRealUseTimes(db, users.map((u) => u._id.toString()));
    } catch (err) {
      console.warn("Admin churches: could not load real-use times:", err);
    }

    const groups = new Map<string, any>();
    for (const u of users) {
      const key = churchKey(u.churchName);
      if (!key) continue;
      const id = u._id.toString();
      const lastUse = useTimes.get(id)?.lastUseAt || null;
      const lastUseMs = lastUse ? new Date(lastUse).getTime() : 0;
      let plan = "free";
      try {
        const effective = getEffectivePlan(u as any);
        plan = effective === "trial" ? "free" : effective;
      } catch { /* keep free */ }

      const g = groups.get(key);
      if (!g) {
        groups.set(key, {
          id, // first member: the detail page loads that user
          name: String(u.churchName).trim().replace(/\s+/g, " "),
          country: u.country || "",
          pastor: u.name || "",
          userCount: 1,
          plan,
          createdAt: u.createdAt?.toISOString?.() || u.createdAt || null,
          lastActiveMs: lastUseMs,
          lastLoginMs: u.lastLogin ? new Date(u.lastLogin).getTime() || 0 : 0,
          paidCount: plan !== "free" ? 1 : 0,
        });
      } else {
        g.userCount += 1;
        if (plan !== "free") g.paidCount += 1;
        if ((PLAN_RANK[plan] ?? 0) > (PLAN_RANK[g.plan] ?? 0)) g.plan = plan;
        if (!g.country && u.country) g.country = u.country;
        g.lastActiveMs = Math.max(g.lastActiveMs, lastUseMs);
        g.lastLoginMs = Math.max(g.lastLoginMs, u.lastLogin ? new Date(u.lastLogin).getTime() || 0 : 0);
      }
    }

    const now = Date.now();
    const churches = [...groups.values()]
      .map((g) => ({
        id: g.id,
        name: g.name,
        country: g.country,
        pastor: g.pastor,
        userCount: g.userCount,
        paidCount: g.paidCount,
        plan: g.plan,
        createdAt: g.createdAt,
        lastActive: g.lastLoginMs ? new Date(g.lastLoginMs).toISOString() : null,
        lastUsed: g.lastActiveMs ? new Date(g.lastActiveMs).toISOString() : null,
        isActive: g.lastActiveMs > now - THIRTY_DAYS_MS,
      }))
      .sort((a, b) => b.userCount - a.userCount);

    return NextResponse.json({ churches });
  } catch (error) {
    console.error("Admin churches error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
