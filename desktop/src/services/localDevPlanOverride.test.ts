import { describe, expect, it } from "vitest";

import {
  LOCAL_DEV_PLAN_OPTIONS,
  isLocalDevAdmin,
  isLocalDevelopment,
  localDevPlanTier,
  normalizeLocalDevPlan,
} from "./localDevPlanOverride";

describe("local development plan override", () => {
  it("is available to the local test account and to admin accounts on a local dev origin", () => {
    const localAdmin = { email: "ADMIN@gmail.com" };
    const productionAdmin = { email: "admin@makechurcheazy.com", role: "admin" };
    const user = { email: "user@gmail.com", role: "user" };

    expect(isLocalDevAdmin(localAdmin, { dev: true, hostname: "localhost" })).toBe(true);
    expect(isLocalDevAdmin(productionAdmin, { dev: true, hostname: "localhost" })).toBe(true);
    expect(isLocalDevAdmin(user, { dev: true, hostname: "localhost" })).toBe(false);
  });

  it("never turns on in a release build or on a hosted origin, even for an admin", () => {
    const admin = { email: "admin@makechurcheazy.com", role: "admin" };

    expect(isLocalDevAdmin(admin, { dev: false, hostname: "localhost" })).toBe(false);
    expect(isLocalDevAdmin(admin, { dev: false, hostname: "tauri.localhost" })).toBe(false);
    expect(isLocalDevAdmin(admin, { dev: true, hostname: "makechurcheazy.com" })).toBe(false);
    expect(isLocalDevelopment({ dev: false, hostname: "127.0.0.1" })).toBe(false);
  });

  it("recognizes loopback and Tauri localhost origins", () => {
    expect(isLocalDevelopment({ dev: true, hostname: "127.0.0.1" })).toBe(true);
    expect(isLocalDevelopment({ dev: true, hostname: "tauri.localhost" })).toBe(true);
    expect(isLocalDevelopment({ dev: true, hostname: "app.makechurcheazy.com" })).toBe(false);
  });

  it("offers Free trial, Free, Basic and Growth", () => {
    expect(LOCAL_DEV_PLAN_OPTIONS.map((option) => option.label)).toEqual(["Free trial", "Free", "Basic", "Growth"]);
  });

  it("maps the test labels to plan tiers, with a trial counting as Growth", () => {
    expect(normalizeLocalDevPlan("trial")).toBe("trial");
    expect(normalizeLocalDevPlan("free")).toBe("free");
    expect(normalizeLocalDevPlan("pro")).toBe("basic");
    expect(normalizeLocalDevPlan("growth")).toBe("growth");
    expect(normalizeLocalDevPlan("unknown")).toBeNull();
    expect(localDevPlanTier("trial")).toBe("growth");
    expect(localDevPlanTier("basic")).toBe("basic");
    expect(localDevPlanTier(null)).toBeNull();
  });
});
