import { describe, expect, it, vi } from "vitest";

vi.mock("./mongodb", () => ({ default: Promise.resolve({}) }));

import { adminBroadcastEmail } from "./emailTemplates";

const base = { toEmail: "a@b.com", subject: "Free live Q&A", bodyText: "Hi", unsubscribeUrl: "#" };

describe("broadcast preview text", () => {
  it("puts the preview text first in the hidden preheader and escapes it", () => {
    const { html } = adminBroadcastEmail({ ...base, preheader: "Pick a time <now> & join us" });
    expect(html).toContain("Pick a time &lt;now&gt; &amp; join us");
    expect(html).not.toContain("{{brand.appName}} - Free live Q&A</div>");
  });

  it("keeps the app name and subject when no preview text is set", () => {
    const { html } = adminBroadcastEmail(base);
    expect(html).toContain("{{brand.appName}} - Free live Q&A");
  });
});
