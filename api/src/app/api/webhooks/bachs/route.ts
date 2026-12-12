import { NextRequest, NextResponse } from "next/server";
import {
  getBachsWebhookSecret,
  isBachsConfigured,
  readBachsWebhookTarget,
  verifyBachsWebhookSignature,
} from "@/lib/bachs";
import { settleBachsIntent, type BachsIntent } from "@/lib/bachsSettlement";
import { createBachsSettlementDeps, getBachsIntentsCollection } from "@/lib/bachsIntents";

function received(reference?: string, status?: string) {
  return NextResponse.json({
    received: true,
    ...(reference ? { reference } : {}),
    ...(status ? { status } : {}),
  });
}

/**
 * POST /api/webhooks/bachs
 *
 * Register this URL in the Bachs.io dashboard (Developers → Webhooks) for
 * checkout.completed, checkout.expired and collection.succeeded, and store the
 * endpoint's signing secret as BACHS_WEBHOOK_SECRET.
 *
 * Bachs delivers at least once and may reorder events. The body is only used
 * to find the intent: the outcome always comes from re-reading the checkout
 * session, and settlement is idempotent.
 */
export async function POST(req: NextRequest) {
  // Verify against the raw body: re-serialised JSON breaks the signature.
  const rawBody = await req.text();

  if (
    !isBachsConfigured() ||
    !getBachsWebhookSecret() ||
    !verifyBachsWebhookSignature({
      rawBody,
      signatureV2: req.headers.get("x-bachs-signature-v2"),
      signature: req.headers.get("x-bachs-signature"),
      timestamp: req.headers.get("x-bachs-timestamp"),
    })
  ) {
    return NextResponse.json({ error: "Invalid notification signature" }, { status: 401 });
  }

  let payload: Record<string, any>;
  try {
    payload = JSON.parse(rawBody) as Record<string, any>;
  } catch {
    return NextResponse.json({ error: "Invalid notification body" }, { status: 400 });
  }

  const target = readBachsWebhookTarget(payload);
  if (!target.settles || (!target.reference && !target.checkoutId)) {
    return received(target.reference || undefined, target.type || undefined);
  }

  try {
    const intents = await getBachsIntentsCollection();
    const intent = (await intents.findOne({
      $or: [
        ...(target.reference ? [{ _id: target.reference }, { reference: target.reference }] : []),
        ...(target.checkoutId ? [{ providerCheckoutId: target.checkoutId }] : []),
      ],
    })) as BachsIntent | null;
    // Not one of ours (e.g. a payment made outside the plans page).
    if (!intent) return received(target.reference || target.checkoutId, "ignored");

    await intents.updateOne(
      { _id: intent._id },
      { $set: { lastWebhookAt: new Date().toISOString(), lastWebhookEvent: target.type, lastWebhookEventId: target.eventId } },
    );

    const deps = await createBachsSettlementDeps("Bachs.io webhook");
    const settlement = await settleBachsIntent(intent, deps);
    return received(intent.reference, settlement.status);
  } catch (error) {
    // A non-2xx makes Bachs retry (about 1, 5, 15 and 60 minutes later).
    console.error("[Bachs Webhook] Error:", error);
    return NextResponse.json({ error: "Could not process the Bachs.io notification." }, { status: 500 });
  }
}
