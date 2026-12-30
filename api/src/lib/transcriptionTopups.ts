import { sendEmail, topupReceiptEmail } from "./emailTemplates";
import { chargedAmount } from "./flutterwaveSettlement";
import type { FlutterwaveTransaction } from "./flutterwave";
import { addPurchasedTranscriptionSeconds } from "./transcriptionCredits";

/** Credits a paid top-up once, and emails the receipt only to the request that added the credits. */
export async function creditTopup(
  input: Parameters<typeof addPurchasedTranscriptionSeconds>[0] & { email?: unknown; name?: unknown },
  send: typeof sendEmail = sendEmail,
) {
  const { email, name, ...purchase } = input;
  const result = await addPurchasedTranscriptionSeconds(purchase);
  const to = String(email || "").trim();
  if (result.credited && to) {
    await send(topupReceiptEmail({
      userName: String(name || "there"),
      userEmail: to,
      credits: Math.round(purchase.seconds / 60),
      amount: `${purchase.currency} ${purchase.amountPaid.toLocaleString("en-US")}`,
      paidAt: new Date().toISOString(),
      receiptNumber: purchase.reference || "",
    })).catch((error) => console.error("[Top-up] Receipt email failed:", error));
  }
  return result;
}

/** True only when this Flutterwave transaction paid for this stored top-up, in full. */
export function paidForTopup(
  data: FlutterwaveTransaction["data"] | null | undefined,
  intent: { reference?: unknown; price?: unknown; currency?: unknown },
): boolean {
  if (!data || String(data.status || "").toLowerCase() !== "successful") return false;
  if (String(data.tx_ref || "").trim() !== String(intent.reference || "")) return false;
  const expected = chargedAmount(Number(intent.price), String(intent.currency || ""));
  return String(data.currency || "").trim().toUpperCase() === expected.currency
    && Number(data.amount) >= expected.amount - 0.005;
}
