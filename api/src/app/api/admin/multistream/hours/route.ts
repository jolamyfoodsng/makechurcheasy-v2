import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { logAuditEvent } from "@/lib/auditLog";
import { getPlatformSettings, invalidatePlatformSettingsCache, updatePlatformSection } from "@/lib/platformSettings";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ settings: (await getPlatformSettings()).multistreamHours });
}

export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const packHours = Number(body.packHours);
    const packPriceNGN = Number(body.packPriceNGN);
    if (typeof body.enabled !== "boolean" || !Number.isInteger(packHours) || packHours < 1 || packHours > 500) {
      return NextResponse.json({ error: "Hours must be a whole number from 1 to 500." }, { status: 400 });
    }
    if (!Number.isInteger(packPriceNGN) || packPriceNGN < 100 || packPriceNGN > 1_000_000) {
      return NextResponse.json({ error: "The price must be a whole number from ₦100 to ₦1,000,000." }, { status: 400 });
    }
    const settings = { enabled: body.enabled, packHours, packPriceNGN };
    const before = (await getPlatformSettings()).multistreamHours;
    await updatePlatformSection("multistreamHours", settings);
    invalidatePlatformSettingsCache();
    await logAuditEvent({
      adminId: auth.adminUserId,
      action: "pricing_update",
      target: { type: "pricing", label: "Extra multi-stream hours" },
      details: { from: before, to: settings },
      timestamp: new Date(),
    });
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("[admin/multistream/hours] Save failed:", error);
    return NextResponse.json({ error: "Could not save the price" }, { status: 500 });
  }
}
