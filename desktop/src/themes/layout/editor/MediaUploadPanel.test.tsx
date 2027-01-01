import "../../../i18n";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MediaUploadPanel from "./MediaUploadPanel";
import type { UploadRow } from "./mediaUpload";

const noop = () => undefined;
const render = (rows: UploadRow[], options: { busy?: boolean; inUseMediaId?: string } = {}) => renderToStaticMarkup(
  <MediaUploadPanel kind="image" rows={rows} busy={options.busy ?? false} inUseMediaId={options.inUseMediaId} onChoose={noop} onDropFiles={noop} onUse={noop} onDismiss={noop} />,
);

describe("MediaUploadPanel", () => {
  it("is one card to drop files on or click, with no separate Choose File button", () => {
    const html = render([]);
    expect(html).toContain("Drag pictures here, or click to choose a file");
    expect(html).toMatch(/<div role="button" tabindex="0"[^>]*class="le-upload__drop"/);
    expect(html).not.toContain("Choose File</button>");
    // No list until something is added.
    expect(html).not.toContain("Uploads");
  });

  it("says videos in the video dialog", () => {
    const html = renderToStaticMarkup(
      <MediaUploadPanel kind="video" rows={[]} busy={false} onChoose={noop} onDropFiles={noop} onUse={noop} onDismiss={noop} />,
    );
    expect(html).toContain("Drag videos here, or click to choose a file");
  });

  it("shows each file with its size and where it is up to", () => {
    const html = render([
      { key: "1", name: "Photo.png", size: 7.5 * 1024 * 1024, status: "adding" },
      { key: "2", name: "Cross.jpg", size: 1024 * 1024, status: "added", mediaId: "m2" },
      { key: "3", name: "Big.jpg", status: "failed", note: "Your plan's picture limit is reached" },
    ]);
    expect(html).toContain("Photo.png");
    expect(html).toContain("7.5 MB");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain("Adding to your Media Library");
    expect(html).toContain(">Use</button>");
    expect(html).toContain("Your plan&#x27;s picture limit is reached");
  });

  it("marks the file now used as the background and drops its Use button", () => {
    const html = render([{ key: "2", name: "Cross.jpg", status: "added", mediaId: "m2" }], { inUseMediaId: "m2" });
    expect(html).toContain("now the background");
    expect(html).not.toContain(">Use</button>");
  });

  it("can't be clicked or tabbed to while files are being added", () => {
    const html = render([], { busy: true });
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain("Adding pictures…");
  });
});
