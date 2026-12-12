/**
 * speakerFill.ts
 *
 * Works out what to type into a lower-third's boxes when a pastor / speaker from the church
 * profile is picked: their name (or first and last name), role plus church, church name and photo.
 * Used by the Dock editor and the app's graphics editor, so both fill the same way.
 */

import { isLogoVariable, resolveOverlayAssetUrl } from "./runtimeBranding";

export interface FillSpeaker {
  name: string;
  role?: string;
  imageUrl?: string;
}

export interface FillVariable {
  key: string;
  label?: string;
  type?: string;
  defaultValue?: string;
}

/** The boxes to change for this speaker, by box key. Boxes that have nothing to do with a speaker are left out. */
export function speakerValuesFor(
  variables: ReadonlyArray<FillVariable>,
  speaker: FillSpeaker,
  churchName: string,
  resolvedRole: string,
): Record<string, string> {
  const resolvedImage = speaker.imageUrl ? resolveOverlayAssetUrl(speaker.imageUrl) : "";
  const patch: Record<string, string> = {};
  for (const v of variables) {
    const key = v.key.toLowerCase();
    const label = (v.label || "").toLowerCase();
    const hint = `${key} ${label}`;
    const logoField = isLogoVariable(v);

    const isImageField =
      !logoField && (
        String(v.type || "").toLowerCase() === "image"
        || key === "image"
        || hint.includes("photo")
        || hint.includes("avatar")
        || hint.includes("picture")
      );
    const isNameField =
      !isImageField && (
        key === "name" || key === "fullname" || key === "firstname" || key === "lastname"
        || hint.includes("name") || hint.includes("speaker") || hint.includes("pastor")
      );
    const isTitleField =
      !isImageField && (
        key === "title" || key === "role" || key === "position" || key === "subtitle"
        || hint.includes("title") || hint.includes("role") || hint.includes("position")
      );
    const isChurchField =
      !isImageField && (
        key === "ministry" || key === "church" || key === "organization"
        || hint.includes("ministry") || hint.includes("church")
      );

    if (isNameField && (key === "firstname" || key === "lastname")) {
      // Separate first / last boxes (Motion straps): split the speaker's name.
      const parts = speaker.name.trim().split(/\s+/);
      patch[v.key] = key === "firstname"
        ? (parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] || "")
        : (parts.length > 1 ? parts[parts.length - 1] : "");
    } else if (isNameField) {
      patch[v.key] = speaker.name;
    } else if (isTitleField) {
      const combined = [resolvedRole, churchName].filter(Boolean).join(", ");
      patch[v.key] = combined || resolvedRole || v.defaultValue || "";
    } else if (isChurchField) {
      patch[v.key] = churchName || v.defaultValue || "";
    } else if (isImageField) {
      patch[v.key] = resolvedImage || v.defaultValue || "";
    }
  }
  return patch;
}
