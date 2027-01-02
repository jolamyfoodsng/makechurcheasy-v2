import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { logAuditEvent } from "@/lib/auditLog";
import {
  getTutorialButtons,
  parseTutorialButtonsInput,
  saveTutorialButtons,
  TutorialButtonError,
  type TutorialButtons,
} from "@/lib/tutorialButtons";
import { TUTORIAL_PAGES } from "@/lib/tutorialPages";

export const dynamic = "force-dynamic";

const toPages = (buttons: TutorialButtons) => TUTORIAL_PAGES.map((page) => ({ ...page, ...buttons[page.key] }));

/** GET: every app page with its "Watch tutorial" link and switch. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ pages: toPages(await getTutorialButtons()) });
  } catch (error) {
    console.error("GET /api/admin/tutorial-buttons error:", error);
    return NextResponse.json({ error: "Failed to load tutorial buttons" }, { status: 500 });
  }
}

/** PUT { pages: { [key]: { enabled, url } } }: saves the pages sent and leaves the others alone. */
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const body = (await req.json().catch(() => null)) as { pages?: unknown } | null;
    const changes = parseTutorialButtonsInput(body?.pages);
    const saved = await saveTutorialButtons(changes, auth.adminUserId);
    await logAuditEvent({
      adminId: auth.adminUserId,
      action: "settings_update",
      target: { type: "setting", label: "Watch tutorial buttons" },
      details: { pages: changes },
      timestamp: new Date(),
    });
    return NextResponse.json({ pages: toPages(saved) });
  } catch (error) {
    if (error instanceof TutorialButtonError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("PUT /api/admin/tutorial-buttons error:", error);
    return NextResponse.json({ error: "Failed to save tutorial buttons" }, { status: 500 });
  }
}
