import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { emailObsPasswordHelp, isObsPasswordProblem } from "./obsPasswordEmail";
import { sendEmail } from "./emailTemplates";
import { verifyUnsubscribeToken } from "./emailUnsubscribe";

vi.mock("./mongodb", () => ({ default: Promise.resolve({}) }));
vi.mock("./emailTemplates", async (importOriginal) => ({
  ...await importOriginal<typeof import("./emailTemplates")>(),
  sendEmail: vi.fn(),
}));

const updateOne = vi.fn();
const deleteOne = vi.fn();
const db = { collection: () => ({ updateOne, deleteOne }) } as unknown as Db;
const user = { id: "u1", email: "sam@example.org", name: "Samuel Ojo", emailVerified: true };
const props = { area: "obs_connect", reason: "OBS did not accept the password. Check it in Tools → WebSocket Server Settings.", step: "Connecting by hand" };
const now = new Date("2026-12-30T06:00:00Z");
const send = (u: object = {}, p: object = {}, at = now) => emailObsPasswordHelp(db, { ...user, ...u }, "app_problem", { ...props, ...p }, at, now);

describe("OBS password email", () => {
  beforeEach(() => {
    updateOne.mockReset().mockResolvedValue({ modifiedCount: 0, upsertedCount: 1 });
    deleteOne.mockReset();
    vi.mocked(sendEmail).mockReset().mockResolvedValue(true);
  });

  it("knows a refused password in every wording, and nothing else", () => {
    for (const reason of [props.reason, "Authentication failed.", "OBS WebSocket authentication failed. Please check your OBS WebSocket password"]) {
      expect(isObsPasswordProblem("app_problem", { area: "obs_connect", reason })).toBe(true);
    }
    expect(isObsPasswordProblem("app_problem", { area: "obs_connect", reason: "OBS is not running" })).toBe(false);
    expect(isObsPasswordProblem("app_problem", { area: "sign_in", reason: "Wrong password" })).toBe(false);
    expect(isObsPasswordProblem("app_started", props)).toBe(false);
    expect(isObsPasswordProblem("app_problem", { area: "obs_connect" })).toBe(false);
  });

  it("sends the steps, the video and a working unsubscribe link", async () => {
    expect(await send()).toBe(true);
    const mail = vi.mocked(sendEmail).mock.calls[0][0];
    expect(mail.to).toBe("sam@example.org");
    expect(mail.html).toContain("Hi Samuel,");
    expect(mail.html).toContain("Enable Authentication");
    expect(mail.html).toContain("youtu.be/i-WnFFnuCMA");
    expect(verifyUnsubscribeToken(decodeURIComponent(mail.html.match(/unsubscribe\?token=([^"]+)/)![1]))).toBe("u1");
  });

  it("sends once however often they retry", async () => {
    updateOne.mockRejectedValueOnce({ code: 11000 });
    expect(await send()).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(updateOne.mock.calls[0][0].sentAt.$lte.toISOString()).toBe("2026-11-30T06:00:00.000Z");
  });

  it("leaves out people who should not get it, and old problems", async () => {
    await send({ emailVerified: false });
    await send({ emailPreferences: { marketing: false } });
    await send({ emailPreferences: { emailBounced: true } });
    await send({ email: "" });
    await send({}, { reason: "OBS is not running" });
    await send({}, {}, new Date("2026-12-28T06:00:00Z"));
    expect(updateOne).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("can try again after a failed delivery, and never throws", async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce(false);
    expect(await send()).toBe(false);
    expect(deleteOne).toHaveBeenCalledWith({ _id: "u1", sentAt: now });
    updateOne.mockRejectedValueOnce(new Error("db down"));
    expect(await send()).toBe(false);
  });
});
