import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { listDesigns, publishDesign } from "@/lib/uploadedDesigns";

/** GET — every uploaded design, without its page. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ designs: await listDesigns() });
  } catch (error) {
    console.error("GET /api/admin/designs error:", error);
    return NextResponse.json({ error: "Failed to load designs" }, { status: 500 });
  }
}

/** POST — { design, status, replaceId? }: a new design, or a new version of one. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return NextResponse.json({ design: await publishDesign(body.design, { status: body.status, replaceId: body.replaceId }, auth.adminUserId) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to publish the design" }, { status: 400 });
  }
}
