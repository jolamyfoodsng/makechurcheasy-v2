import { NextRequest, NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { sendEmail, loginCodeEmail } from "@/lib/emailTemplates";
import { rateLimit } from "@/lib/rateLimit";
import { checkVersionGate } from "@/lib/versionGate";
import { CODE_TTL_MS, createSignInCode, normalizeSignInEmail } from "@/lib/emailSignInCode";

/**
 * POST /api/auth/email-code/request — email a 6-digit sign-in code (no password).
 * Body: { email }. Returns { requestId, expiresInSeconds }.
 *
 * The answer is the same whether or not the address has an account, so it never reveals who does.
 */
const limiter = rateLimit({ windowMs: 60_000, max: 10 });

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-App-Version, X-Device-Id",
};

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  const blocked = await checkVersionGate(req);
  if (blocked) {
    for (const [k, v] of Object.entries(CORS_HEADERS)) blocked.headers.set(k, v);
    return blocked;
  }
  if (!limiter.check(req).ok) {
    return reply({ error: "too_many_requests", message: "Too many tries. Wait a minute, then try again." }, 429);
  }

  try {
    const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
    const email = normalizeSignInEmail(body?.email);
    if (!email) return reply({ error: "invalid_email", message: "Enter a full email address, like name@church.org." }, 400);

    const db = (await clientPromise).db();
    const created = await createSignInCode(db, email);
    if (!created) {
      return reply({
        error: "too_many_codes",
        message: "We've sent several codes to this address already. Use the newest one, or try again later.",
      }, 429);
    }

    const sent = await sendEmail({ ...loginCodeEmail(created.code, "10 minutes"), to: email });
    if (!sent) return reply({ error: "send_failed", message: "We couldn't send the email. Please try again." }, 502);

    return reply({ requestId: created.requestId, expiresInSeconds: CODE_TTL_MS / 1000 });
  } catch (err) {
    console.error("[email-code/request] Error:", err);
    return reply({ error: "server_error", message: "Something went wrong. Please try again." }, 500);
  }
}
