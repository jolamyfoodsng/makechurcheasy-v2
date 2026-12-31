import { ImageResponse } from "next/og";
import { NextRequest, NextResponse } from "next/server";
import { announcementThumbnail } from "@/lib/tutorialSync";

/**
 * The picture shown in the "new tutorial" announcement: the video's thumbnail with a strip below it.
 * The apps already installed can only show a picture, so the badge and button are drawn into it.
 * Public, like the thumbnail itself; only a YouTube id is accepted, so it cannot fetch other addresses.
 */
export async function GET(req: NextRequest) {
  const videoId = req.nextUrl.searchParams.get("v") ?? "";
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return NextResponse.json({ error: "Unknown video" }, { status: 400 });
  }
  const thumbnail = await announcementThumbnail(videoId);

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#0f1115" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumbnail} width={1280} height={720} style={{ objectFit: "cover" }} alt="" />
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between", padding: "0 32px" }}>
          <div style={{ display: "flex", background: "#ffd400", color: "#111", borderRadius: 999, padding: "14px 30px", fontSize: 30 }}>
            NEW TUTORIAL
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, background: "#2563eb", color: "#fff", borderRadius: 999, padding: "18px 40px", fontSize: 36 }}>
            <svg width="24" height="30" viewBox="0 0 24 30"><path d="M0 0L24 15L0 30Z" fill="#fff" /></svg>
            Watch now
          </div>
        </div>
      </div>
    ),
    { width: 1280, height: 832, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
