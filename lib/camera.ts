import { fit } from "./film";
export const maxBytes = 1800000;
export function encode(
  canvas: HTMLCanvasElement,
  type = "image/jpeg",
  quality = 0.95,
) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b && b.type === type
          ? resolve(b)
          : reject(new Error("Could not encode image")),
      type,
      quality,
    ),
  );
}
export function capture(video: HTMLVideoElement, mirror: boolean) {
  if (video.readyState < 2 || !video.videoWidth || video.paused)
    throw Error("Camera paused");
  const crop = fit(video.videoWidth, video.videoHeight, 0.5);
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(1080, Math.floor(crop[2]));
  canvas.height = 2 * canvas.width;
  const ctx = canvas.getContext("2d")!;
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, ...crop, 0, 0, canvas.width, canvas.height);
  return (async () => {
    try {
      let photo = await encode(canvas);
      if (photo.size > maxBytes)
        photo = await encode(canvas, "image/jpeg", 0.82);
      if (photo.size > maxBytes) throw Error();
      return photo;
    } finally {
      canvas.width = 0;
    }
  })();
}
// Inspect JPEG SOF dimensions before allocating decoded pixel memory.
export function jpegSize(data: Uint8Array) {
  if (data.length > maxBytes || data[0] !== 255 || data[1] !== 216)
    throw Error();
  const view = new DataView(data.buffer, data.byteOffset, data.length);
  let i = 2;
  while (i + 9 < data.length && data[i] === 255) {
    const marker = data[i + 1],
      length = view.getUint16(i + 2);
    if (length < 2 || i + 2 + length > data.length) break;
    if ([192, 193, 194].includes(marker)) {
      const h = view.getUint16(i + 5),
        w = view.getUint16(i + 7);
      if (w >= 32 && w <= 1080 && h === w * 2) return h;
      break;
    }
    i += length + 2;
  }
  throw Error("Invalid photo");
}
export async function checkPhoto(blob: Blob) {
  const side = jpegSize(new Uint8Array(await blob.arrayBuffer()));
  const image = await createImageBitmap(blob);
  try {
    if (image.height !== side || image.width * 2 !== side) throw Error();
  } finally {
    image.close();
  }
}
export function permissionError(err: unknown) {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError")
    return "Camera blocked. Allow camera access in your browser settings, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "Camera not found. Connect a camera or choose another one.";
  if (name === "NotReadableError" || name === "AbortError")
    return "Camera busy. Close other camera apps, then try again.";
  return "Camera unavailable. Try another camera or open this link in Safari or Chrome over HTTPS.";
}
