import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import clientPromise from "@/lib/mongodb";
import { checkAllExpiredAdminTemporaryPlans } from "@/lib/adminTemporaryPlan";
import { loadAdminUserActivity, loadAdminUserBasics } from "@/lib/adminUserList";

/**
 * GET /api/admin/users — the whole user base.
 *
 *   ?part=basic     { users }: everything except activity, so the page can show people straight away
 *   ?part=activity  { activity }: scores, last used and retention, keyed by user id
 *   (no part)       { users } with both
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAdmin(req);
    if (!authResult.ok) return authResult.response;

    const part = req.nextUrl.searchParams.get("part");
    const db = (await clientPromise).db();

    if (part === "activity") {
      return NextResponse.json({ activity: await loadAdminUserActivity(db) });
    }

    await checkAllExpiredAdminTemporaryPlans().catch((err) => {
      console.error("Admin list users temporary-plan expiry check failed:", err);
    });

    if (part === "basic") {
      return NextResponse.json({ users: await loadAdminUserBasics(db) });
    }

    const [users, activity] = await Promise.all([loadAdminUserBasics(db), loadAdminUserActivity(db)]);
    return NextResponse.json({ users: users.map((u) => ({ ...u, ...activity[u.id] })) });
  } catch (error) {
    console.error("Admin list users error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
