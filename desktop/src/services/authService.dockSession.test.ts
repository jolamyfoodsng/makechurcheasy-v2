import { afterEach, describe, expect, it, vi } from "vitest";

const session = { deviceId: "d1", deviceSecret: "secret", expiresAt: Date.now() + 1e9, user: { id: "u1", plan: "growth" } };

/** Load the service with or without the app's secure store. */
async function load(secureStore: boolean) {
  vi.resetModules();
  const page = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => page.get(k) ?? null,
    setItem: (k: string, v: string) => void page.set(k, v),
    removeItem: (k: string) => void page.delete(k),
  });
  vi.doMock("@tauri-apps/plugin-store", () => ({
    Store: {
      load: async () => {
        if (!secureStore) throw new Error("not in the app");
        return { get: async () => null, set: async () => {}, save: async () => {}, delete: async () => {} };
      },
    },
  }));
  const auth = await import("./authService");
  await auth.initAuthStore();
  return { auth, page };
}

afterEach(() => {
  vi.doUnmock("@tauri-apps/plugin-store");
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("session handed to the Dock", () => {
  it("is not copied into page storage in an app window", async () => {
    const { auth, page } = await load(true);
    auth.setAuthSession(session as never);
    expect(auth.getSession()).toEqual(session);
    expect(page.has("mce-auth-session")).toBe(false);
    expect(page.get("mce-dock-auth-user-id")).toBe("u1");
  });

  it("is still kept by the Dock inside OBS", async () => {
    const { auth, page } = await load(false);
    auth.setAuthSession(session as never);
    expect(JSON.parse(page.get("mce-auth-session")!).user.id).toBe("u1");
  });
});
