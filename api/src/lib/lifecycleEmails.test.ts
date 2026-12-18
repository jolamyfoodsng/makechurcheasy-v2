import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/mongodb", () => ({ default: Promise.resolve({}) }));

import {
  welcomeEmail,
  inactiveNudgeEmail,
  trialDay1ActivationEmail,
  trialDay3FeatureDiscoveryEmail,
  trialDay5FeatureDrivingEmail,
  churchProblemsNewsletterEmail,
} from "./emailTemplates";

describe("welcome email", () => {
  it("shows the trial line when the person has a trial", () => {
    const mail = welcomeEmail({ userName: "Ada", userEmail: "ada@example.com", trialDays: 14, trialEndsAt: "2026-12-31T10:00:00.000Z" });
    expect(mail.html).toContain("Your 14-day trial runs until");
  });

  it("walks through the real first steps", () => {
    const mail = welcomeEmail({ userName: "Ada", userEmail: "ada@example.com" });
    expect(mail.html).toContain("Connected");
    expect(mail.html).toContain("psalm 23");
    expect(mail.html).toContain("do not need to create scenes or sources in OBS");
  });

  it("still works for an account with no trial yet", () => {
    const mail = welcomeEmail({ userName: "Ada", userEmail: "ada@example.com" });
    expect(mail.subject).toBe("Your first verse on screen in 5 minutes");
    expect(mail.html).not.toContain("-day trial runs until");
    expect(mail.html).toContain("Put a verse on screen");
    expect(mail.html).toContain("our YouTube channel");
  });
});

describe("inactivity nudge", () => {
  it("names how long they have been away and links to unsubscribe", () => {
    const mail = inactiveNudgeEmail({ userName: "Ada", userEmail: "ada@example.com", daysAway: 4, unsubscribeUrl: "https://example.com/u" });
    expect(mail.to).toBe("ada@example.com");
    expect(mail.html).toContain("4 days");
    expect(mail.html).toContain("https://example.com/u");
  });
});

describe("trial follow-up emails", () => {
  const base = { userName: "Ada", userEmail: "ada@example.com", trialDays: 14, trialEndsAt: new Date(Date.now() + 5 * 86_400_000).toISOString() };

  it("Day 1 is about lyrics before service and never mentions a projector", () => {
    const mail = trialDay1ActivationEmail(base);
    expect(mail.subject).toBe("Lyrics ready before service?");
    expect(mail.html).toContain("Worship");
    expect(mail.html.toLowerCase()).not.toContain("projector");
  });

  it("Day 3 and Day 5 use Verse AI and show days left", () => {
    expect(trialDay3FeatureDiscoveryEmail(base).html).toContain("Start Listening");
    const day5 = trialDay5FeatureDrivingEmail(base).html;
    expect(day5).toContain("Live Transcript");
    expect(day5).toContain("days left in your trial");
  });

  it("no lifecycle email uses the banned word", () => {
    const all = [
      welcomeEmail({ userName: "Ada", userEmail: "a@b.c" }).html,
      trialDay1ActivationEmail(base).html,
      trialDay3FeatureDiscoveryEmail(base).html,
      trialDay5FeatureDrivingEmail(base).html,
      inactiveNudgeEmail({ userName: "Ada", userEmail: "a@b.c", daysAway: 3 }).html,
    ].join(" ").toLowerCase();
    expect(all).not.toContain("sanctuary");
  });
});

describe("church problems newsletter", () => {
  it("escapes the story text and keeps paragraphs", () => {
    const mail = churchProblemsNewsletterEmail({
      userName: "Ada",
      userEmail: "ada@example.com",
      storyText: "First <b>line</b>\n\nSecond paragraph",
    });
    expect(mail.html).toContain("First &lt;b&gt;line&lt;/b&gt;");
    expect(mail.html).toContain("Second paragraph");
    expect(mail.subject).toBe("Does your church laptop hang?");
  });
});
