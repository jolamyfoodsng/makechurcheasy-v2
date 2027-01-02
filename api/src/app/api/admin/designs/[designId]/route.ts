import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { changeDesign, deleteDesign, getDesign } from "@/lib/uploadedDesigns";

type Context = { params: Promise<{ designId: string }> };
const notFound = () => NextResponse.json({ error: "Design not found" }, { status: 404 });

/** GET — one design with its page, for the preview. */
export async function GET(req: NextRequest, { params }: Context) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const design = await getDesign((await params).designId);
  return design ? NextResponse.json({ design }) : notFound();
}

/** PATCH — { status?, plan? }: show or hide it, or change the plan it needs. */
export async function PATCH(req: NextRequest, { params }: Context) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return (await changeDesign((await params).designId, { status: body.status, plan: body.plan }, auth.adminUserId)) ? NextResponse.json({ success: true }) : notFound();
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to update the design" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: Context) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  return (await deleteDesign((await params).designId)) ? NextResponse.json({ success: true }) : notFound();
}
