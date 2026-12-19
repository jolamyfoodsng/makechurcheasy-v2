import { describe, expect, it } from "vitest";
import { creditsToMinutes, formatAiTime } from "./aiTime";

describe("formatAiTime", () => {
  it("shows hours and minutes", () => expect(formatAiTime(450)).toBe("7h 30m"));
  it("drops the minutes on a whole hour", () => expect(formatAiTime(600)).toBe("10h"));
  it("shows minutes under an hour", () => expect(formatAiTime(45)).toBe("45m"));
  it("never goes below zero", () => expect(formatAiTime(-5)).toBe("0m"));
});

describe("creditsToMinutes", () => {
  it("is one minute per credit at the default price", () => expect(creditsToMinutes(120, 1)).toBe(120));
  it("follows a different price", () => expect(creditsToMinutes(120, 2)).toBe(60));
  it("is zero when the price is unknown", () => expect(creditsToMinutes(120, 0)).toBe(0));
});
