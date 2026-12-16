import { mkdir, writeFile, readFile, stat } from "node:fs/promises";
import { requireSecret } from "./secrets";
import { createHmac } from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { newId, safeEqual } from "./ids";

/** Local-disk storage. Keys look like "photos/2026/12/<id>.jpg". */
const ROOT = process.env.STORAGE_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "storage");

function keyFor(prefix: string, ext: string) {
  const d = new Date();
  return `${prefix}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${newId(12)}.${ext}`;
}

function fileFor(key: string) {
  if (key.includes("..") || key.startsWith("/")) throw new Error("bad key");
  return path.join(/*turbopackIgnore: true*/ ROOT, key);
}

export async function putObject(prefix: string, data: Buffer, ext: string): Promise<string> {
  const key = keyFor(prefix, ext);
  const file = fileFor(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return key;
}

export async function getObject(key: string): Promise<Buffer> {
  return readFile(fileFor(key));
}

export async function objectExists(key: string) {
  try { await stat(fileFor(key)); return true; } catch { return false; }
}

/**
 * Store an image normalized to JPEG (auto-rotated, max 2400 px) plus a 480 px thumbnail.
 * Accepts anything sharp reads (JPEG, PNG, WebP, HEIC where libvips supports it).
 */
/** `flatten`: put transparent images (e.g. product cut-outs) on white. */
export async function putImage(prefix: string, input: Buffer, opts: { max?: number; quality?: number; flatten?: boolean } = {}) {
  let img = sharp(input, { failOn: "none" }).rotate();
  if (opts.flatten) img = img.flatten({ background: "#ffffff" });
  const full = await img.clone().resize({ width: opts.max ?? 2400, height: opts.max ?? 2400, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: opts.quality ?? 85, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  const thumb = await img.clone().resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
  const fileKey = await putObject(prefix, full.data, "jpg");
  const thumbKey = await putObject(`${prefix}/thumbs`, thumb, "jpg");
  return { fileKey, thumbKey, width: full.info.width, height: full.info.height };
}

const sig = (key: string) => createHmac("sha256", requireSecret("LINK_SECRET")).update(`file:${key}`).digest("base64url").slice(0, 22);

/** Unguessable URL for a stored file (served by /api/f). */
export function fileUrl(key: string | null | undefined): string {
  if (!key) return "";
  return `/api/f/${key}?s=${sig(key)}`;
}

export function verifyFileSig(key: string, s: string | null) {
  return !!s && safeEqual(sig(key), s);
}

export function contentTypeFor(key: string) {
  const ext = key.split(".").pop()?.toLowerCase();
  return ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "pdf" ? "application/pdf" : "image/jpeg";
}
