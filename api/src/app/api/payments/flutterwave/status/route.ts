import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth";
import { FlutterwaveError } from "@/lib/flutterwave";
import { settleFlutterwaveIntent, type FlutterwaveIntent } from "@/lib/flutterwaveSettlement";
import { createFlutterwaveSettlementDeps, getFlutterwaveIntentsCollection } from "@/lib/flutterwaveIntents";
import { rateLimit } from "@/lib/rateLimit";

const limiter = rateLimit({ windowMs: 60_000, max: 60 });

/** Called by the page customers return to after paying. */
export async function GET(req: NextRequest) {
  try {
    const rateResult = limiter.check(req);
    if (!rateResult.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const authUser = await getAuthUserFromRequest(req);
    if (!authUser?.mongoUser?._id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const query = req.nextUrl.searchParams;
    const reference = String(query.get("reference") || query.get("tx_ref") || "").trim();
    if (!reference || reference.length > 120) {
      return NextResponse.json({ error: "Payment reference is required" }, { status: 400 });
    }

    const userId = authUser.mongoUser._id.toString();
    const intents = await getFlutterwaveIntentsCollection();
    const intent = (await intents.findOne({ _id: reference, userId })) as FlutterwaveIntent | null;
    if (!intent) return NextResponse.json({ error: "Payment not found" }, { status: 404 });

    const settlement = await settleFlutterwaveIntent(
      { ...intent, email: intent.email || String(authUser.mongoUser.email || "") },
      await createFlutterwaveSettlementDeps("Flutterwave status check"),
      {
        transactionId: String(query.get("transaction_id") || "").trim(),
        returnStatus: String(query.get("status") || ""),
        closeWhenExpired: true,
      },
    );

    const base = { paymentMethod: "flutterwave", reference, status: settlement.status };
    if (settlement.status === "SUCCESSFUL") {
      return NextResponse.json({ ...settlement.result, ...base, success: true });
    }
    if (settlement.status === "FAILED") {
      return NextResponse.json({ ...base, success: false, error: settlement.reason }, { status: 402 });
    }
    return NextResponse.json(
      { ...base, success: false, ...(settlement.message ? { message: settlement.message } : {}) },
      { status: 202 },
    );
  } catch (error) {
    if (error instanceof FlutterwaveError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("[Flutterwave Status] Error:", error);
    return NextResponse.json({ error: "Could not check the Flutterwave payment." }, { status: 500 });
  }
}
