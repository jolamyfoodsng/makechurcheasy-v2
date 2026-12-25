import { describe, expect, it } from "vitest";
import { getEmailProviderChain } from "./emailProvider";

const cloudflare = { CLOUDFLARE_EMAIL_ACCOUNT_ID: "account", CLOUDFLARE_EMAIL_API_TOKEN: "token" };
const smtp = { SMTP_HOST: "mail.example.org", SMTP_USER: "user", SMTP_PASS: "test" };
const chain = (env: Record<string, string>) => getEmailProviderChain(env as unknown as NodeJS.ProcessEnv);

describe("getEmailProviderChain", () => {
  it("tries Cloudflare first and keeps the mailbox as the backup", () => {
    expect(chain({ ...smtp, ...cloudflare })).toEqual(["cloudflare", "smtp"]);
  });

  it("uses whichever one is set up", () => {
    expect(chain(cloudflare)).toEqual(["cloudflare"]);
    expect(chain(smtp)).toEqual(["smtp"]);
    expect(chain({})).toEqual(["console"]);
  });
});
