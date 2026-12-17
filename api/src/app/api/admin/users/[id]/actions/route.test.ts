import { beforeEach, describe, expect, it, vi } from "vitest";

const ADMIN_ID = "64b000000000000000000001";
const TARGET_ID = "64b000000000000000000002";

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  userUpdates: [] as unknown[],
  notifications: [] as unknown[],
  emails: [] as unknown[],
  audits: [] as unknown[],
}));

vi.mock("@/lib/adminAuth", () => ({
  requireAdmin: vi.fn(async () => ({ ok: true, adminUserId: ADMIN_ID })),
}));
vi.mock("@/lib/auditLog", () => ({ logAuditEvent: vi.fn(async (e: unknown) => { state.audits.push(e); }) }));
vi.mock("@/lib/credits", () => ({ calculateUserCredits: vi.fn() }));
vi.mock("@/lib/db", () => ({ insertCreditTransaction: vi.fn() }));
vi.mock("@/types/schemas", () => ({ CreditTransactionType: { ADMIN_GRANT: "admin_grant" } }));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn(async (n: unknown) => { state.notifications.push(n); }) }));
vi.mock("@/lib/emailTemplates", () => ({
  adminAccountActionEmail: (p: { toEmail: string; subject: string }) => ({ to: p.toEmail, subject: p.subject, html: "" }),
  sendEmail: vi.fn(async (e: unknown) => { state.emails.push(e); return true; }),
}));
vi.mock("@/lib/mongodb", () => {
  const users = {
    findOne: async () => state.user,
    updateOne: async (_filter: unknown, update: unknown) => { state.userUpdates.push(update); },
  };
  const other = { updateMany: async () => ({ modifiedCount: 0 }), deleteMany: async () => ({}) };
  const db = { collection: (name: string) => (name === "users" ? users : other) };
  return { default: Promise.resolve({ db: () => db }) };
});

import { POST } from "./route";

function call(id: string, body: unknown) {
  const req = new Request(`http://localhost/api/admin/users/${id}/actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return POST(req as never, { params: Promise.resolve({ id }) });
}

beforeEach(() => {
  state.user = { _id: TARGET_ID, email: "admin@makechurcheazy.com", role: "user" };
  state.userUpdates = [];
  state.notifications = [];
  state.emails = [];
  state.audits = [];
});

describe("POST /api/admin/users/[id]/actions", () => {
  it("makes a user an admin, logs it and tells them", async () => {
    const res = await call(TARGET_ID, { action: "make_admin", reason: "Make admin" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, role: "admin" });
    expect(state.userUpdates[0]).toMatchObject({ $set: { role: "admin", roleUpdatedBy: ADMIN_ID } });
    expect(state.audits[0]).toMatchObject({ action: "role_change", targetUserId: TARGET_ID });
    expect(state.notifications).toHaveLength(1);
    expect(state.emails[0]).toMatchObject({ to: "admin@makechurcheazy.com" });
  });

  it("removes admin access from another admin", async () => {
    state.user = { ...state.user, role: "admin" };
    const res = await call(TARGET_ID, { action: "remove_admin" });
    expect(res.status).toBe(200);
    expect(state.userUpdates[0]).toMatchObject({ $set: { role: "user" } });
  });

  it("refuses an unknown action", async () => {
    const res = await call(TARGET_ID, { action: "make_owner" });
    expect(res.status).toBe(400);
    expect(state.userUpdates).toHaveLength(0);
  });

  it("won't let an admin remove their own admin access, suspend or delete themselves", async () => {
    state.user = { _id: ADMIN_ID, role: "admin" };
    for (const action of ["remove_admin", "suspend", "delete"]) {
      const res = await call(ADMIN_ID, { action });
      expect(res.status).toBe(400);
    }
    expect(state.userUpdates).toHaveLength(0);
  });

  it("won't suspend or delete another admin until their admin access is removed", async () => {
    state.user = { ...state.user, role: "admin" };
    expect((await call(TARGET_ID, { action: "suspend" })).status).toBe(400);
    expect((await call(TARGET_ID, { action: "delete" })).status).toBe(400);
    expect(state.userUpdates).toHaveLength(0);
  });

  it("returns 404 for a missing or deleted user", async () => {
    state.user = null;
    expect((await call(TARGET_ID, { action: "make_admin" })).status).toBe(404);
    state.user = { _id: TARGET_ID, status: "deleted" };
    expect((await call(TARGET_ID, { action: "make_admin" })).status).toBe(404);
  });
});
