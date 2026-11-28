/**
 * The "?" beside every heading in the theme editor. It opens a dialog that
 * explains what that part of the editor does, in plain words.
 */

import { useState } from "react";
import ModalDialog from "../../../components/ModalDialog";
import { HelpCircle } from "../../../components/icons/NativeIcons";
import "./layerEditor.css";

/**
 * The theme editor is a full-window layer at z-index 99999 (`.tc-editor`), so its
 * dialogs must sit higher than ModalDialog's default to be seen.
 */
const HELP_DIALOG_Z_INDEX = 100010;

export interface EditorHelpEntry {
  title: string;
  intro: string;
  points: { label: string; text: string }[];
  tip?: string;
}

export type EditorHelpTopic =
  | "themeLibrary"
  | "settings"
  | "mainText"
  | "reference"
  | "screenSpace"
  | "lowerThird"
  | "classicAnimation"
  | "readability"
  | "themeBackground"
  | "layers"
  | "layerText"
  | "layerBox"
  | "layerImage"
  | "layerDivider"
  | "timerDigits"
  | "timerBar"
  | "positionOnScreen"
  | "fill"
  | "layerAnimation"
  | "exactPosition"
  | "textFineTuning"
  | "shape";

export const EDITOR_HELP: Record<EditorHelpTopic, EditorHelpEntry> = {
  themeLibrary: {
    title: "Theme library",
    intro: "Ready-made looks you can start from. Pick one and the preview and settings switch to it.",
    points: [
      { label: "My themes", text: "Themes you created or customised. Changes you make here are saved to that theme." },
      { label: "Built-in", text: "Ready-made themes that come with MakeChurchEazy. Editing one makes your own copy, so the original stays as it is." },
      { label: "Full screen or Lower third", text: "The list shows themes for the look you are editing. Switch looks at the top of the editor to see the other list." },
      { label: "Search", text: "Type part of a name to find a theme quickly." },
    ],
    tip: "Every theme you keep shows up in the Dock's theme menu for Bible, Worship and Notes.",
  },
  settings: {
    title: "Settings",
    intro: "Everything that changes how this theme looks. The preview in the middle updates as you change things.",
    points: [
      { label: "Tabs", text: "Text, Background, Position and Effects group the settings so you can find them quickly." },
      { label: "Full screen or Lower third", text: "The badge shows which look you are editing. Each look keeps its own settings." },
      { label: "Reset", text: "Puts this look back to how it was when you opened the editor. Undo brings your changes back." },
    ],
  },
  mainText: {
    title: "Main text",
    intro: "How the verse or lyric words look: the biggest text on the screen.",
    points: [
      { label: "Font and size", text: "Choose the typeface and how big the words are. Long verses shrink to fit, so pick the size for a normal verse." },
      { label: "Bold, italic and letters", text: "Make the words heavier or slanted, or switch to capitals." },
      { label: "Colour", text: "The colour of the words. Pick one that stands out clearly against the background." },
      { label: "Line height", text: "The space between lines. A little more space makes long verses easier to read from far away." },
    ],
    tip: "Check the preview with a long verse: the words should still be easy to read at the back of the room.",
  },
  reference: {
    title: "Reference",
    intro: "The Bible reference shown with the verse, like John 3:16, or the song part for lyrics.",
    points: [
      { label: "Size, colour and spacing", text: "How big the reference is, its colour, and the space between its letters." },
      { label: "Badge box", text: "Puts the reference in a small box: Solid, Pill or Outline. Turn it off to show the reference on its own." },
      { label: "Badge colour and radius", text: "The colour of the box and how rounded its corners are." },
    ],
  },
  screenSpace: {
    title: "Screen space",
    intro: "Where the words sit on the screen and how much room they can use.",
    points: [
      { label: "Background", text: "What is behind the words: a colour, a picture or a video. Use Change to pick one." },
      { label: "Shade", text: "A dark layer over the background picture or video so the words stay readable. Opacity sets how dark it is." },
      { label: "Safe area and padding", text: "Keeps the words away from the edges of the screen, so nothing is cut off on TVs or projectors." },
      { label: "Height", text: "How much of the screen the words may fill." },
    ],
  },
  lowerThird: {
    title: "Lower third",
    intro: "The card along the bottom of the screen, used on the live stream so the camera picture stays visible.",
    points: [
      { label: "Card colour", text: "The colour of the card behind the words." },
      { label: "Corners", text: "How rounded the card's corners are." },
      { label: "Padding", text: "The space between the words and the edge of the card." },
    ],
    tip: "Keep the card short so it does not cover faces on camera.",
  },
  classicAnimation: {
    title: "Animation",
    intro: "How the words come onto the screen and leave it.",
    points: [
      { label: "Style", text: "None, Fade or Slide Up. Fade is the calmest for church services." },
      { label: "Speed", text: "Fast, Normal or Smooth. Slower feels gentler; faster keeps up with quick songs." },
    ],
  },
  readability: {
    title: "Readability",
    intro: "Extra help so the words stay clear on busy pictures and videos.",
    points: [
      { label: "Shadow", text: "A soft shadow behind the letters. It lifts the words off light or busy backgrounds." },
      { label: "Outline", text: "A thin line around each letter, in the colour you pick. Good on video backgrounds." },
    ],
    tip: "Use one of the two, not both, for the cleanest look.",
  },
  themeBackground: {
    title: "Theme background",
    intro: "What is behind everything else in the theme. It always fills the whole screen.",
    points: [
      { label: "Off", text: "See-through. In OBS the camera or scene shows behind the words. Use it for lower thirds on the live stream." },
      { label: "Colour", text: "A plain colour, or a gradient of two colours." },
      { label: "Picture", text: "A picture from your Media Library, or upload a new one. Fill area covers the screen, Fit inside shows the whole picture, Stretch fills it exactly." },
      { label: "Video", text: "A moving background from your Media Library. Keep it slow and calm so people can read the words." },
      { label: "Pattern", text: "A ready-made background pattern." },
    ],
    tip: "If a picture or video can't be found on this computer, the editor asks you to find it again.",
  },
  layers: {
    title: "Layers",
    intro: "The parts this theme is made of: words, boxes, pictures and lines. Each one is a layer you can change on its own.",
    points: [
      { label: "Select", text: "Click a layer to change it. Its settings appear below the list." },
      { label: "Select several", text: "Shift, Ctrl or ⌘-click to pick several layers and move them together." },
      { label: "More actions", text: "Right-click a layer to change its order, hide it, lock it so it can't be moved, or delete it." },
      { label: "Order", text: "The top of the list sits in front. A layer lower in the list is behind the ones above it." },
      { label: "+ Add", text: "Adds text, a box, a picture or a line." },
    ],
    tip: "The verse and reference layers are filled in for you when you present. You only design how they look.",
  },
  layerText: {
    title: "Text layer",
    intro: "Words on the screen: the verse, the lyric, the reference, or fixed text you type.",
    points: [
      { label: "Shows", text: "What the layer shows when you present, such as the verse text, the reference, or fixed text." },
      { label: "Font, size and colour", text: "How the words look. Long text shrinks down to the smallest size you allow." },
      { label: "Important words colour", text: "Words between *stars* in a lyric show in this colour." },
      { label: "Background bar", text: "A coloured bar behind the words. Bar hugs the words makes it shrink to fit, for tabs and labels." },
      { label: "Layer name", text: "Only you see it. It helps you find the layer in the list." },
    ],
  },
  layerBox: {
    title: "Box layer",
    intro: "A shape behind or around other layers: a card, a band of colour, or a frame.",
    points: [
      { label: "Background", text: "Fill the box with a colour, gradient, picture or video." },
      { label: "Border and corners", text: "A line around the box and how rounded its corners are." },
      { label: "Glass blur", text: "Frosted glass behind the box. It takes more work for OBS, so use it on one layer at most." },
      { label: "Opacity", text: "How see-through the whole box is." },
    ],
  },
  layerImage: {
    title: "Image layer",
    intro: "A picture placed in the theme, such as your church logo.",
    points: [
      { label: "Picture", text: "Upload a picture or paste an image address." },
      { label: "Fit", text: "Cover fills the space, Contain shows the whole picture, Fill stretches it." },
      { label: "Opacity", text: "How see-through the picture is. Lower it for a watermark." },
    ],
  },
  layerDivider: {
    title: "Line layer",
    intro: "A straight line to separate parts of the theme, such as between the verse and the reference.",
    points: [
      { label: "Colour and thickness", text: "How the line looks." },
      { label: "Position and size", text: "Drag it in the preview, or type exact numbers under Advanced options." },
    ],
  },
  timerDigits: {
    title: "Timer digits",
    intro: "How the countdown numbers look.",
    points: [
      { label: "Seven-segment", text: "Draws the digits like a digital clock. Unlit opacity shows the faint unlit segments." },
      { label: "Flip on change", text: "A flip animation each time a number changes." },
      { label: "Spacing, lean and glow", text: "The space between digits, how much they slant, and a soft glow around them." },
    ],
  },
  timerBar: {
    title: "Timer bar",
    intro: "A bar that shrinks as the countdown runs out, so people can see time passing at a glance.",
    points: [
      { label: "Thickness and colour", text: "How the bar looks." },
      { label: "Behaves as", text: "A normal box, or one line that shrinks to fit the width." },
    ],
  },
  positionOnScreen: {
    title: "Position on screen",
    intro: "Where this part sits on the screen.",
    points: [
      { label: "Across", text: "Left to right position." },
      { label: "Up and down", text: "Top to bottom position." },
    ],
    tip: "You can also drag layers in the preview. Use the alignment buttons to centre them exactly.",
  },
  fill: {
    title: "Background and fill",
    intro: "What fills this layer.",
    points: [
      { label: "Colour", text: "A plain colour. Picking a colour replaces a gradient." },
      { label: "Gradient", text: "Two colours blending into each other." },
      { label: "Picture or video", text: "Fill a box with a picture or video from your Media Library." },
      { label: "Off", text: "Nothing: the layer is see-through and only its border shows." },
    ],
  },
  layerAnimation: {
    title: "Animation",
    intro: "How this layer comes onto the screen and leaves it. Each layer can move on its own.",
    points: [
      { label: "Animate in", text: "How the layer appears, such as fade or slide." },
      { label: "Animate out", text: "How the layer leaves the screen." },
      { label: "Timing", text: "Give layers slightly different start times so they come in one after another." },
    ],
    tip: "Gentle, short animations look best in church services and on the live stream.",
  },
  exactPosition: {
    title: "Exact position and size",
    intro: "Type exact numbers instead of dragging in the preview.",
    points: [
      { label: "Position", text: "How far the layer is from the left and top of the screen." },
      { label: "Width and height", text: "The size of the layer." },
      { label: "Opacity", text: "How see-through the layer is, from 0 (invisible) to 1 (solid)." },
    ],
  },
  textFineTuning: {
    title: "Text fine-tuning",
    intro: "Small adjustments for how the words fit in their space.",
    points: [
      { label: "Letter spacing and line height", text: "The space between letters and between lines." },
      { label: "Max lines and smallest size", text: "How many lines the text may use, and how small it may shrink before it stops." },
      { label: "Text placement", text: "Where the words sit inside the layer: top, middle or bottom." },
      { label: "Padding", text: "The space between the words and the edge of their bar or box." },
    ],
  },
  shape: {
    title: "Shape",
    intro: "The outline of this layer or the bar behind its words.",
    points: [
      { label: "Corners", text: "How rounded the corners are." },
      { label: "Border", text: "A line around the shape, its thickness and colour." },
      { label: "Shadow", text: "A drop shadow that lifts the shape off the background." },
    ],
  },
};

