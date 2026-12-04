/**
 * The ONLY way a file may reach Supabase Storage (CLAUDE.md, PRD §3.G).
 *
 *  - Images (JPEG/PNG/WebP) are compressed in a Web Worker to a JPEG of at
 *    most ~250 KB and 1600 px on the longest side, which keeps invoice
 *    numbers, dates and GSTINs readable.
 *  - PDFs are not modified; they must already be ≤ 1 MB.
 *  - Anything else is rejected with a message the clerk can act on.
 *
 * The result carries the before/after sizes for the "4.2 MB → 185 KB" badge
 * and for the attachments.original_size_kb / compressed_size_kb columns.
 */
import imageCompression, { type Options } from "browser-image-compression";

export const MAX_STORED_BYTES = 1024 * 1024; // bucket hard cap (1 MB)
export const MAX_PDF_BYTES = 1024 * 1024; // PRD: PDFs up to 1 MB
export const MAX_IMAGE_INPUT_BYTES = 30 * 1024 * 1024; // protects low-memory phones
export const IMAGE_TARGET_BYTES = 250 * 1024; // target per photo

export const ACCEPTED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const ACCEPT_ATTRIBUTE = ACCEPTED_MIME_TYPES.join(",");

/** Settings from PRD §3.G — change them here only. */
export const COMPRESSION_OPTIONS = {
  maxSizeMB: 0.25,
  maxWidthOrHeight: 1600,
  fileType: "image/jpeg",
  initialQuality: 0.75,
  useWebWorker: true,
} as const satisfies Options;

export type PreparedFile = {
  /** File to upload: always image/jpeg (.jpg) or application/pdf (.pdf). */
  file: File;
  kind: "image" | "pdf";
  mimeType: "image/jpeg" | "application/pdf";
  extension: "jpg" | "pdf";
  originalName: string;
  originalBytes: number;
  storedBytes: number;
  /** 0–100, one decimal. 0 for PDFs. */
  savedPercent: number;
  wasCompressed: boolean;
};

export type CompressResult = { ok: true; value: PreparedFile } | { ok: false; error: string };

export type CompressOptions = {
  /** 0–100 while the worker runs. */
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
};

const MB = 1024 * 1024;

function mb(bytes: number) {
  return (bytes / MB).toLocaleString("en-IN", { maximumFractionDigits: 1 });
}

function workerLibUrl(): string | undefined {
  // The worker is created from a blob: URL, so it needs an absolute address.
  return typeof window === "undefined"
    ? undefined
    : new URL("/vendor/browser-image-compression.js", window.location.origin).href;
}

function baseName(name: string) {
  const trimmed = name.replace(/\.[^./\\]+$/, "").trim();
  return trimmed || "bill";
}

function savedPercent(original: number, stored: number) {
  if (original <= 0 || stored >= original) return 0;
  return Math.round(((original - stored) / original) * 1000) / 10;
}

function isHeic(file: File) {
  return /^image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

/** Validate and compress one selected file. Never throws; returns a message instead. */
export async function compressFile(input: File, options: CompressOptions = {}): Promise<CompressResult> {
  if (!input || input.size === 0) {
    return { ok: false, error: "The selected file is empty. Please choose the bill photo or PDF again." };
  }

  // ---- PDF: passed through untouched, 1 MB limit -------------------------
  if (input.type === "application/pdf" || (!input.type && /\.pdf$/i.test(input.name))) {
    if (input.size > MAX_PDF_BYTES) {
      return {
        ok: false,
        error: `This PDF is ${mb(input.size)} MB. PDFs must be 1 MB or smaller — please upload a lighter PDF, or take a photo of the bill instead (photos are compressed automatically).`,
      };
    }
    const file = new File([input], `${baseName(input.name)}.pdf`, { type: "application/pdf", lastModified: input.lastModified });
    return {
      ok: true,
      value: {
        file,
        kind: "pdf",
        mimeType: "application/pdf",
        extension: "pdf",
        originalName: input.name,
        originalBytes: input.size,
        storedBytes: input.size,
        savedPercent: 0,
        wasCompressed: false,
      },
    };
  }

  // ---- Images -------------------------------------------------------------
  if (isHeic(input)) {
    return {
      ok: false,
      error: "iPhone HEIC photos can't be read here. Please share the photo as JPEG (or set Camera → Formats → Most Compatible) and try again.",
    };
  }
  if (!(ACCEPTED_MIME_TYPES as readonly string[]).includes(input.type)) {
    return { ok: false, error: "Only JPG, PNG, WebP photos or PDF files can be attached." };
  }
  if (input.size > MAX_IMAGE_INPUT_BYTES) {
    return {
      ok: false,
      error: `This photo is ${mb(input.size)} MB, which is too large to process. Please choose a photo under ${MAX_IMAGE_INPUT_BYTES / MB} MB.`,
    };
  }

  let compressed: File;
  try {
    compressed = await imageCompression(input, {
      ...COMPRESSION_OPTIONS,
      libURL: workerLibUrl(),
      onProgress: options.onProgress,
      signal: options.signal,
    });
  } catch (err) {
    if (options.signal?.aborted) return { ok: false, error: "Compression was cancelled." };
    console.error("Image compression failed", err);
    return { ok: false, error: "This image could not be read. Please retake the photo or choose a different file." };
  }

  // Never store something bigger than what the user picked if the original is
  // already a small JPEG.
  const useOriginal =
    input.type === "image/jpeg" && input.size <= IMAGE_TARGET_BYTES && input.size <= compressed.size;
  const source = useOriginal ? input : compressed;

  if (source.size > MAX_STORED_BYTES) {
    return { ok: false, error: "This photo could not be compressed under 1 MB. Please retake it closer to the bill." };
  }

  const file = new File([source], `${baseName(input.name)}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
  return {
    ok: true,
    value: {
      file,
      kind: "image",
      mimeType: "image/jpeg",
      extension: "jpg",
      originalName: input.name,
      originalBytes: input.size,
      storedBytes: file.size,
      savedPercent: savedPercent(input.size, file.size),
      wasCompressed: !useOriginal,
    },
  };
}
