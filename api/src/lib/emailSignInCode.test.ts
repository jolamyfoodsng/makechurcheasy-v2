import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "mongodb";
import {
  CODE_TTL_MS,
  MAX_CODE_ATTEMPTS,
  checkSignInCode,
  consumeSignInCode,
  createSignInCode,
  normalizeSignInEmail,
  type SignInCodeRecord,
} from "./emailSignInCode";

/** Just enough of the collection for these helpers. */
function fakeDb() {
  const rows: SignInCodeRecord[] = [];
  const matches = (row: SignInCodeRecord, filter: Record<string, unknown>) =>
    Object.entries(filter).every(([key, want]) => {
      const have = row[key as keyof SignInCodeRecord];
      if (want && typeof want === "object") {
        return Object.entries(want).every(([op, limit]) =>
          op === "$gt" ? have > limit : op === "$gte" ? have >= limit : op === "$lt" ? have < limit : false);
      }
      return have === want;
    });
  const db = {
    collection: () => ({
      createIndex: async () => "ok",
      countDocuments: async (filter: Record<string, unknown>) => rows.filter((r) => matches(r, filter)).length,
      insertOne: async (row: SignInCodeRecord) => { rows.push(row); },
      findOneAndUpdate: async (filter: Record<string, unknown>) => {
        const row = rows.find((r) => matches(r, filter));
        if (row) row.attempts += 1;
        return row ? { ...row } : null;
      },
      updateOne: async (filter: Record<string, unknown>) => {
        const row = rows.find((r) => matches(r, filter));
        if (row) row.used = true;
        return { modifiedCount: row ? 1 : 0 };
      },
    }),
  } as unknown as Db;
  return { db, rows };
}

const email = "pat@church.org";
const now = new Date("2026-01-04T09:00:00Z");
const later = (ms: number) => new Date(now.getTime() + ms);
const wrongFor = (code: string) => (code === "111111" ? "222222" : "111111");

describe("email sign-in codes", () => {
  beforeEach(() => { process.env.AUTH_SECRET = "test-secret"; });

  it("tidies addresses and refuses unusable ones", () => {
    expect(normalizeSignInEmail("  Pat@Church.ORG ")).toBe(email);
    for (const bad of ["pat", "pat@church", "a b@church.org", "a@b.org,c@d.org", "", null, { $ne: 1 }]) {
      expect(normalizeSignInEmail(bad)).toBeNull();
    }
  });

  it("accepts the right code and never stores it readable", async () => {
    const { db, rows } = fakeDb();
    const made = (await createSignInCode(db, email, now))!;
    expect(made.code).toMatch(/^\d{6}$/);
    expect(JSON.stringify(rows)).not.toContain(`"${made.code}"`);
    expect(await checkSignInCode(db, { ...made, email }, now)).toBe("ok");
  });

  it("works only with its own request id and address", async () => {
    const { db } = fakeDb();
    const made = (await createSignInCode(db, email, now))!;
    expect(await checkSignInCode(db, { ...made, email, requestId: "other" }, now)).toBe("expired");
    expect(await checkSignInCode(db, { ...made, email: "sam@church.org" }, now)).toBe("expired");
  });

  it("stops working after too many wrong tries", async () => {
    const { db } = fakeDb();
    const made = (await createSignInCode(db, email, now))!;
    const guess = { ...made, email, code: wrongFor(made.code) };
    for (let i = 1; i < MAX_CODE_ATTEMPTS; i++) expect(await checkSignInCode(db, guess, now)).toBe("wrong");
    expect(await checkSignInCode(db, guess, now)).toBe("expired");
    expect(await checkSignInCode(db, { ...made, email }, now)).toBe("expired");
  });

  it("expires", async () => {
    const { db } = fakeDb();
    const made = (await createSignInCode(db, email, now))!;
    expect(await checkSignInCode(db, { ...made, email }, later(CODE_TTL_MS))).toBe("expired");
  });

  it("can be used up only once", async () => {
    const { db } = fakeDb();
    const made = (await createSignInCode(db, email, now))!;
    expect(await consumeSignInCode(db, made.requestId)).toBe(true);
    expect(await consumeSignInCode(db, made.requestId)).toBe(false);
    expect(await checkSignInCode(db, { ...made, email }, now)).toBe("expired");
  });

  it("limits how many codes one address is sent, without affecting others", async () => {
    const { db } = fakeDb();
    for (let i = 0; i < 5; i++) expect(await createSignInCode(db, email, now)).not.toBeNull();
    expect(await createSignInCode(db, email, now)).toBeNull();
    expect(await createSignInCode(db, "sam@church.org", now)).not.toBeNull();
    expect(await createSignInCode(db, email, later(16 * 60_000))).not.toBeNull();
  });
});
