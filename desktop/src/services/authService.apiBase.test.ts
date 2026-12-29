import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatPairingCodeForDisplay,
  normalizePairingCode,
  resolveDeviceApiBaseCandidates,
  resolvePairingApiBaseCandidates,
} from "./authService";

/** Load the service as built for one server, so results don't depend on this computer's .env files. */
async function loadForServer(apiUrl: string) {
  vi.resetModules();
  vi.stubEnv("VITE_AUTH_API_URL", apiUrl);
  return import("./authService");
}

describe("auth service device API base selection", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses only production when the session was paired on production", () => {
    expect(resolveDeviceApiBaseCandidates("https://api.makechurcheazy.com")).toEqual([
      "https://api.makechurcheazy.com",
    ]);
  });

  it("keeps an explicit local API isolated from production", async () => {
    const local = await loadForServer("http://localhost:3004");
    expect(local.resolveDeviceApiBaseCandidates("http://localhost:3004")).toEqual([
      "http://localhost:3004",
    ]);
  });

  it("falls back to production when a production app holds an old local session", async () => {
    const production = await loadForServer("https://api.makechurcheazy.com");
    expect(production.resolveDeviceApiBaseCandidates("http://localhost:3004")).toEqual([
      "http://localhost:3004",
      "https://api.makechurcheazy.com",
    ]);
  });

  it("normalizes trailing slashes before comparing API bases", () => {
    expect(resolveDeviceApiBaseCandidates("https://api.makechurcheazy.com/")).toEqual([
      "https://api.makechurcheazy.com",
    ]);
  });
});

describe("pairing code normalization", () => {
  it("accepts spaces, hyphens, lowercase text, and copied Unicode spacing", () => {
    expect(normalizePairingCode("r 5 h n\u00a0u-l b d")).toBe("R5HNULBD");
  });

  it("formats the canonical code only for display", () => {
    expect(formatPairingCodeForDisplay("R5HNULBD")).toBe("R5HN-ULBD");
  });

  it("tries the dashboard proxy only for pairing redemption", () => {
    expect(resolvePairingApiBaseCandidates("https://api.makechurcheazy.com")).toEqual([
      "https://api.makechurcheazy.com",
      "https://makechurcheazy.com",
    ]);
  });

  it("keeps local pairing traffic local", () => {
    expect(resolvePairingApiBaseCandidates("http://localhost:3004")).toEqual([
      "http://localhost:3004",
      "http://localhost:4000",
    ]);
  });
});
