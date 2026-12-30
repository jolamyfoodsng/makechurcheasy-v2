import "../../i18n";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import DockBroadcastTab, { HoursHelp } from "./DockBroadcastTab";
import { getMultistreamUsageInfo } from "../../services/broadcastUsageService";
import { ChannelDialog } from "./DockBroadcastDialogs";

vi.mock("../dockObsClient", () => ({
  dockObsClient: {
    isConnected: true,
    getStreamStatus: vi.fn().mockResolvedValue({ outputActive: false, outputTimecode: "00:00:00" }),
    setStreamServiceSettings: vi.fn().mockResolvedValue(undefined),
    startStream: vi.fn().mockResolvedValue(undefined),
    stopStream: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("DockBroadcastTab", () => {
  const html = renderToStaticMarkup(<DockBroadcastTab />);

  it("shows the connection, the profile, its channels and one main button", () => {
    expect(html).toContain("Multi-Stream");
    expect(html).toContain("OBS connected");
    expect(html).toContain("Sunday");
    expect(html).toContain("Church Main YouTube");
    expect(html).toContain("Church Facebook Page");
    expect(html).toContain("Add a stream key to go live");
    expect(html.match(/dock-ms__primary/g)).toHaveLength(1);
    expect(html).toContain("Sync with OBS");
  });

  it("asks for a stream key on each channel that has none", () => {
    expect(html).toContain('aria-label="Add stream key for Church Main YouTube"');
    expect(html).toContain('aria-label="Add stream key for Church Facebook Page"');
  });

  it("shows the Free plan's one channel, and leaves adding profiles to the app", () => {
    expect(html).toContain("1 channel");
    expect(html).not.toContain("New Profile");
  });

  it("explains when hours are used, once the label is clicked", () => {
    const usage = getMultistreamUsageInfo(20);
    const closed = renderToStaticMarkup(<HoursHelp state="unused" usage={usage} open={false} onToggle={() => undefined} />);
    expect(closed).toContain("Not using hours");
    expect(closed).not.toContain("two or more channels");
    const open = renderToStaticMarkup(<HoursHelp state="unused" usage={usage} open onToggle={() => undefined} />);
    expect(open).toContain("This stream uses no hours");
    expect(open).toContain("two or more channels");
    expect(open).toContain("of 20h left this month");
  });

  it("never shows server addresses, vendor names or the forbidden word", () => {
    expect(html).not.toContain("rtmp");
    expect(html.toLowerCase()).not.toContain("cloudflare");
    expect(html.toLowerCase()).not.toContain(["sanc", "tuary"].join(""));
  });

  it("hides the stream key in the channel form until Show is pressed", () => {
    const form = renderToStaticMarkup(
      <ChannelDialog
        channel={{ id: "c", name: "Main", platform: "youtube", streamKey: "abcd", serverUrl: "auto", enabled: true }}
        focusKey
        onSave={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(form).toContain('type="password"');
    expect(form).toContain("Show stream key");
    // The key is already there, so the help starts folded; Advanced settings always does.
    expect(form).not.toContain("Open YouTube Studio");
    expect(form).toContain("Advanced settings");
  });

  it("never blocks Save because of an address that was saved earlier", () => {
    const form = renderToStaticMarkup(
      <ChannelDialog
        channel={{ id: "c", name: "Main", platform: "custom", streamKey: "k", serverUrl: "live.example.com/app", enabled: true }}
        onSave={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(form).toContain("live.example.com/app");
    expect(form).not.toMatch(/disabled=""/);
    expect(form).not.toContain("Start the address with");
  });

  it("walks a new channel through finding its key", () => {
    const form = renderToStaticMarkup(<ChannelDialog channel={null} onSave={() => undefined} onClose={() => undefined} />);
    expect(form).toContain("Add channel");
    expect(form).toContain("Where do I find my key?");
    expect(form).toContain("Open YouTube Studio");
    expect(form).toContain("Copy the stream key and paste it above.");
  });
});
