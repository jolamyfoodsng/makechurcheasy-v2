/** screenMask.ts — draws the picture that cuts a camera to its shape in OBS. */

import { saveToDisk } from "../../dock/dockUploadService";
import { mediaBoxUrl } from "./mediaUrl";
import type { CameraItem } from "./screenModel";
import { maskPath, maskPicture } from "./screenShapes";

const saved = new Map<string, string>();

function loadPicture(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The camera's mask picture could not be opened. Choose it again."));
    image.src = url;
  });
}

const hash = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7).toString(36);

/** The mask covers the whole OBS canvas, with the camera's shape where the camera is. */
export async function saveCameraMask(camera: CameraItem, canvas: { width: number; height: number }): Promise<string | undefined> {
  const picture = maskPicture(camera);
  const path = maskPath(camera, camera);
  const name = `mv-camera-${hash([path, picture && [picture.url, picture.diskFileName, camera.x, camera.y, camera.width, camera.height].join(), canvas.width, canvas.height].join("|"))}.png`;
  const known = saved.get(name);
  if (known) return known;
  const board = document.createElement("canvas");
  board.width = canvas.width;
  board.height = canvas.height;
  const ctx = board.getContext("2d");
  if (!ctx) return undefined;
  ctx.scale(canvas.width / 1920, canvas.height / 1080);
  if (picture) ctx.drawImage(await loadPicture(mediaBoxUrl(picture)), camera.x, camera.y, camera.width, camera.height);
  else { ctx.fillStyle = "#ffffff"; ctx.fill(new Path2D(path)); }
  const blob = await new Promise<Blob | null>((resolve) => board.toBlob(resolve, "image/png"));
  if (!blob) return undefined;
  const file = await saveToDisk(new File([blob], name, { type: "image/png" }), name);
  saved.set(name, file);
  return file;
}

/** A mask picture as white with see-through parts. One without any uses its bright parts instead. */
export async function readMaskPicture(file: Blob): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadPicture(url);
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    const board = document.createElement("canvas");
    board.width = Math.max(1, Math.round(image.naturalWidth * scale));
    board.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = board.getContext("2d")!;
    ctx.drawImage(image, 0, 0, board.width, board.height);
    const pixels = ctx.getImageData(0, 0, board.width, board.height);
    const { data } = pixels;
    let clear = false;
    for (let at = 3; at < data.length && !clear; at += 4) clear = data[at] < 250;
    for (let at = 0; at < data.length; at += 4) {
      if (!clear) data[at + 3] = Math.round(0.299 * data[at] + 0.587 * data[at + 1] + 0.114 * data[at + 2]);
      data[at] = data[at + 1] = data[at + 2] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => board.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("This picture could not be used as a mask.");
    return new File([blob], `camera-mask-${Date.now()}.png`, { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
