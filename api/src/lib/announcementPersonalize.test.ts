import { describe, expect, it } from "vitest";
import { personalizeAnnouncementLinks } from "./announcementPersonalize";

const FORM = "https://docs.google.com/forms/d/e/abc/viewform?usp=pp_url&entry.1=";

describe("personalizeAnnouncementLinks", () => {
  it("fills the viewer's email into the call to action, buttons and HTML links", () => {
    const result = personalizeAnnouncementLinks(
      {
        ctaUrl: `${FORM}{email}`,
        buttons: [{ id: "b1", url: `${FORM}%7Bemail%7D` }],
        bodyHtml: `<p>{email}</p><a href="${FORM}{email}">Go</a>`,
      },
      "john+media@example.com",
    );
    const filled = `${FORM}john%2Bmedia%40example.com`;
    expect(result.ctaUrl).toBe(filled);
    expect(result.buttons).toEqual([{ id: "b1", url: filled }]);
    expect(result.bodyHtml).toBe(`<p>{email}</p><a href="${filled}">Go</a>`);
  });

  it("leaves an empty value when the account has no email", () => {
    expect(personalizeAnnouncementLinks({ ctaUrl: `${FORM}{email}` }, undefined).ctaUrl).toBe(FORM);
  });
});
