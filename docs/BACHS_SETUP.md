# Bachs.io setup

MakeChurchEazy uses Bachs.io hosted checkout sessions for plan purchases (Basic and Growth, monthly or yearly, plus special offers). The API creates a checkout session, sends the church to the returned `checkout_url`, and grants access only after it re-reads the session from Bachs and the reference, amount and currency match what was stored.

## Environment

Set these on the API only (Cloudflare container secrets in production, `api/.env.local` for local work). Never commit a key.

```env
BACHS_SECRET_KEY=<server-side Bachs.io secret key>
BACHS_WEBHOOK_SECRET=<signing secret of the Bachs.io webhook endpoint>
```

Optional:

```env
# Defaults to https://sandbox-api.bachs.io for sk_sandbox_ keys and https://api.bachs.io otherwise.
BACHS_API_BASE_URL=
# Currencies charged as-is. Any other local price is converted to USD.
BACHS_SUPPORTED_CURRENCIES=USD,NGN
# Where Bachs sends the payer back after checkout. Defaults to NEXT_PUBLIC_APP_URL,
# or https://makechurcheazy.com when that is localhost (Bachs refuses localhost).
BACHS_RETURN_BASE_URL=
```

All five names are forwarded to the container by `api/cloudflare-container-worker.ts`.

Use a sandbox key (`sk_sandbox_…`) while testing: sandbox and live keys only work against their own API host. A live key (`sk_live_…`) charges real cards.

## Webhook

In the Bachs.io dashboard (Developers → Webhooks), add an endpoint:

- URL: `https://<public-api-host>/api/webhooks/bachs`
- Events: `checkout.completed`, `checkout.expired`, `collection.succeeded`

Copy that endpoint's signing secret into `BACHS_WEBHOOK_SECRET`. The webhook checks `X-Bachs-Signature-V2` (`t=…,v1=…`, HMAC-SHA256 hex of `"{timestamp}.{raw body}"`), falls back to `X-Bachs-Signature` + `X-Bachs-Timestamp`, and refuses anything older than five minutes. The body only identifies the checkout; the outcome always comes from `GET /v1/checkout-sessions/{checkout_id}`.

## Pricing

Bachs.io collects USD by card and NGN by card or bank transfer. Churches whose plan price is in one of `BACHS_SUPPORTED_CURRENCIES` pay that price; everyone else pays the plan's USD price (the same conversion crypto checkout uses). Bachs's minimums are 1 USD and 100 NGN.

A plan change paid partly with unused-time credit is only offered through Bachs.io when the price is in a supported currency, because the credit is worked out in the local currency.

## Access and renewals

Each checkout is a one-time payment, like Flutterwave and crypto checkout: monthly and yearly purchases add 30 or 365 days and are recorded with `autoRenew: false`, and churches renew by paying again. Bachs.io subscriptions (products with a billing cycle) are not used.

## Admin switch

Admin → Settings → Controls → Payment providers → "Bachs.io (cards & bank)" turns the option off without removing the key. The option only appears once `BACHS_SECRET_KEY` is set.

## Endpoints

- Checkout: `POST /api/payments/initialize` with `paymentMethod: "bachs"`.
- Availability: `GET /api/payments/bachs/config`.
- Customer status (billing success page): `GET /api/payments/bachs/status?reference=<mce_bx_…>`.
- Provider notification: `POST /api/webhooks/bachs`.

Intents are stored in the `bachs_payment_intents` collection. Billing records use `paymentProvider: "bachs"`.

## Testing

`npx vitest run src/lib/bachs.test.ts src/lib/bachsSettlement.test.ts` (from `api/`) covers checkout creation (mocked fetch), checkout verification, webhook signatures and idempotent settlement. For an end-to-end run use a sandbox key: any card number succeeds except Bachs's documented decline numbers (for example `4000000000000002`).
