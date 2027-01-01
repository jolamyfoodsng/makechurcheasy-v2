import { resolveOverlayAssetUrl } from "../../services/overlayUrl";
import { getSettings } from "../mvStore";

/** The logo the church set in Settings, or "" when it has none. */
export function churchLogoUrl(): string {
  const path = getSettings().brandLogoPath?.trim();
  return path ? resolveOverlayAssetUrl(path) : "";
}
