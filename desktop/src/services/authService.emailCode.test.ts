import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const request = { email: "pat@church.org", requestId: "req-1", apiBase: "http://localhost:3004" };
const signedIn = {
  success: true,
  needsProfile: true,
  user: { id: "u1", name: "pat", email: "pat@church.org", plan: "free" },
  deviceId: "d1",
  deviceSecret: "s1",
};

/** Answer sign-in calls by path; anything the app does on the side gets an empty reply. */
function serve(answers: Record<string, () => Response>) {
  const fetchMock = vi.fn(async (url: RequestInfo | URL, _init?: RequestInit) => {
    const path = Object.keys(answers).find((key) => String(url).endsWith(key));
    return path ? answers[path]() : reply(200, {});
  });
  vi.stubGlobal("fetch", fetchMock);
  return (path: string) => {
    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith(path));
    return { headers: call?.[1]?.headers as Record<string, string>, body: JSON.parse(String(call?.[1]?.body)) };
  };
}

describe("email code sign-in", () => {
  let auth: typeof import("./authService");

  beforeEach(async () => {
    store.clear();
    vi.stubGlobal("localStorage", {
      get length() { return store.size; },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    vi.resetModules();
    auth = await import("./authService");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the server's message when a code can't be sent", async () => {
    serve({ "/email-code/request": () => reply(429, { error: "too_many_codes", message: "Too many codes." }) });
    expect(await auth.requestEmailCode("pat@church.org")).toEqual({ success: false, error: "Too many codes." });
  });

  it("asks for the authenticator code without signing in", async () => {
    serve({ "/email-code/verify": () => reply(200, { requiresTwoFactor: true }) });
    expect(await auth.verifyEmailCode(request, "123456")).toEqual({ status: "two_factor" });
    expect(auth.isProfileSetupPending("u1")).toBe(false);
  });

  it("passes on why a code was refused", async () => {
    serve({ "/email-code/verify": () => reply(401, { error: "wrong_code", message: "Not right." }) });
    expect(await auth.verifyEmailCode(request, "123456")).toEqual({ status: "error", error: "Not right.", code: "wrong_code" });
  });

  it("keeps asking a new account for its name until it is saved", async () => {
    let saveWorks = false;
    const sent = serve({
      "/email-code/verify": () => reply(200, signedIn),
      "/account-setup": () => saveWorks
        ? reply(200, { success: true, name: "Pat Lee", churchName: "Hope Chapel" })
        : reply(500, { message: "Try again." }),
    });
    expect((await auth.verifyEmailCode(request, "123456")).status).toBe("signed_in");
    expect(auth.isProfileSetupPending("u1")).toBe(true);
    expect(auth.isProfileSetupPending("someone-else")).toBe(false);

    expect(await auth.saveAccountSetup({ name: "Pat Lee" })).toEqual({ success: false, error: "Try again." });
    expect(auth.isProfileSetupPending("u1")).toBe(true);

    saveWorks = true;
    const saved = await auth.saveAccountSetup({ name: "Pat Lee", churchName: "Hope Chapel" });
    expect(saved).toMatchObject({ success: true, user: { id: "u1", name: "Pat Lee", churchName: "Hope Chapel" } });
    expect(auth.isProfileSetupPending("u1")).toBe(false);
    expect(sent("/account-setup").headers).toMatchObject({ "X-Device-Id": "d1", "X-Device-Secret": "s1" });
  });
});
