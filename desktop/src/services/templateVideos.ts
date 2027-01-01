import i18n from "../i18n";
import { getAllMedia, saveMedia } from "../library/libraryDb";
import type { MediaItem } from "../library/libraryTypes";
import { getOverlayBaseUrl } from "./overlayUrl";
import { BIBLE_API_BASE } from "../bible/bibleApiConfig";

const TEMPLATE_VIDEO_API_BASE = BIBLE_API_BASE;

const APP_VERSION: string =
  typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.0.0";

export type TemplateVideoAsset = {
  id: string;
  fileName: string;
  videoUrl: string;
  cloudflareKey: string;
  size?: number;
  modified?: string;
};

export type TemplatePictureAsset = {
  id: string;
  fileName: string;
  imageUrl: string;
  cloudflareKey: string;
  size?: number;
  modified?: string;
};

type TemplateAssetWithDate = {
  fileName: string;
  modified?: string;
};

function getTemplateAssetModifiedAt(asset: TemplateAssetWithDate): number {
  const timestamp = Date.parse(asset.modified || "");
  return Number.isFinite(timestamp) ? timestamp : Number.NEGATIVE_INFINITY;
}

/** Keep every template catalog newest-first, regardless of API response order. */
export function compareTemplateAssetsNewest(
  left: TemplateAssetWithDate,
  right: TemplateAssetWithDate,
): number {
  const modifiedComparison = getTemplateAssetModifiedAt(right) - getTemplateAssetModifiedAt(left);
  return modifiedComparison || left.fileName.localeCompare(right.fileName, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

type SaveBackgroundVideoResult = {
  filePath: string;
  relativeUrl: string;
};

type DownloadProgressHandler = (fraction: number | null) => void;

function uid(): string {
  return crypto.randomUUID?.() ?? `template-asset-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function versionHeaders(): Record<string, string> {
  return { "X-App-Version": APP_VERSION };
}

/**
 * Unwrap the v2 API envelope: { data: <payload>, apiVersion: 2 } → <payload>
 * Old clients (v4.28) crash because they receive the envelope instead of raw data.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function unwrapEnvelope<T = any>(json: any): T {
  if (json && typeof json === "object" && "apiVersion" in json && "data" in json) {
    return json.data as T;
  }
  return json as T;
}

async function universalFetch(input: string, extraHeaders?: Record<string, string>): Promise<Response> {
  const headers = { ...versionHeaders(), ...extraHeaders };
  try {
    const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
    return await tauriFetch(input, { headers });
  } catch {
    // If browser fetch fails (CORS), try the overlay server proxy
    try {
      const resp = await fetch(input);
      if (resp.ok) return resp;
      // CORS failure — try proxy
      if (resp.status === 0 || resp.type === "opaque") {
        const { getOverlayBaseUrl } = await import("./overlayUrl");
        const proxyUrl = `${await getOverlayBaseUrl()}/api/proxy?url=${encodeURIComponent(input)}`;
        const proxyResp = await fetch(proxyUrl);
        if (proxyResp.ok) return proxyResp;
      }
      return resp;
    } catch {
      // Last resort: try proxy
      try {
        const { getOverlayBaseUrl } = await import("./overlayUrl");
        const proxyUrl = `${await getOverlayBaseUrl()}/api/proxy?url=${encodeURIComponent(input)}`;
        return await fetch(proxyUrl);
      } catch {
        throw new Error(i18n.t("ui.failedToFetch", { input }));
      }
    }
  }
}

async function invokeSaveBackgroundVideo(
  fileName: string,
  fileData: Uint8Array,
): Promise<SaveBackgroundVideoResult> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<SaveBackgroundVideoResult>("save_background_video_file", {
    fileName,
    fileData: Array.from(fileData),
  });
}

async function invokeSaveUploadFile(
  fileName: string,
  fileData: Uint8Array,
): Promise<SaveBackgroundVideoResult> {
  const { invoke } = await import("@tauri-apps/api/core");
  const filePath = await invoke<string>("save_upload_file", {
    fileName,
    fileData: Array.from(fileData),
  });
  return {
    filePath,
    relativeUrl: `/uploads/${encodeURIComponent(fileName)}`,
  };
}

function safeTemplatePictureFileName(fileName: string): string {
  const dotIndex = fileName.lastIndexOf(".");
  const base = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
  const extension = dotIndex > 0 ? fileName.slice(dotIndex + 1).toLowerCase() : "jpg";
  const safeBase = base
    .replace(/[^a-zA-Z0-9-_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "") || "template-picture";
  return `template_${safeBase}.${extension}`;
}

function pictureMimeType(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase();
  switch (extension) {
    case "png": return "image/png";
    case "webp": return "image/webp";
    case "gif": return "image/gif";
    default: return "image/jpeg";
  }
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error(i18n.t("ui.unableToEncodeFileAsDataUrl")));
    // Cast to any to satisfy BlobPart typing across different TS lib versions
    reader.readAsDataURL(new Blob([bytes as any], { type: mimeType }));
  });
}

function getVideoDuration(src: string, timeoutMs = 1500): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    let settled = false;
    const finalize = (dur: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.src = "";
      resolve(dur || 0);
    };
    const timer = setTimeout(() => finalize(0), timeoutMs);
    video.onloadedmetadata = () => finalize(video.duration);
    video.onerror = () => finalize(0);
    video.src = src;
  });
}

function generateVideoThumbnail(src: string, timeoutMs = 1500): Promise<string> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    let resolved = false;
    let timeout: ReturnType<typeof setTimeout>;
    const finalize = (result: string) => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timeout);
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      video.src = "";
      resolve(result);
    };
    timeout = setTimeout(() => finalize(""), timeoutMs);
    video.onerror = () => finalize("");
    video.onloadeddata = () => {
      const seekTime = Math.min(1, (video.duration || 0) / 4 || 0);
      try {
        video.currentTime = seekTime;
      } catch {
        finalize("");
      }
    };
    video.onseeked = () => {
      if (video.readyState < 2) {
        finalize("");
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        finalize("");
        return;
      }
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
        finalize(dataUrl);
      } catch {
        finalize("");
      }
    };
    video.src = src;
  });
}

async function findExistingTemplateVideo(asset: TemplateVideoAsset): Promise<MediaItem | undefined> {
  const items = await getAllMedia();
  return items.find((item) => (
    item.type === "video" &&
    (item.sourceAssetId === asset.id ||
      item.cloudflareKey === asset.cloudflareKey ||
      (item.source === "template-cloudflare" && item.name === asset.fileName))
  ));
}

async function readResponseBytes(
  url: string,
  onProgress?: DownloadProgressHandler
): Promise<Uint8Array> {
  const response = await universalFetch(url);
  if (!response.ok) {
    const error = new Error(i18n.t("ui.downloadFailedWithStatus", { status: response.status }));
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }

  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onProgress?.(1);
    return bytes;
  }

  const total = Number(response.headers.get("content-length") || 0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  let lastReportedFraction = -1;
  let lastReportedTime = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;

    if (total > 0 && onProgress) {
      const currentFraction = Math.min(received / total, 1);
      const now = performance.now();
      // Throttle: fire if fraction advances by at least 1% or 80ms has elapsed
      if (currentFraction - lastReportedFraction >= 0.01 || now - lastReportedTime >= 80) {
        lastReportedFraction = currentFraction;
        lastReportedTime = now;
        onProgress(currentFraction);
      }
    } else if (onProgress && lastReportedFraction === -1) {
      lastReportedFraction = 0;
      onProgress(null);
    }
  }

  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  onProgress?.(1);
  return bytes;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const payload = await response.json();
    if (payload && typeof payload === "object" && "error" in payload) {
      const message = payload.error;
      if (typeof message === "string" && message.trim()) return message;
    }
  } catch {
    // Ignore JSON parse failures and fall through to text.
  }

  try {
    const text = await response.text();
    if (text.trim()) return text;
  } catch {
    // Ignore text parse failures and fall back to status.
  }

  return i18n.t("ui.templateVideosRequestFailed", { status: response.status });
}

export async function fetchTemplateVideos(): Promise<TemplateVideoAsset[]> {
  const requestUrls = [`${TEMPLATE_VIDEO_API_BASE}/template-videos?_=${Date.now()}`];

  const overlayBaseUrl = await getOverlayBaseUrl();
  const localFallbackUrl = `${overlayBaseUrl}/api/template-videos?_=${Date.now()}`;
  if (!requestUrls.includes(localFallbackUrl)) {
    requestUrls.push(localFallbackUrl);
  }

  let lastError: Error | null = null;

  for (const requestUrl of requestUrls) {
    try {
      const response = await universalFetch(requestUrl);
      if (!response.ok) {
        lastError = new Error(await readErrorMessage(response));
        continue;
      }

      const raw = await response.json();
      const data = unwrapEnvelope<TemplateVideoAsset[]>(raw);
      if (!Array.isArray(data)) {
        throw new Error(i18n.t("ui.templateVideosResponseWasNotAnArray"));
      }

      return data.slice().sort(compareTemplateAssetsNewest);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw lastError ?? new Error(i18n.t("ui.templateVideosRequestFailed2"));
}

export async function fetchTemplatePictures(): Promise<TemplatePictureAsset[]> {
  const requestUrls = [`${TEMPLATE_VIDEO_API_BASE}/template-pictures?_=${Date.now()}`];

  const overlayBaseUrl = await getOverlayBaseUrl();
  const localFallbackUrl = `${overlayBaseUrl}/api/template-pictures?_=${Date.now()}`;
  if (!requestUrls.includes(localFallbackUrl)) {
    requestUrls.push(localFallbackUrl);
  }

  let lastError: Error | null = null;

  for (const requestUrl of requestUrls) {
    try {
      const response = await universalFetch(requestUrl);
      if (!response.ok) {
        lastError = new Error(await readErrorMessage(response));
        continue;
      }

      const raw = await response.json();
      const data = unwrapEnvelope<TemplatePictureAsset[]>(raw);
      if (!Array.isArray(data)) {
        throw new Error(i18n.t("ui.templatePicturesResponseWasNotAnArray"));
      }

      return data.slice().sort(compareTemplateAssetsNewest);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw lastError ?? new Error(i18n.t("ui.templatePicturesRequestFailed"));
}

async function saveTemplateVideoBytes(
  asset: TemplateVideoAsset,
  bytes: Uint8Array,
): Promise<SaveBackgroundVideoResult> {
  try {
    return await invokeSaveBackgroundVideo(asset.fileName, bytes);
  } catch {
    const dataUrl = await bytesToDataUrl(bytes, "video/mp4");
    const response = await fetch("/api/save-media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: asset.fileName,
        dataUrl,
      }),
    });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    const payload = await response.json() as { path?: string };
    if (!payload.path) {
      throw new Error(i18n.t("ui.templateVideoSavePathWasNotReturned"));
    }

    return {
      filePath: payload.path,
      relativeUrl: `/uploads/${encodeURIComponent(asset.fileName)}`,
    };
  }
}

async function findExistingTemplatePicture(asset: TemplatePictureAsset): Promise<MediaItem | undefined> {
  const items = await getAllMedia();
  return items.find((item) => (
    item.type === "image" &&
    (item.sourceAssetId === asset.id ||
      item.cloudflareKey === asset.cloudflareKey ||
      (item.source === "template-cloudflare" && item.name === asset.fileName))
  ));
}

async function saveTemplatePictureBytes(
  asset: TemplatePictureAsset,
  bytes: Uint8Array,
): Promise<SaveBackgroundVideoResult> {
  const storedFileName = safeTemplatePictureFileName(asset.fileName);

  try {
    return await invokeSaveUploadFile(storedFileName, bytes);
  } catch {
    const dataUrl = await bytesToDataUrl(bytes, pictureMimeType(asset.fileName));
    const response = await fetch("/api/save-media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: storedFileName,
        dataUrl,
      }),
    });

    if (!response.ok) {
      throw new Error(await readErrorMessage(response));
    }

    const payload = await response.json() as { path?: string };
    if (!payload.path) {
      throw new Error(i18n.t("ui.templatePictureSavePathWasNotReturned"));
    }

    return {
      filePath: payload.path,
      relativeUrl: `/uploads/${encodeURIComponent(storedFileName)}`,
    };
  }
}

export async function downloadTemplateVideoToLibrary(
  asset: TemplateVideoAsset,
  onProgress?: DownloadProgressHandler
): Promise<MediaItem> {
  const existing = await findExistingTemplateVideo(asset);
  if (existing?.filePath) {
    onProgress?.(1);
    return existing;
  }

  const downloadOnce = async (resolvedAsset: TemplateVideoAsset) => {
    // Ensure progress is reset for fresh download
    const progressCallback = onProgress ? (fraction: number | null) => {
      // Make sure we're not getting invalid progress values
      if (fraction !== null && (fraction < 0 || fraction > 1)) {
        return;
      }
      onProgress(fraction);
    } : undefined;

    const bytes = await readResponseBytes(resolvedAsset.videoUrl, progressCallback);
    const saved = await saveTemplateVideoBytes(resolvedAsset, bytes);

    const overlayBaseUrl = await getOverlayBaseUrl();
    const overlayUrl = `${overlayBaseUrl}${saved.relativeUrl}`;
    const [durationSec, thumbnailUrl] = await Promise.all([
      getVideoDuration(overlayUrl, 1500),
      generateVideoThumbnail(overlayUrl, 1500),
    ]);

    const item: MediaItem = {
      id: existing?.id || uid(),
      name: resolvedAsset.fileName,
      type: "video",
      url: overlayUrl,
      filePath: saved.filePath,
      thumbnailUrl: thumbnailUrl || existing?.thumbnailUrl,
      durationSec: durationSec ? Math.round(durationSec) : existing?.durationSec,
      fileSize: bytes.byteLength || resolvedAsset.size || existing?.fileSize,
      mimeType: "video/mp4",
      createdAt: existing?.createdAt || new Date().toISOString(),
      downloadedAt: new Date().toISOString(),
      source: "template-cloudflare",
      remoteUrl: resolvedAsset.videoUrl,
      sourceAssetId: resolvedAsset.id,
      cloudflareKey: resolvedAsset.cloudflareKey,
    };

    await saveMedia(item);

    if (!thumbnailUrl) {
      // Generate thumbnail in the background with a longer timeout if not ready immediately
      void generateVideoThumbnail(overlayUrl, 6000).then(async (bgThumb) => {
        if (bgThumb) {
          const updatedItem: MediaItem = { ...item, thumbnailUrl: bgThumb };
          await saveMedia(updatedItem).catch(() => {});
        }
      });
    }

    return item;
  };

  try {
    return await downloadOnce(asset);
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 401 || status === 403) {
      const refreshed = await fetchTemplateVideos();
      const nextAsset = refreshed.find((entry) => entry.cloudflareKey === asset.cloudflareKey);
      if (nextAsset) {
        return downloadOnce(nextAsset);
      }
    }
    throw error;
  }
}

export async function downloadTemplatePictureToLibrary(
  asset: TemplatePictureAsset,
  onProgress?: DownloadProgressHandler,
): Promise<MediaItem> {
  const existing = await findExistingTemplatePicture(asset);
  if (existing?.filePath) {
    onProgress?.(1);
    return existing;
  }

  const downloadOnce = async (resolvedAsset: TemplatePictureAsset) => {
    const progressCallback = onProgress ? (fraction: number | null) => {
      if (fraction !== null && (fraction < 0 || fraction > 1)) return;
      onProgress(fraction);
    } : undefined;

    const bytes = await readResponseBytes(resolvedAsset.imageUrl, progressCallback);
    const saved = await saveTemplatePictureBytes(resolvedAsset, bytes);
    const overlayBaseUrl = await getOverlayBaseUrl();
    const overlayUrl = `${overlayBaseUrl}${saved.relativeUrl}`;

    const item: MediaItem = {
      id: existing?.id || uid(),
      name: resolvedAsset.fileName,
      type: "image",
      url: overlayUrl,
      filePath: saved.filePath,
      thumbnailUrl: overlayUrl,
      fileSize: bytes.byteLength || resolvedAsset.size || existing?.fileSize,
      mimeType: pictureMimeType(resolvedAsset.fileName),
      createdAt: existing?.createdAt || new Date().toISOString(),
      downloadedAt: new Date().toISOString(),
      source: "template-cloudflare",
      remoteUrl: resolvedAsset.imageUrl,
      sourceAssetId: resolvedAsset.id,
      cloudflareKey: resolvedAsset.cloudflareKey,
    };

    await saveMedia(item);
    return item;
  };

  try {
    return await downloadOnce(asset);
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 401 || status === 403) {
      const refreshed = await fetchTemplatePictures();
      const nextAsset = refreshed.find((entry) => entry.cloudflareKey === asset.cloudflareKey);
      if (nextAsset) return downloadOnce(nextAsset);
    }
    throw error;
  }
}
