import { AppError } from "./errors";

export interface Blobish {
  bytes: Uint8Array;
  mime: string;
}

export function parseDataUrl(dataUrl: string): Blobish {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl);
  if (!m || !m[1] || !m[2]) throw new AppError("VALIDATION", "Format gambar tidak valid");
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (bytes.length < 16) throw new AppError("VALIDATION", "Gambar kosong");
  return { bytes, mime: m[1] };
}

export function toBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function extFor(mime: string): string {
  switch (mime) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/svg+xml":
      return "svg";
    default:
      return "jpg";
  }
}
