/**
 * UPLOAD LIMITS – keeps the free database and file storage from filling up.
 * Photos are shrunk automatically (max 1600 px, JPEG). PDFs and Word files must already be small.
 */
export const MAX_UPLOAD_KB = 1024; // 1 MB per file after shrinking
const MAX_SIDE = 1600;

const kbOf = (n: number) => Math.round(n / 1024);
export const sizeLabel = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, kbOf(n))} KB`);

/** Shrink a photo to JPEG. Returns the original if it is not an image or shrinking fails. */
async function shrinkImage(f: File, maxSide = MAX_SIDE): Promise<File> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type)) return f;
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.8, 0.65, 0.5]) {
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", q));
      if (blob && (blob.size <= MAX_UPLOAD_KB * 1024 || q === 0.5)) {
        if (blob.size >= f.size && f.size <= MAX_UPLOAD_KB * 1024) return f;
        return new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
      }
    }
  } catch {}
  return f;
}

/** Make a file ready to upload: shrink photos, refuse anything still over the limit. */
export async function prepareUpload(f: File, opts: { maxKb?: number; maxSide?: number } = {}): Promise<{ file?: File; error?: string }> {
  const maxKb = opts.maxKb ?? MAX_UPLOAD_KB;
  const out = await shrinkImage(f, opts.maxSide);
  if (out.size > maxKb * 1024) {
    const isPdf = /\.pdf$/i.test(f.name) || f.type === "application/pdf";
    return {
      error: isPdf
        ? `${f.name} is ${sizeLabel(out.size)}. PDFs must be under ${sizeLabel(maxKb * 1024)} – compress it first (e.g. ilovepdf.com → Compress PDF) or scan at lower quality.`
        : `${f.name} is ${sizeLabel(out.size)}. Files must be under ${sizeLabel(maxKb * 1024)}.`,
    };
  }
  return { file: out };
}
