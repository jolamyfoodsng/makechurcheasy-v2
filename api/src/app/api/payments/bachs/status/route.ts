import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth";
import { BachsError } from "@/lib/bachs";
import { settleBachsIntent, type BachsIntent } from "@/lib/bachsSettlement";
import { createBachsSettlementDeps, getBachsIntentsCollection } from "@/lib/bachsIntents";
import { rateLimit } from "@/lib/rateLimit";

const limiter = rateLimit({ windowMs: 60_000, max: 60 });

function pendingResponse(reference: string, message?: string) {
  return NextResponse.json({
    success: false,
    paymentMethod: "bachs",
    reference,
    status: "PENDING",
    ...(message ? { message } : {}),
  }, { status: 202 });
}

function failureResponse(reference: string, error: string, status = 402) {
  return NextResponse.json({
    success: false,
    paymentMethod: "bachs",
    reference,
    status: "FAILED",
    error,
  }, { status });
}

/**
 * GET /api/payments/bachs/status?reference=<mce_bx_…>
 *
 * Called by the billing success page after Bachs.io redirects back. The
 * checkout ID stored at creation is re-read from Bachs; the `checkout_id`
 * Bachs appends to the redirect is not trusted.
 */
export async function GET(req: NextRequest) {
  try {
    const rateResult = limiter.check(req);
    if (!rateResult.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const authUser = await getAuthUserFromRequest(req);
    if (!authUser?.mongoUser?._id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const reference = String(req.nextUrl.searchParams.get("reference") || "").trim();
    if (!reference || reference.length > 120) {
      return NextResponse.json({ error: "Payment reference is required" }, { status: 400 });
    }

    const userId = authUser.mongoUser._id.toString();
    const intents = await getBachsIntentsCollection();
    const intent = (await intents.findOne({ _id: reference, userId })) as BachsIntent | null;
    if (!intent) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    const deps = await createBachsSettlementDeps("Bachs.io status check");
    const settlement = await settleBachsIntent(intent, deps);

    if (settlement.status === "SUCCESSFUL") {
      return NextResponse.json({
        ...settlement.result,
        success: true,
        paymentMethod: "bachs",
        status: "SUCCESSFUL",
        reference,
      });
    }
    if (settlement.status === "FAILED") {
      return failureResponse(reference, settlement.reason || "The Bachs.io payment was not completed.");
    }
    return pendingResponse(reference, settlement.message);
  } catch (error) {
    if (error instanceof BachsError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("[Bachs Status] Error:", error);
    return NextResponse.json({ error: "Could not check the Bachs.io payment." }, { status: 500 });
  }
}
