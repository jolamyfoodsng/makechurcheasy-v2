import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth";
import { settlePaystackHours } from "@/lib/multistreamHoursPayments";
import { rateLimit } from "@/lib/rateLimit";

const limiter = rateLimit({ windowMs: 60_000, max: 30 });

/**
 * Called by the page customers return to after paying with Paystack.
 * Flutterwave purchases are confirmed by /api/payments/flutterwave/status, like plan payments.
 */
export async function GET(req: NextRequest) {
  try {
    if (!limiter.check(req).ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    const user = (await getAuthUserFromRequest(req))?.mongoUser;
    if (!user?._id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const reference = String(req.nextUrl.searchParams.get("reference") || "").trim();
    if (!/^mshours_ps_\w{1,80}$/.test(reference)) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    const outcome = await settlePaystackHours(reference, "Paystack return page", String(user._id));
    if (!outcome) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    if (outcome.status === "FAILED") return NextResponse.json({ status: outcome.status, error: outcome.reason }, { status: 402 });
    return NextResponse.json({ status: outcome.status }, { status: outcome.status === "PENDING" ? 202 : 200 });
  } catch (error) {
    console.error("[broadcast/hours/verify] Error:", error);
    return NextResponse.json({ error: "Could not check the payment." }, { status: 500 });
  }
}
