import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getTutorialSyncSettings, runTutorialSync, updateTutorialSyncSettings } from "@/lib/tutorialSync";

export const dynamic = "force-dynamic";

/** GET: the sync's on/off state, alert choices and what the last run did. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const settings = await getTutorialSyncSettings();
  return NextResponse.json({ settings, publicCheckAvailable: Boolean(process.env.YOUTUBE_API_KEY) });
}

/** PUT: switch the sync on or off and choose how users are told about new videos. */
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const settings = await updateTutorialSyncSettings({
    enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
    notifyInApp: typeof body.notifyInApp === "boolean" ? body.notifyInApp : undefined,
    notifyEmail: typeof body.notifyEmail === "boolean" ? body.notifyEmail : undefined,
  });
  return NextResponse.json({ settings });
}

/** POST: check YouTube right now. { dryRun: true } only reports what it would add. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => ({}))) as { dryRun?: boolean };
  try {
    const result = await runTutorialSync({ force: true, dryRun: body.dryRun === true });
    return NextResponse.json({ result });
  } catch (error) {
    console.error("POST /api/admin/tutorial-playlists/sync error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Sync failed" }, { status: 500 });
  }
}
