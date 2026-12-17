/**
 * POST /api/webhooks/telegram
 *
 * Telegram bot webhook for read-only admin questions (/today, /paid, ...).
 * Telegram sends the secret set via setWebhook in X-Telegram-Bot-Api-Secret-Token;
 * only chats listed in TELEGRAM_ADMIN_CHAT_IDS (or TELEGRAM_CHAT_ID) get answers.
 */

import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { handleTelegramUpdate, type TelegramUpdate } from "@/lib/telegramAdminBot";

function secretMatches(received: string | null): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || "";
  if (!expected || !received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!secretMatches(req.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const update = (await req.json()) as TelegramUpdate;
    const client = await clientPromise;
    await handleTelegramUpdate(client.db(), update);
  } catch (error) {
    console.error("[telegram-bot] webhook error:", error);
  }

  // Always 200 so Telegram doesn't keep retrying the same update.
  return NextResponse.json({ ok: true });
}
