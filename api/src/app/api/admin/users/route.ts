import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";
import { checkAllExpiredAdminTemporaryPlans } from "@/lib/adminTemporaryPlan";
import { loadAdminUserActivity, loadAdminUserBasics, type StepTimes } from "@/lib/adminUserList";

/**
 * GET /api/admin/users — the whole user base.
 *
 *   ?part=basic     { users }: everything except activity, so the page can show people straight away
 *   ?part=activity  { activity }: scores, last used and retention, keyed by user id
 *   (no part)       { users } with both
 */
export async function GET(req: NextRequest) {
  const started = Date.now();
  const times: StepTimes = {};
  const send = (body: unknown) => NextResponse.json(body, {
    headers: { "Server-Timing": Object.entries(times).map(([step, ms]) => `${step};dur=${ms}`).join(", ") },
  });
  try {
    const authResult = await requireAdmin(req);
    if (!authResult.ok) return authResult.response;

    const part = req.nextUrl.searchParams.get("part");
    const db = (await clientPromise).db();
    times.auth = Date.now() - started;

    if (part === "activity") {
      return send({ activity: await loadAdminUserActivity(db, times) });
    }

    const expiryStarted = Date.now();
    await checkAllExpiredAdminTemporaryPlans().catch((err) => {
      console.error("Admin list users temporary-plan expiry check failed:", err);
    });
    times.expiry = Date.now() - expiryStarted;

    if (part === "basic") {
      return send({ users: await loadAdminUserBasics(db, times) });
    }

    const [users, activity] = await Promise.all([loadAdminUserBasics(db, times), loadAdminUserActivity(db, times)]);
    return send({ users: users.map((u) => ({ ...u, ...activity[u.id] })) });
  } catch (error) {
    console.error("Admin list users error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
