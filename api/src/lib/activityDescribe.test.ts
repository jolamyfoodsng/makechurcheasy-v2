import { describe, expect, it, vi } from "vitest";

vi.mock("./mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("./db", () => ({ COLLECTIONS: { ACTIVITY_EVENTS: "activity_events", USAGE_EVENTS: "usage_events" }, ensureIndexes: vi.fn() }));

import { afterName, describeActivity, describeActivityOrName } from "./activityDescribe";
import { stuckStage } from "./userFriction";

const title = (event: string, props?: Record<string, unknown>) => describeActivity(event, props)?.title;

describe("describeActivity", () => {
  it("says when someone signed up or signed in through the desktop app", () => {
    expect(describeActivity("user_signup", { via: "desktop_app", method: "email_code" })).toEqual({
      title: "Signed up through the desktop app", detail: "With a code sent to their email", tone: "account",
    });
    expect(title("user_signup", { via: "website", method: "google" })).toBe("Signed up on the website");
    expect(title("user_signup", { source: "landing_page" })).toBe("Signed up on the website");
    // Recorded before `via` existed: only the desktop app ever sent sign-ins.
    expect(title("user_login", { method: "pairing" })).toBe("Signed in through the desktop app");
  });

  it("says whether the dock is really in OBS", () => {
    expect(title("obs_setup_completed", { how: "automatic", dockInstalled: true })).toBe("Set up OBS, and the dock is installed in OBS");
    expect(title("obs_setup_completed", { how: "manual", dockInstalled: false })).toBe("Set up OBS, but the dock is not in OBS yet");
  });

  it("names vMix and Studio", () => {
    expect(title("onboarding_completed", { workspace: "vmix" })).toBe("Finished setup and chose vMix");
    expect(title("vmix_setup_completed", { outcome: "added", mode: "titles" })).toBe("Set up vMix");
    expect(title("bible_present", { source: "studio" })).toBe("Showed a Bible verse from Studio");
    expect(title("worship_song_presented", { source: "dock", output: "vmix" })).toBe("Showed song words in vMix from the Dock");
    expect(title("bible_present", { source: "dock" })).toBe("Showed a Bible verse from the Dock");
    expect(title("studio_output_opened", { feed: "program", where: "screen" })).toBe("Opened the Studio output on a projector or TV");
  });

  it("says which verse, song, file and theme was shown", () => {
    const detail = (event: string, props?: Record<string, unknown>) => describeActivity(event, props)?.detail;
    expect(detail("bible_present", { ref: "John 3:16", translation: "KJV", themeName: "Royal Purple", overlayMode: "fullscreen" })).toBe("John 3:16 (KJV) · Theme: Royal Purple · Full screen");
    expect(detail("sts_push_to_live", { ref: "John 3:16", translation: "KJV" })).toBe("John 3:16 (KJV)");
    expect(detail("sts_push_to_live")).toBe("");
    expect(detail("worship_song_presented", { songTitle: "Amazing Grace", section: "Chorus", themeName: "Classic", overlayMode: "lower-third" })).toBe("Amazing Grace · Chorus · Theme: Classic · Lower third");
    expect(detail("media_presented", { type: "video", mediaName: "Welcome.mp4" })).toBe("Welcome.mp4");
    expect(describeActivity("clock_shown", { source: "dock", output: "obs", themeName: "Wall Clock" })).toEqual({ title: "Showed a clock in OBS from the Dock", detail: "Design: Wall Clock", tone: "use" });
    // Older apps sent no details.
    expect(detail("countdown_shown", { source: "dock" })).toBe("");
  });

  it("explains a problem with its reason and what they were doing", () => {
    const d = describeActivity("app_problem", { area: "vmix_connect", reason: "vMix did not answer in time", step: "Connecting the Dock to vMix" });
    expect(d).toEqual({ title: "Problem: Connecting to vMix", detail: "vMix did not answer in time · While: Connecting the Dock to vMix", tone: "problem" });
    expect(describeActivity("payment_failed")?.tone).toBe("problem");
  });

  it("survives missing or strange properties and unknown events", () => {
    expect(describeActivity("app_problem", null)?.title).toBe("Problem: Something went wrong");
    expect(describeActivity("worship_song_imported", { count: "x" })?.title).toBe("Imported 1 song");
    expect(describeActivity("made_up_event")).toBeNull();
    expect(describeActivityOrName("made_up_event").title).toBe("Made up event");
  });

  it("reads well after a name", () => {
    expect(afterName("Signed in through the desktop app")).toBe("signed in through the desktop app");
    expect(afterName("Problem: Setting up OBS")).toBe("had a problem: setting up OBS");
    expect(afterName(describeActivity("payment_failed")!.title)).toBe("had a payment that did not go through");
  });
});

describe("stuckStage", () => {
  const of = (...events: string[]) => stuckStage(new Set(events), false);
  it("finds how far a new person got", () => {
    expect(of()).toBe("never_opened");
    expect(of("user_login", "app_started")).toBe("setup_unfinished");
    expect(of("app_started", "onboarding_completed")).toBe("nothing_shown");
    expect(of("app_started", "obs_connected")).toBe("nothing_shown");
  });
  it("does not count people who showed something or used Studio", () => {
    expect(of("app_started", "bible_present")).toBeNull();
    expect(of("countdown_shown")).toBeNull();
    expect(stuckStage(new Set(["onboarding_completed"]), true)).toBeNull();
  });
});