/** The "?" beside a heading. Click it to read what that part of the editor does. */
export function SectionHelp({ topic }: { topic: EditorHelpTopic }) {
  const [open, setOpen] = useState(false);
  const help = EDITOR_HELP[topic];
  return (
    <>
      <button
        type="button"
        className={`le-help-btn${open ? " le-help-btn--open" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label={`Help: ${help.title}`}
        title={`What is ${help.title.toLowerCase()}?`}
        data-testid={`editor-help-${topic}`}
      >
        ?
      </button>
      {open && (
        <ModalDialog
          tone="info"
          icon={<HelpCircle size={26} />}
          title={help.title}
          width={520}
          zIndex={HELP_DIALOG_Z_INDEX}
          onClose={() => setOpen(false)}
          actions={[{ label: "Got it", variant: "primary", autoFocus: true, onClick: () => setOpen(false) }]}
          extra={(
            <div className="le-help-dialog">
              <p className="le-help-dialog__intro">{help.intro}</p>
              <dl className="le-help-dialog__points">
                {help.points.map((point) => (
                  <div key={point.label} className="le-help-dialog__point">
                    <dt>{point.label}</dt>
                    <dd>{point.text}</dd>
                  </div>
                ))}
              </dl>
              {help.tip && <p className="le-help-dialog__tip">{help.tip}</p>}
            </div>
          )}
        />
      )}
    </>
  );
}
