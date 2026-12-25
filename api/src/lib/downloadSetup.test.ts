import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { requestSetup, sendSetupTutorials, setupName } from "./downloadSetup";
import { sendEmail } from "./emailTemplates";
import { verifyUnsubscribeToken } from "./emailUnsubscribe";

vi.mock("./mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("./emailTemplates", async importOriginal => ({
  ...await importOriginal<typeof import("./emailTemplates")>(),
  sendEmail: vi.fn(),
}));

const updateOne = vi.fn();
const db = { collection: () => ({ updateOne }) } as unknown as Db;
const user = { email: "sam@example.org", name: "Samuel Ojo", emailVerified: true };

describe("download emails", () => {
  beforeEach(() => {
    updateOne.mockReset().mockResolvedValue({ modifiedCount: 1 });
    vi.mocked(sendEmail).mockReset().mockResolvedValue(true);
  });

  it("sends instructions with a signed unsubscribe link without requiring an account", async () => {
    await requestSetup(db, user.email, setupName(user.name));
    const { html } = vi.mocked(sendEmail).mock.calls[0][0];
    expect(html).toContain("Thanks for downloading");
    expect(html).toContain("Samuel!</span>");
    expect(html).toContain("watch?v=RxXiZNvOImk");
    expect(html).toContain("follow the steps on screen");
    expect(html).toContain("Connect OBS or vMix");
    expect(html).toContain('/download"');
    const token = html.match(/unsubscribe\?token=([^"]+)/)?.[1];
    expect(verifyUnsubscribeToken(token)).toBe("setup-" + updateOne.mock.calls[0][0]._id);
    expect(setupName("{{brand.appName}}")).toBe("");
  });

  it("greets people by first name and keeps a title", () => {
    expect(setupName("Samuel Ojo")).toBe("Samuel");
    expect(setupName("Pastor John Ojo")).toBe("Pastor John");
    expect(setupName("Rev. Ada")).toBe("Rev. Ada");
  });

  it("does not send again on a cooldown or opt-out collision", async () => {
    updateOne.mockRejectedValueOnce({ code: 11000 });
    await requestSetup(db, user.email, "");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("requires a verified account, permission and a successful claim", async () => {
    await sendSetupTutorials(db, { ...user, emailVerified: false });
    await sendSetupTutorials(db, { ...user, emailPreferences: { marketing: false } });
    expect(updateOne).not.toHaveBeenCalled();
    updateOne.mockRejectedValueOnce({ code: 11000 });
    await sendSetupTutorials(db, user);
    expect(updateOne.mock.calls[0][0]).toMatchObject({
      stoppedAt: { $exists: false }, completedAt: { $exists: false },
    });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("also reaches people who skipped the download form", async () => {
    updateOne.mockResolvedValueOnce({ modifiedCount: 0, upsertedCount: 1 });
    await sendSetupTutorials(db, user);
    expect(sendEmail).toHaveBeenCalledOnce();
    // Must be old, so a later download request is not mistaken for a repeat.
    expect(updateOne.mock.calls[0][1].$setOnInsert.requestedAt.getTime()).toBe(0);
  });

  it("links to the videos and records successful delivery", async () => {
    await sendSetupTutorials(db, user);
    expect(vi.mocked(sendEmail).mock.calls[0][0].html).toContain("playlist?list=PLVJjwjFozP1w");
    expect(updateOne.mock.calls[1][1].$set.completedAt).toBeInstanceOf(Date);
  });

  it("does not greet someone by a name guessed from their email address", async () => {
    await sendSetupTutorials(db, { ...user, name: "sam" });
    expect(vi.mocked(sendEmail).mock.calls[0][0].html).toContain("You’re all set!</h1>");
  });

  it("releases a failed tutorial claim", async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(false);
    await expect(sendSetupTutorials(db, user)).rejects.toThrow();
    expect(updateOne.mock.calls[1][1]).toEqual({ $unset: { claimedAt: "" } });
  });
});
