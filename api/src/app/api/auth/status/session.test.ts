import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";

const state = vi.hoisted(() => ({ cookie: "", findOne: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (state.cookie ? { value: state.cookie } : undefined) }) }));
vi.mock("@/lib/mongodb", () => ({ default: Promise.resolve({ db: () => ({ collection: () => ({ findOne: state.findOne }) }) }) }));

import { NextRequest } from "next/server";
import { renewedSessionToken } from "@/lib/auth";
import { verifySessionToken } from "@/lib/jwt";
import { GET } from "./route";

const DAY = 86_400;
const id = "6b333c9ae352cb52da309ce9";
async function token(ageSeconds: number) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ sub: id, tokenVersion: 3 }).setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now - ageSeconds).setExpirationTime(now - ageSeconds + 7 * DAY)
    .sign(new TextEncoder().encode("test-secret"));
}
const status = () => GET(new NextRequest("http://localhost/api/auth/status"));

beforeEach(() => { process.env.AUTH_SECRET = "test-secret"; state.cookie = ""; state.findOne.mockReset(); });

describe("staying signed in", () => {
  it("says 'try again', not 'signed out', when the database does not answer", async () => {
    state.cookie = await token(60);
    state.findOne.mockRejectedValue(new Error("connection lost"));
    const response = await status();
    expect(response.status).toBe(503);
    expect(await response.json()).not.toHaveProperty("authenticated");
  });

  it("still says signed out for no cookie, and after logging out everywhere", async () => {
    expect(await (await status()).json()).toEqual({ authenticated: false });
    state.cookie = await token(60);
    state.findOne.mockResolvedValue({ _id: id, tokenVersion: 4 });
    expect(await (await status()).json()).toEqual({ authenticated: false });
  });

  it("renews a cookie over a day old with the same version, but not a new or expired one", async () => {
    state.cookie = await token(2 * DAY);
    const renewed = await verifySessionToken((await renewedSessionToken())!);
    expect(renewed).toMatchObject({ sub: id, tokenVersion: 3 });
    state.cookie = await token(60);
    expect(await renewedSessionToken()).toBeNull();
    state.cookie = await token(8 * DAY);
    expect(await renewedSessionToken()).toBeNull();
  });
});
