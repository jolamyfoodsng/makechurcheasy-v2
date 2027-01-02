import { NextResponse } from "next/server";
import { getTutorialButtons, visibleTutorialLinks } from "@/lib/tutorialButtons";

export const dynamic = "force-dynamic";

/** GET /api/tutorials/page-buttons — the "Watch tutorial" link of each app page that shows one. */
export async function GET() {
  try {
    return NextResponse.json(
      { links: visibleTutorialLinks(await getTutorialButtons()) },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/tutorials/page-buttons error:", error);
    return NextResponse.json({ error: "Failed to load tutorial buttons" }, { status: 500 });
  }
}
