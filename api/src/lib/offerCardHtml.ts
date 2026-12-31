/**
 * The end-of-trial offer pop-up. Plain HTML with price placeholders (see priceTokens.ts);
 * an admin can replace it in the announcement editor. Inline styles only.
 */
export function offerCardHtml(claimUrl: string): string {
  return `<div style="background:#0b1530;color:#fff;padding:32px 28px;text-align:center">
  <span style="display:inline-block;background:#fbbf24;color:#0b1530;font-weight:700;font-size:13px;padding:6px 14px;border-radius:999px">Your free trial is ending</span>
  <div style="font-size:26px;font-weight:800;margin:20px 0 4px">Pay {offer_pay}, get {offer_get}</div>
  <div style="color:#cbd5e1;font-size:14px">MakeChurchEazy Basic</div>
  <div style="margin:18px 0 4px"><s style="color:#94a3b8;font-size:22px;margin-right:12px">{offer_was}</s><strong style="font-size:46px;color:#93c5fd">{offer_price}</strong></div>
  <div style="color:#cbd5e1;font-size:13px">One payment. Nothing renews by itself.</div>
  <a href="${claimUrl.replace(/&/g, "&amp;")}" style="display:inline-block;margin-top:22px;background:#2563eb;color:#fff;font-weight:700;font-size:15px;padding:13px 28px;border-radius:10px;text-decoration:none">Get this offer</a>
</div>`;
}
