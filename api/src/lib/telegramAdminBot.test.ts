import { describe, expect, it } from "vitest";
import { buildHelpMessage, isAuthorizedChat, parseCommand } from "./telegramAdminBot";

describe("telegram admin bot", () => {
  it("parses commands, args and @bot suffixes", () => {
    expect(parseCommand("/paid week")).toEqual({ command: "paid", args: ["week"] });
    expect(parseCommand("/Today@MceBot")).toEqual({ command: "today", args: [] });
    expect(parseCommand("hello")).toBeNull();
  });

  it("only answers the configured chats", () => {
    expect(isAuthorizedChat(123, { TELEGRAM_CHAT_ID: "123" })).toBe(true);
    expect(isAuthorizedChat(999, { TELEGRAM_CHAT_ID: "123" })).toBe(false);
    expect(isAuthorizedChat(999, { TELEGRAM_CHAT_ID: "123", TELEGRAM_ADMIN_CHAT_IDS: "999, 5" })).toBe(true);
    expect(isAuthorizedChat(1, {})).toBe(false);
  });

  it("lists every command in help without the banned word", () => {
    const help = buildHelpMessage();
    expect(help).toContain("/paid");
    expect(help.toLowerCase()).not.toContain("sanctuary");
  });
});

import { isAdminUser, isUserCommand, runUserCommand } from "./telegramAdminUsers";

describe("telegram admin user commands", () => {
  it("recognises user and edit commands", () => {
    for (const c of ["find", "user", "setemail", "suspend", "confirm"]) expect(isUserCommand(c)).toBe(true);
    for (const c of ["today", "paid", "deleteuser"]) expect(isUserCommand(c)).toBe(false);
  });

  it("only treats listed telegram user ids as admins", () => {
    expect(isAdminUser(1, { TELEGRAM_ADMIN_USER_IDS: "1, 2" })).toBe(true);
    expect(isAdminUser(3, { TELEGRAM_ADMIN_USER_IDS: "1, 2" })).toBe(false);
    expect(isAdminUser(1, {})).toBe(false);
  });

  it("refuses everything before touching the database when not allowed", async () => {
    const db = {} as never;
    const off = await runUserCommand(db, "setemail", ["a@b.com", "c@d.com"], { fromId: "1", chatId: "1", env: {} });
    expect(off).toContain("switched off");
    const denied = await runUserCommand(db, "user", ["x"], { fromId: "9", chatId: "9", env: { TELEGRAM_ADMIN_USER_IDS: "1" } });
    expect(denied).toContain("not allowed");
    expect(await runUserCommand(db, "today", [], { fromId: "1", chatId: "1", env: {} })).toBeNull();
  });
});
