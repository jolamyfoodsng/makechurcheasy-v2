import { describe, expect, it, vi } from "vitest";

const campaigns = [
  {
    _id: "c2",
    subject: "🎙️ Free Live Q&A — Ask the Make Church Eazy Team",
    nickname: "live-qa",
    status: "sending",
    stats: { recipients: 610, sent: 198, failed: 1, skippedOptOut: 0, capped: false },
    engagement: { delivered: 198, opened: 9, clicked: 0 },
    dripBatchSize: 100,
    nextBatchAt: "2026-12-17T17:45:00.000Z",
    sendStartedAt: "2026-12-17T16:57:37.814Z",
    createdAt: "2026-12-17T16:57:37.814Z",
  },
  {
    _id: "c1",
    subject: "Our mistake: here's the email we meant to send",
    nickname: null,
    status: "sent",
    stats: { recipients: 50, sent: 49, failed: 1, skippedOptOut: 0, capped: false },
    engagement: { delivered: 49, opened: 4, clicked: 0 },
    dripBatchSize: null,
    nextBatchAt: null,
    sendStartedAt: "2026-12-17T16:50:08.985Z",
    createdAt: "2026-12-17T16:50:08.985Z",
  },
];

vi.mock("./broadcastEmail", () => ({ listBroadcastCampaigns: async () => campaigns }));
vi.mock("./broadcastTracking", () => ({
  getBroadcastBatches: async () => [
    { number: 1, startedAt: "2026-12-17T16:57:37.000Z", sent: 99, failed: 1, opened: 7, clicked: 0 },
    { number: 2, startedAt: "2026-12-17T17:15:30.000Z", sent: 99, failed: 0, opened: 2, clicked: 0 },
  ],
}));
vi.mock("./telegramAdminUsers", () => ({ runUserCommand: async () => null, isAdminUser: () => true, USER_COMMAND_HELP: [] }));

import { runAdminCommand } from "./telegramAdminBot";

describe("/email", () => {
  it("lists the latest campaigns", async () => {
    const text = await runAdminCommand({} as never, "email", []);
    expect(text).toContain("live-qa");
    expect(text).toContain("198/610");
    expect(text).toContain("/email 1");
  });

  it("shows one campaign by nickname with its batches", async () => {
    const text = await runAdminCommand({} as never, "email", ["live-qa"]);
    expect(text).toContain("Opened: <b>9</b>");
    expect(text).toContain("Batches: <b>2 of 7</b>");
    expect(text).toContain("Batch 1");
  });

  it("finds a campaign by number and by words in the subject", async () => {
    expect(await runAdminCommand({} as never, "email", ["2"])).toContain("Our mistake");
    expect(await runAdminCommand({} as never, "email", ["mistake"])).toContain("Sent: <b>49</b>");
  });

  it("says so when nothing matches", async () => {
    expect(await runAdminCommand({} as never, "email", ["nope"])).toContain("No campaign matches");
  });
});
