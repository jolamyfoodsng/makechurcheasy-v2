/**
 * paystack.ts — Paystack hosted checkout (Transaction Initialize).
 *
 * The amount is always set here on the server, so the buyer cannot change the price. The
 * existing /api/payments/verify route and /api/webhooks/paystack read the metadata set below
 * to turn a successful payment into a plan.
 */

const PAYSTACK_API = "https://api.paystack.co";

/** Currencies Paystack can charge. A business account may only be enabled for some of them. */
const PAYSTACK_CURRENCIES = new Set(["NGN", "GHS", "ZAR", "KES", "USD"]);

export class PaystackError extends Error {
  constructor(message: string, public statusCode = 502) {
    super(message);
    this.name = "PaystackError";
  }
}

export function getPaystackSecretKey() {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || "";
}

/** The public key is safe to show in the browser; it cannot move money. */
export function getPaystackPublicKey() {
  return process.env.PAYSTACK_PUBLIC_KEY?.trim() || process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY?.trim() || "";
}

export function isPaystackConfigured() {
  return Boolean(getPaystackSecretKey());
}

export function isPaystackCurrencySupported(currency: string) {
  return PAYSTACK_CURRENCIES.has(currency.trim().toUpperCase());
}

/** Paystack wants the smallest unit (kobo, pesewas, cents). */
export function toPaystackSubunit(amount: number) {
  return Math.round(amount * 100);
}

export interface PaystackInitializeInput {
  email: string;
  amount: number;
  currency: string;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}

export interface PaystackInitializeResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export async function initializePaystackTransaction(input: PaystackInitializeInput): Promise<PaystackInitializeResult> {
  const secret = getPaystackSecretKey();
  if (!secret) throw new PaystackError("Paystack is not configured", 503);

  const response = await fetch(`${PAYSTACK_API}/transaction/initialize`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: input.email,
      amount: toPaystackSubunit(input.amount),
      currency: input.currency.toUpperCase(),
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  });

  const body = (await response.json().catch(() => ({}))) as {
    status?: boolean;
    message?: string;
    data?: { authorization_url?: string; access_code?: string; reference?: string };
  };

  if (!response.ok || !body.status || !body.data?.authorization_url) {
    throw new PaystackError(body.message || "Paystack could not start this payment", response.status === 400 ? 400 : 502);
  }
  return {
    authorizationUrl: body.data.authorization_url,
    accessCode: body.data.access_code || "",
    reference: body.data.reference || input.reference,
  };
}
