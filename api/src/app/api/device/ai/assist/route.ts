import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth";
import { apiLimiter } from "@/lib/rateLimit";
import { checkAndApplyScheduledDowngrade } from "@/lib/scheduledDowngrade";
import { chargeVerseAiTime, getTranscriptionBalanceSummary } from "@/lib/transcriptionCredits";
import {
  AI_ASSIST_SECONDS,
  buildAiAssistMessages,
  cleanAiAssistText,
  isAiAssistTask,
} from "@/lib/aiAssist";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Device-Id, X-Device-Secret, Authorization, X-App-Version",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * POST /api/device/ai/assist  { task, title, text }
 * Summaries for Worship and Notes. Paid for with the Verse AI time balance, taken only after
 * the answer is ready, so a failed request costs nothing.
 *
 * Needs AI_ASSIST_API_KEY on the server (AI_ASSIST_BASE_URL and AI_ASSIST_MODEL are optional).
 */
export async function POST(req: NextRequest) {
  try {
    const rl = apiLimiter.check(req);
    if (!rl.ok) {
      return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429, headers: CORS_HEADERS });
    }

    const authUser = await getAuthUserFromRequest(req);
    if (!authUser?.mongoUser?._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: CORS_HEADERS });
    }
    const userId = authUser.mongoUser._id.toString();
    const mongoUser = await checkAndApplyScheduledDowngrade(userId, authUser.mongoUser);

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (!isAiAssistTask(body.task)) {
      return NextResponse.json({ error: "Unknown AI task" }, { status: 400, headers: CORS_HEADERS });
    }
    const text = cleanAiAssistText(body.text);
    if (text.length < 20) {
      return NextResponse.json({ error: "There is not enough text to summarize." }, { status: 400, headers: CORS_HEADERS });
    }
    const title = typeof body.title === "string" ? body.title : "";

    const apiKey = process.env.AI_ASSIST_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "AI summaries are not switched on yet." }, { status: 503, headers: CORS_HEADERS });
    }

    const balance = await getTranscriptionBalanceSummary(userId, mongoUser);
    if (!balance.unlimited && balance.totalAvailableSeconds < AI_ASSIST_SECONDS) {
      return NextResponse.json(
        { error: "Not enough Verse AI time left.", reason: "TRANSCRIPTION_CREDITS_EXHAUSTED", balance },
        { status: 402, headers: CORS_HEADERS },
      );
    }

    const baseUrl = (process.env.AI_ASSIST_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.AI_ASSIST_MODEL || "gpt-4o-mini",
        messages: buildAiAssistMessages(body.task, title, text),
        temperature: 0.3,
        max_tokens: 500,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      console.error("[device/ai/assist] model error:", response.status);
      return NextResponse.json({ error: "The AI could not answer right now. Nothing was charged." }, { status: 502, headers: CORS_HEADERS });
    }
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const answer = String(data?.choices?.[0]?.message?.content ?? "").trim();
    if (!answer) {
      return NextResponse.json({ error: "The AI gave no answer. Nothing was charged." }, { status: 502, headers: CORS_HEADERS });
    }

    const charged = await chargeVerseAiTime({
      userId,
      seconds: AI_ASSIST_SECONDS,
      source: "ai_generation",
      description: body.task === "summarize-song" ? "AI song summary" : "AI note summary",
      metadata: { feature: "ai_assist", task: body.task },
      mongoUser,
    });

    return NextResponse.json(
      { success: true, answer, secondsUsed: AI_ASSIST_SECONDS, balance: charged.balance ?? balance },
      { headers: CORS_HEADERS },
    );
  } catch (error) {
    console.error("[device/ai/assist] Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500, headers: CORS_HEADERS });
  }
}
