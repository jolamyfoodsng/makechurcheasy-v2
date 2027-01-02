import { NextRequest, NextResponse } from "next/server";
import { getDesign } from "@/lib/uploadedDesigns";

/** GET — one design's page. Sent as JSON, so it can never run on this address. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ designId: string }> }) {
  try {
    const design = await getDesign((await params).designId, { status: "active" });
    if (!design) return NextResponse.json({ error: "Design not found" }, { status: 404 });
    return NextResponse.json({ id: design.designId, version: design.version, html: design.html }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/designs/[designId] error:", error);
    return NextResponse.json({ error: "Failed to load the design" }, { status: 500 });
  }
}
