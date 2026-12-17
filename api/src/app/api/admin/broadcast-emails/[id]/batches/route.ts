import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getBroadcastCampaign } from "@/lib/broadcastEmail";
import { getBroadcastBatches } from "@/lib/broadcastTracking";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * GET /api/admin/broadcast-emails/{id}/batches
 *
 * For a campaign sent in batches: each batch that went out (when, how many, opened, clicked)
 * and the plan for the rest. Read-only; it never changes how a campaign sends.
 */
export async function GET(req: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const campaign = await getBroadcastCampaign(id);
  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

  const batches = await getBroadcastBatches(id);
  const batchSize = campaign.dripBatchSize && campaign.dripBatchSize > 0 ? campaign.dripBatchSize : null;
  const totalBatches = batchSize ? Math.max(1, Math.ceil(campaign.stats.recipients / batchSize)) : 1;
  return NextResponse.json({
    status: campaign.status,
    batchSize,
    totalBatches,
    recipients: campaign.stats.recipients,
    delivered: campaign.stats.sent,
    nextBatchAt: campaign.nextBatchAt ?? null,
    batches,
  });
}
