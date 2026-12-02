import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BLANK_FULLSCREEN } from "../blankTheme";
import type { ThemeLayout } from "../types";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import LayerPanel, { MEDIA_BROWSER_Z_INDEX, MEDIA_PREVIEW_COUNT, pickPreviewMedia, type LayerMediaItem } from "./LayerPanel";
import { themeMediaUrl } from "./mediaUrl";

const render = (layout: ThemeLayout, selectedId: string) =>
  renderToStaticMarkup(<LayerPanel layout={layout} selectedId={selectedId} onSelect={() => undefined} onChange={() => undefined} />);

describe("layer inspector order", () => {
  it("puts quick changes first and keeps name, what it shows and position under Advanced options", () => {
    const html = render(BLANK_FULLSCREEN, "verse");
    const quick = html.indexOf("Text colour");
    const advanced = html.indexOf("Advanced options");
    expect(quick).toBeGreaterThan(-1);
    expect(advanced).toBeGreaterThan(quick);
    expect(html.indexOf("Font")).toBeLessThan(advanced);
    expect(html.indexOf("Background bar behind the text")).toBeLessThan(advanced);
    for (const label of ["Layer name (only you see it)", "Shows", "Exact position &amp; size", "Opacity (0–1)", "Smallest size"]) {
      expect(html.indexOf(label)).toBeGreaterThan(advanced);
    }
    // Closed until opened.
    expect(html).toMatch(/<details class="le-advanced">/);
  });

  it("shows the bar colour only while the background bar is on", () => {
    const withBar: ThemeLayout = {
      ...BLANK_FULLSCREEN,
      layers: BLANK_FULLSCREEN.layers.map((l) => (l.id === "verse" ? { ...l, style: { ...l.style, fill: "#112233" } } : l)),
    };
    expect(render(withBar, "verse")).toContain("Bar colour");
    expect(render(BLANK_FULLSCREEN, "verse")).not.toContain("Bar colour");
  });
});

describe("quick position and background off", () => {
  it("shows labelled position buttons above the verse number colour", () => {
    const html = renderToStaticMarkup(
      <LayerPanel layout={BLANK_FULLSCREEN} selectedId="verse" onSelect={() => undefined} onChange={() => undefined} onAlign={() => undefined} />,
    );
    const pos = html.indexOf("Position on screen");
    expect(pos).toBeGreaterThan(-1);
    expect(pos).toBeLessThan(html.indexOf("Verse number colour"));
    expect(pos).toBeLessThan(html.indexOf("Advanced options"));
    for (const label of ["Across", "Up and down", "Move to the left", "Move to the bottom", "Align", "Letters", "Style"]) {
      expect(html).toContain(label);
    }
  });

  it("offers Off for the background and says it is see-through", () => {
    const off: ThemeLayout = {
      ...BLANK_FULLSCREEN,
      layers: BLANK_FULLSCREEN.layers.map((l) => (l.id === "bg" ? { ...l, style: { ...l.style, fill: "transparent" } } : l)),
    };
    expect(render(BLANK_FULLSCREEN, "bg")).toContain(">Off</button>");
    expect(render(off, "bg")).toContain("No background. It is see-through");
  });
});

describe("theme background picture and video picker", () => {
  const pictures: LayerMediaItem[] = Array.from({ length: 6 }, (_, index) => ({
    id: `pic-${index + 1}`,
    name: `picture-${index + 1}`,
    type: "image",
    url: `https://media.example/picture-${index + 1}.jpg`,
  }));
  const withPicture = (item: LayerMediaItem): ThemeLayout => ({
    ...BLANK_FULLSCREEN,
    layers: BLANK_FULLSCREEN.layers.map((l) => (l.id === "bg" ? { ...l, style: { ...l.style, src: themeMediaUrl(item), videoSrc: undefined } } : l)),
  });
  const renderBg = (layout: ThemeLayout) => renderToStaticMarkup(
    <LayerPanel layout={layout} selectedId="bg" onSelect={() => undefined} onChange={() => undefined} mediaItems={pictures} onPickMedia={async () => ({ added: [], notAdded: [] })} />,
  );
  const themeBgHtml = (html: string) => {
    const start = html.indexOf("THEME BACKGROUND");
    const end = html.indexOf('class="le-section', start);
    return html.slice(start, end === -1 ? undefined : end);
  };

  it("shows only the first three pictures and a button for the full list and upload", () => {
    const html = themeBgHtml(renderBg(withPicture(pictures[0]!)));
    expect(html).toContain("From your Media Library");
    expect(html.match(/class="le-media[ "]/g)).toHaveLength(MEDIA_PREVIEW_COUNT);
    expect(html).toContain("picture-3");
    expect(html).not.toContain("picture-4");
    expect(html).toContain("See all 6 pictures or upload");
    // Upload and the address field moved into the dialog.
    expect(html).not.toContain("Add a picture from this computer");
    expect(html).not.toContain("Or a picture address");
  });

  it("hides the theme background box while another layer is selected", () => {
    expect(render(BLANK_FULLSCREEN, "verse")).not.toContain("THEME BACKGROUND");
    expect(render(BLANK_FULLSCREEN, "bg")).toContain("THEME BACKGROUND");
  });

  it("has no colour field for a picture background", () => {
    const html = themeBgHtml(renderBg(withPicture(pictures[0]!)));
    expect(html).not.toContain("Colour under it");
    expect(themeBgHtml(render(BLANK_FULLSCREEN, "bg"))).toContain("Colour");
  });
});

describe("pickPreviewMedia", () => {
  const items = Array.from({ length: 5 }, (_, index) => ({ id: `m${index}`, url: `https://media.example/${index}.jpg` }));

  it("takes the first few items", () => {
    expect(pickPreviewMedia(items, undefined, 3).map((i) => i.id)).toEqual(["m0", "m1", "m2"]);
    expect(pickPreviewMedia(items, themeMediaUrl(items[1]!), 3).map((i) => i.id)).toEqual(["m0", "m1", "m2"]);
  });

  it("puts the one in use first when it is further down the list", () => {
    expect(pickPreviewMedia(items, themeMediaUrl(items[4]!), 3).map((i) => i.id)).toEqual(["m4", "m0", "m1"]);
  });

  it("ignores an address that isn't in the list", () => {
    expect(pickPreviewMedia(items, "https://elsewhere.example/x.jpg", 3).map((i) => i.id)).toEqual(["m0", "m1", "m2"]);
  });
});

describe("media browser dialog", () => {
  it("sits above the full-window theme editor", () => {
    const css = readFileSync(resolve(__dirname, "../../../App.css"), "utf8");
    const editorZ = Number(/\.tc-editor\s*\{[^}]*?z-index:\s*(\d+)/.exec(css)?.[1]);
    expect(editorZ).toBeGreaterThan(0);
    expect(MEDIA_BROWSER_Z_INDEX).toBeGreaterThan(editorZ);
  });
});
