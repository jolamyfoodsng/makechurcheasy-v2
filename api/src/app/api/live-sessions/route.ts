/**
 * /api/live-sessions: weekly live help sessions on Google Meet.
 *
 *   GET     the next start of each session, plus this person's booking (with the Meet link)
 *   POST    { slotId, topic, weekly } book a session (replaces an earlier booking)
 *   DELETE  cancel the booking
 *
 * Auth: session cookie (web dashboard) or X-Device-Id (desktop app).
 * The Meet links are only returned to someone who booked that session.
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthUserFromRequest } from "@/lib/auth";
import { rateLimit } from "@/lib/rateLimit";
import {
  LIVE_HELP_TOPICS,
  bookSession,
  cleanLiveHelpNote,
  cancelBooking,
  getSlot,
  getUserRegistration,
  listUpcomingSessions,
  slotDayName,
  watLabel,
  type LiveHelpTopic,
} from "@/lib/liveSessions";
import { escapeTelegramHtml, sendTelegramMessage } from "@/lib/telegramNotifications";

const limiter = rateLimit({ windowMs: 60_000, max: 20 });

const TOPIC_LABEL: Record<LiveHelpTopic, string> = {
  setup: "New, needs setup help",
  problem: "Something isn't working",
  question: "Has a question",
  other: "Something else (see note)",
};

async function authenticate(req: NextRequest) {
  const rl = limiter.check(req);
  if (!rl.ok) return { error: NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 }) };
  const authUser = await getAuthUserFromRequest(req);
  if (!authUser?.mongoUser?._id) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  return { user: authUser.mongoUser };
}

export async function GET(req: NextRequest) {
  const auth = await authenticate(req);
  if (auth.error) return auth.error;
  const registration = await getUserRegistration(auth.user._id.toString());
  return NextResponse.json(
    { sessions: listUpcomingSessions(), registration },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  const auth = await authenticate(req);
  if (auth.error) return auth.error;

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const slot = getSlot(body.slotId);
  if (!slot) return NextResponse.json({ error: "Please pick one of the sessions." }, { status: 400 });
  const topic = LIVE_HELP_TOPICS.includes(body.topic as LiveHelpTopic) ? (body.topic as LiveHelpTopic) : "question";
  const note = topic === "other" ? cleanLiveHelpNote(body.note) : "";
  if (topic === "other" && !note) {
    return NextResponse.json({ error: "Tell us a little about what you need help with." }, { status: 400 });
  }
  const email = String(auth.user.email || "").trim();
  if (!email) return NextResponse.json({ error: "Your account has no email address to send the link to." }, { status: 400 });

  const name = String(auth.user.name || auth.user.displayName || email.split("@")[0] || "there");
  const registration = await bookSession({
    userId: auth.user._id.toString(),
    email,
    name,
    slotId: slot.id,
    topic,
    note,
    weekly: body.weekly === true,
  });

  // Tell the team who is coming and what they need, so they arrive prepared.
  void sendTelegramMessage(
    [
      "🎥 <b>New live help booking</b>",
      `<b>Who:</b> ${escapeTelegramHtml(name)} (${escapeTelegramHtml(email)})`,
      `<b>Needs:</b> ${escapeTelegramHtml(TOPIC_LABEL[topic])}`,
      note ? `<b>Their note:</b> ${escapeTelegramHtml(note)}` : "",
      `<b>Session:</b> ${escapeTelegramHtml(`${slotDayName(slot)} ${watLabel(slot)} Nigerian time`)} (${escapeTelegramHtml(registration.startsAt.slice(0, 10))})`,
      body.weekly === true ? "<b>Repeats weekly</b>" : "",
    ].filter(Boolean).join("\n"),
  );

  return NextResponse.json({ registration });
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticate(req);
  if (auth.error) return auth.error;
  const removed = await cancelBooking(auth.user._id.toString());
  return NextResponse.json({ cancelled: removed > 0 });
}
