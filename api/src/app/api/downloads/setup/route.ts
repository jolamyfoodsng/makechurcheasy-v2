import { NextRequest, NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { normalizeSignInEmail } from "@/lib/emailSignInCode";
import { rateLimit } from "@/lib/rateLimit";
import { requestSetup, setupName } from "@/lib/downloadSetup";

const limiter = rateLimit({ windowMs: 60_000, max: 5 });

export async function POST(req: NextRequest) {
  if (!limiter.check(req).ok) return NextResponse.json({ ok: false }, { status: 429 });
  const data = await req.json().catch(() => null) as { email?: unknown; name?: unknown } | null;
  const email = normalizeSignInEmail(data?.email);
  if (!email || /[\s\x00-\x1f]/.test(email)) return NextResponse.json({ ok: false }, { status: 400 });
  const db = (await clientPromise).db();
  const ok = await requestSetup(db, email, setupName(data?.name));
  return NextResponse.json({ ok }, { status: ok ? 200 : 502 });
}
