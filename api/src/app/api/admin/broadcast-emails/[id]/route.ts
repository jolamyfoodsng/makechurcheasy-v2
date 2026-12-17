import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { cancelScheduledBroadcast, getBroadcastCampaign } from "@/lib/broadcastEmail";
import { logAuditEvent } from "@/lib/auditLog";

type RouteContext = { params: Promise<{ id: string }> };

/** GET /api/admin/broadcast-emails/{id} — polled by the admin page while a send is in flight. */
export async function GET(req: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const campaign = await getBroadcastCampaign(id);
  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  return NextResponse.json({ campaign });
}

/** DELETE /api/admin/broadcast-emails/{id} — stops a scheduled send, or a send that is in progress (including a batched one). */
export async function DELETE(req: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const result = await cancelScheduledBroadcast(id);
  if (!result.ok) {
    return NextResponse.json({ error: "This campaign already finished or was already stopped." }, { status: 409 });
  }
  await logAuditEvent({
    adminId: auth.adminUserId,
    action: "broadcast_cancel",
    target: { type: "broadcast_email", label: result.subject || "Broadcast email", id },
    timestamp: new Date(),
  });
  return NextResponse.json({ success: true });
}
