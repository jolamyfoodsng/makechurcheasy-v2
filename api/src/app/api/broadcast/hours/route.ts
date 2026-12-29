import { NextRequest, NextResponse } from "next/server";
import * as crypto from "node:crypto";
import clientPromise from "@/lib/mongodb";
import { getAuthUserFromRequest } from "@/lib/auth";
import { getSubscription } from "@/lib/db";
import { getMultistreamQuota } from "@/lib/multistreamQuota";
import { listHourPurchases, MULTISTREAM_HOURS_PURCHASE, MULTISTREAM_PAYSTACK_INTENTS } from "@/lib/multistreamHours";
import { getHoursOffer, type HoursProvider } from "@/lib/multistreamHoursPayments";
import { createFlutterwavePayment, FlutterwaveError } from "@/lib/flutterwave";
import { getFlutterwaveIntentsCollection } from "@/lib/flutterwaveIntents";
import { initializePaystackTransaction, PaystackError } from "@/lib/paystack";
import { reportPaymentToTelegram } from "@/lib/paymentTelegramNotifications";
import { resolvePaymentPricing } from "@/lib/paymentPricing";
import { rateLimit } from "@/lib/rateLimit";

const limiter = rateLimit({ windowMs: 60_000, max: 10 });

/** The currency the church already pays in, else the one for its country. */
async function churchCurrency(req: NextRequest, userId: string, country: unknown): Promise<string> {
  const subscription = await getSubscription(userId);
  if (subscription?.currency) return subscription.currency;
  try {
    const pricing = await resolvePaymentPricing(req, country as string | undefined, "flutterwave");
    return pricing.checkoutPricing.currency || "NGN";
  } catch {
    return "NGN";
  }
}

/** GET — hours used and left, the packs on sale and recent purchases. */
export async function GET(req: NextRequest) {
  try {
    const user = (await getAuthUserFromRequest(req))?.mongoUser;
    if (!user?._id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = String(user._id);
    const db = (await clientPromise).db();
    const currency = await churchCurrency(req, userId, user.country);
    const [quota, offer, purchases] = await Promise.all([
      getMultistreamQuota(db, user),
      getHoursOffer(currency),
      listHourPurchases(db, userId),
    ]);
    return NextResponse.json({ quota, ...offer, purchases });
  } catch (error) {
    console.error("[broadcast/hours] Failed to load:", error);
    return NextResponse.json({ error: "Could not load your multi-stream hours" }, { status: 500 });
  }
}

/** POST { packId, provider } — start a checkout. The price is always worked out here. */
export async function POST(req: NextRequest) {
  try {
    if (!limiter.check(req).ok) return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
    const user = (await getAuthUserFromRequest(req))?.mongoUser;
    if (!user?._id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const userId = String(user._id);
    const email = String(user.email || "").trim();
    if (!email) return NextResponse.json({ error: "Add an email address to your account first." }, { status: 400 });

    const db = (await clientPromise).db();
    const quota = await getMultistreamQuota(db, user);
    if (!quota.allowed) {
      return NextResponse.json({ error: "Extra hours work with a plan that includes multi-streaming. Choose Basic or Growth first.", code: "PLAN_REQUIRED" }, { status: 403 });
    }
    if (quota.unlimited) return NextResponse.json({ error: "Your multi-stream hours are already unlimited." }, { status: 400 });

    const body = (await req.json().catch(() => ({}))) as { packId?: unknown; provider?: unknown };
    const offer = await getHoursOffer(await churchCurrency(req, userId, user.country));
    const pack = offer.packs.find((item) => item.id === body.packId);
    if (!pack) return NextResponse.json({ error: "Extra hours are not on sale right now." }, { status: 400 });
    const provider = body.provider as HoursProvider;
    if (!offer.providers.includes(provider)) {
      return NextResponse.json({ error: "That payment option is not available right now. Choose another one." }, { status: 400 });
    }

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:4000").replace(/\/$/, "");
    const reference = `mshours_${provider === "paystack" ? "ps" : "fw"}_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
    const returnUrl = `${appUrl}/multistream-hours?payment=${provider}`;
    const now = new Date();
    const metadata = { type: MULTISTREAM_HOURS_PURCHASE, userId, hours: pack.hours, price: pack.price, currency: pack.currency };
    const intents = provider === "paystack" ? db.collection<any>(MULTISTREAM_PAYSTACK_INTENTS) : await getFlutterwaveIntentsCollection();
    await intents.insertOne({
      _id: reference,
      reference,
      userId,
      email,
      hours: pack.hours,
      amount: pack.price,
      currency: pack.currency,
      // Checked against what the payment company says was paid.
      expectedTxRef: reference,
      expectedAmount: pack.price,
      expectedCurrency: pack.currency,
      metadata,
      status: "PENDING",
      expiresAt: new Date(now.getTime() + 30 * 60_000).toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });

    try {
      let paymentUrl: string;
      if (provider === "paystack") {
        paymentUrl = (await initializePaystackTransaction({
          email, amount: pack.price, currency: pack.currency, reference, callbackUrl: returnUrl, metadata,
        })).authorizationUrl;
      } else {
        const payment = await createFlutterwavePayment({
          amount: pack.price,
          currency: pack.currency,
          txRef: reference,
          email,
          name: String(user.name || "").trim() || undefined,
          redirectUrl: returnUrl,
          description: `${pack.hours} extra multi-stream hours`,
          metadata,
        });
        paymentUrl = String(payment.data?.link || "").trim();
        if (!paymentUrl) throw new FlutterwaveError("Flutterwave did not return a payment link", 502);
      }
      await intents.updateOne({ _id: reference }, { $set: { paymentUrl, updatedAt: new Date().toISOString() } });
      return NextResponse.json({ authorization_url: paymentUrl, reference });
    } catch (error) {
      const failureReason = error instanceof Error ? error.message : "Could not start the payment";
      await intents.updateOne({ _id: reference }, { $set: { status: "FAILED", failureReason, updatedAt: new Date().toISOString() } });
      reportPaymentToTelegram({
        outcome: "failed", provider, reference, userId, name: user.name, email, purchase: MULTISTREAM_HOURS_PURCHASE,
        hours: pack.hours, amount: pack.price, currency: pack.currency, failureReason, source: "Multi-stream hours checkout",
      });
      throw error;
    }
  } catch (error) {
    if (error instanceof FlutterwaveError || error instanceof PaystackError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("[broadcast/hours] Checkout failed:", error);
    return NextResponse.json({ error: "Could not start the payment. Please try again." }, { status: 500 });
  }
}
