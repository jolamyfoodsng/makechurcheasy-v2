import { NextResponse } from "next/server";
import { listDesigns } from "@/lib/uploadedDesigns";

/** GET — the uploaded designs for the desktop app, without their pages. */
export async function GET() {
  try {
    const designs = await listDesigns({ status: "active" });
    return NextResponse.json(
      { designs: designs.map(({ designId, kind, plan, name, description, version, fields, live, cameras }) => ({ id: designId, kind, plan, name, description, version, fields, live, cameras })) },
      { headers: { "Cache-Control": "public, max-age=60" } },
    );
  } catch (error) {
    console.error("GET /api/designs error:", error);
    return NextResponse.json({ error: "Failed to load designs" }, { status: 500 });
  }
}
