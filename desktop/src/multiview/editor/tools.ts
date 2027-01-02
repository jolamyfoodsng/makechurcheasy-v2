import type { MediaItem } from "../../library/libraryTypes";
import type { CustomField } from "../screens/screenFields";
import type { Arrange } from "../screens/screenLayers";
import type { ScreenGroup, ScreenItem } from "../screens/screenModel";
import type { SnapSettings } from "../screens/screenSnap";
import type { DesignEditor } from "./useDesign";

/** Everything the panels, toolbar and right-click menu can do to what is selected. */
export interface EditorTools {
  editor: DesignEditor;
  ids: string[];
  selected: ScreenItem[];
  /** The one selected layer, when it is only one. */
  item?: ScreenItem;
  /** The selected group, when all its layers are selected. */
  group?: ScreenGroup;
  locked: boolean;
  hidden: boolean;
  select: (ids: string[]) => void;
  patch: (values: Partial<ScreenItem>) => void;
  patchGroup: (values: Partial<ScreenGroup>) => void;
  arrange: (to: Arrange) => void;
  duplicate: () => void;
  remove: () => void;
  toggleLock: () => void;
  toggleHide: () => void;
  makeGroup: () => void;
  breakGroup: () => void;
  copyStyle: () => void;
  pasteStyle: () => void;
  canPaste: boolean;
  /** The picture or camera being moved inside its box. */
  cropping: boolean;
  setCropping: (on: boolean) => void;
  replaceMedia: () => void;
  chooseFallback: () => void;
  uploadMask: () => void;
  media?: MediaItem;
  custom: CustomField[];
  scenes: string[];
  inputs: string[];
  connected: boolean;
  /** Shows a scene or source in a camera box, here and in OBS when the screen is already there. */
  pickCamera: (id: string, scene: string) => void;
  obs: { loading: boolean; load: () => void; inObs: boolean; sending: boolean; sent: string; send: () => void };
  snap: SnapSettings;
  setSnap: (snap: SnapSettings) => void;
  longVerse: boolean;
  setLongVerse: (on: boolean) => void;
  animate: (which: "enter" | "exit") => void;
}
