import { describe, expect, it } from "vitest";
import { shouldSendEmail } from "./emailPreferences";

describe("shouldSendEmail with a bounced address", () => {
  it("stops marketing and product email but keeps security and billing", async () => {
    const user = { emailPreferences: { emailBounced: true } };
    expect(await shouldSendEmail(user, "admin_broadcast")).toBe(false);
    expect(await shouldSendEmail(user, "trial_ending_soon")).toBe(false);
    expect(await shouldSendEmail(user, "login_code")).toBe(true);
    expect(await shouldSendEmail(user, "payment_receipt")).toBe(true);
  });
  it("still sends marketing to a normal address", async () => {
    expect(await shouldSendEmail({}, "admin_broadcast")).toBe(true);
  });
});
