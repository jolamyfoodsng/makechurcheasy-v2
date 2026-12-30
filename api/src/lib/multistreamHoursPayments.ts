/** Buying extra multi-stream hours: prices, and turning a confirmed payment into hours. */

import { ObjectId } from "mongodb";
import clientPromise from "@/lib/mongodb";
import { getPlatformSettings } from "@/lib/platformSettings";
import { getUsdExchangeRate } from "@/lib/exchangeRates";
import { isFlutterwaveConfigured, isFlutterwaveCurrencySupported } from "@/lib/flutterwave";
import { getPaystackSecretKey, isPaystackConfigured, isPaystackCurrencySupported, PaystackError, toPaystackSubunit } from "@/lib/paystack";
import { getMultistreamQuota } from "@/lib/multistreamQuota";
import { hoursReceiptEmail, sendEmail } from "@/lib/emailTemplates";
import { reportPaymentToTelegram } from "@/lib/paymentTelegramNotifications";
import {
  buildPacks,
  creditPurchasedHours,
  monthKeyOf,
  MULTISTREAM_PAYSTACK_INTENTS,
  type MultistreamHourPack,
} from "@/lib/multistreamHours";

export type HoursProvider = "flutterwave" | "paystack";

export async function getHoursOffer(currency: string): Promise<{ packs: MultistreamHourPack[]; providers: HoursProvider[] }> {
  const settings = await getPlatformSettings();
  const wanted = String(currency || "NGN").trim().toUpperCase();
  const [ngn, target] = wanted === "NGN" ? [null, null] : await Promise.all([getUsdExchangeRate("NGN"), getUsdExchangeRate(wanted)]);
  const packs = settings.system.allowPayments ? buildPacks(settings.multistreamHours, wanted, { ngn, target }) : [];
  const charged = packs[0]?.currency;
  const switches = settings.controls?.paymentProviders;
  const providers: HoursProvider[] = [];
  if (charged) {
    if (switches?.flutterwave !== false && isFlutterwaveConfigured() && isFlutterwaveCurrencySupported(charged)) providers.push("flutterwave");
    if (switches?.paystack !== false && isPaystackConfigured() && isPaystackCurrencySupported(charged)) providers.push("paystack");
  }
  const preferred = settings.controls?.defaultPaymentProvider;
  providers.sort((a, b) => Number(b === preferred) - Number(a === preferred));
  return { packs, providers };
}

/** Adds the hours for a confirmed payment. Repeat calls for one reference change nothing. */
export async function completeHoursPurchase(input: {
  provider: HoursProvider;
  reference: string;
  userId: string;
  email: string;
  hours: number;
  amount: number;
  currency: string;
  source: string;
}) {
  const db = (await clientPromise).db();
  const user = await db.collection("users").findOne({ _id: new ObjectId(input.userId) });
  if (!user) throw new Error(`No user ${input.userId} for multi-stream hours ${input.reference}`);
  const now = new Date();
  // Also settles time streamed so far, so it is not charged to the hours being added.
  const quota = await getMultistreamQuota(db, user, now);
  const { credited } = await creditPurchasedHours(db, { ...input, monthKey: monthKeyOf(now), usedSeconds: quota.usedSeconds });

  if (credited) {
    reportPaymentToTelegram({
      outcome: "success",
      provider: input.provider,
      reference: input.reference,
      userId: input.userId,
      email: input.email,
      name: user.name,
      purchase: "multistream_hours",
      hours: input.hours,
      amount: input.amount,
      currency: input.currency,
      source: input.source,
    });
    if (input.email) {
      await sendEmail(hoursReceiptEmail({
        userName: String(user.name || "there"),
        userEmail: input.email,
        hours: input.hours,
        amount: `${input.currency} ${input.amount.toLocaleString("en-US")}`,
        paidAt: now.toISOString(),
        receiptNumber: input.reference,
      })).catch((error) => console.error("[Multi-stream hours] Receipt email failed:", error));
    }
  }
  return { success: true, type: "multistream_hours", hours: input.hours };
}

export type PaystackHoursOutcome = { status: "SUCCESSFUL" | "PENDING" } | { status: "FAILED"; reason: string };

/** Asks Paystack about a stored checkout, checks amount and currency, then adds the hours. */
export async function settlePaystackHours(reference: string, source: string, userId?: string): Promise<PaystackHoursOutcome | null> {
  const db = (await clientPromise).db();
  const intents = db.collection<any>(MULTISTREAM_PAYSTACK_INTENTS);
  const intent = await intents.findOne({ _id: reference, ...(userId ? { userId } : {}) });
  if (!intent) return null;
  if (intent.status === "SUCCESSFUL") return { status: "SUCCESSFUL" };

  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${getPaystackSecretKey()}` },
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json().catch(() => ({}))) as { data?: Record<string, any> };
  if (!response.ok && response.status !== 404 && response.status !== 400) {
    throw new PaystackError("Could not check the payment with Paystack");
  }
  const payment = body.data;
  if (payment?.status !== "success") {
    if (!["failed", "abandoned", "reversed"].includes(String(payment?.status))) return { status: "PENDING" };
    return { status: "FAILED", reason: "The payment was not completed. You were not given any hours." };
  }
  if (
    payment.reference !== reference ||
    Number(payment.amount) !== toPaystackSubunit(Number(intent.amount)) ||
    String(payment.currency).toUpperCase() !== intent.currency
  ) {
    reportPaymentToTelegram({
      outcome: "failed", provider: "paystack", reference, userId: intent.userId, email: intent.email,
      purchase: "multistream_hours", hours: intent.hours, amount: Number(payment.amount) / 100, currency: payment.currency,
      failureReason: "Payment amount or currency mismatch.", source,
    });
    return { status: "FAILED", reason: "The amount paid does not match this order. Please contact support." };
  }
  await completeHoursPurchase({
    provider: "paystack",
    reference,
    userId: intent.userId,
    email: intent.email,
    hours: intent.hours,
    amount: intent.amount,
    currency: intent.currency,
    source,
  });
  await intents.updateOne({ _id: reference }, { $set: { status: "SUCCESSFUL", completedAt: new Date() } });
  return { status: "SUCCESSFUL" };
}
