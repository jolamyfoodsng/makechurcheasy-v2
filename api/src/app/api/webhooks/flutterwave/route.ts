import { NextRequest, NextResponse } from "next/server";
import {
  getFlutterwaveSecretHash,
  isFlutterwaveConfigured,
  verifyFlutterwaveWebhookSignature,
} from "@/lib/flutterwave";
import { settleFlutterwaveIntent, type FlutterwaveIntent } from "@/lib/flutterwaveSettlement";
import { createFlutterwaveSettlementDeps, getFlutterwaveIntentsCollection } from "@/lib/flutterwaveIntents";
import { FLUTTERWAVE_TOPUP_PREFIX, settleTopupByReference } from "@/lib/transcriptionTopupSettlement";

function received(reference?: string, status?: string) {
  return NextResponse.json({
    received: true,
    ...(reference ? { reference } : {}),
    ...(status ? { status } : {}),
  });
}

/**
 * POST /api/webhooks/flutterwave
 *
 * Register this URL in the Flutterwave dashboard (Settings → Webhooks) and store
 * the same secret hash as FLW_SECRET_HASH. Without it every notification is
 * rejected and only the scheduled check catches customers who do not return.
 *
 * The body is only used to find the intent: the outcome always comes from asking
 * Flutterwave, and settlement is idempotent.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  let payload: Record<string, any>;
  try {
    payload = JSON.parse(rawBody) as Record<string, any>;
  } catch {
    return NextResponse.json({ error: "Invalid notification body" }, { status: 400 });
  }

  if (!getFlutterwaveSecretHash()) {
    console.error("[Flutterwave Webhook] FLW_SECRET_HASH is not set, so this notification was rejected.");
  }
  if (
    !isFlutterwaveConfigured() ||
    !verifyFlutterwaveWebhookSignature({
      rawBody,
      flutterwaveSignature: req.headers.get("flutterwave-signature"),
      verifHash: req.headers.get("verif-hash"),
    })
  ) {
    return NextResponse.json({ error: "Invalid notification signature" }, { status: 401 });
  }

  const data = payload.data && typeof payload.data === "object" ? payload.data : payload;
  const transactionId = String(data.id || "").trim();
  const reference = String(data.tx_ref || data.txRef || data.reference || "").trim();
  if (!reference) return received();

  try {
    if (reference.startsWith(FLUTTERWAVE_TOPUP_PREFIX)) {
      const status = await settleTopupByReference(reference, transactionId);
      return received(reference, status === "unknown" ? "ignored" : status);
    }

    const intents = await getFlutterwaveIntentsCollection();
    const intent = (await intents.findOne({ _id: reference })) as FlutterwaveIntent | null;
    // Not a checkout of ours.
    if (!intent) return received(reference, "ignored");

    await intents.updateOne({ _id: intent._id }, { $set: { lastWebhookAt: new Date().toISOString() } });
    const settlement = await settleFlutterwaveIntent(
      intent,
      await createFlutterwaveSettlementDeps("Flutterwave webhook"),
      { transactionId },
    );
    return received(reference, settlement.status);
  } catch (error) {
    // A non-2xx lets Flutterwave retry when retries are switched on in its dashboard.
    console.error("[Flutterwave Webhook] Error:", error);
    return NextResponse.json({ error: "Could not process the Flutterwave notification." }, { status: 500 });
  }
}
