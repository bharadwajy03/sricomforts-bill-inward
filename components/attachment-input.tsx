"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Camera, FileText, LoaderCircle, Paperclip, TriangleAlert, X, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ACCEPT_ATTRIBUTE, compressFile, type PreparedFile } from "@/lib/compressFile";
import { formatFileSize, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type AttachmentInputProps = {
  /** The prepared (compressed) file, or null when nothing is attached. */
  value: PreparedFile | null;
  onChange: (value: PreparedFile | null) => void;
  /** True while a photo is being compressed — disable Save meanwhile. */
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
  /** Visually marks the field as invalid (e.g. attachment required). */
  invalid?: boolean;
  className?: string;
  id?: string;
};

/**
 * Bill attachment picker. Every selected image goes through compressFile()
 * before anything is uploaded, and the clerk sees the size badge, a thumbnail
 * and a zoom view to confirm the text is still readable.
 */
export function AttachmentInput({
  value,
  onChange,
  onBusyChange,
  disabled,
  invalid,
  className,
  id,
}: AttachmentInputProps) {
  const autoId = useId();
  const inputId = id ?? `attachment-${autoId}`;
  const errorId = `${inputId}-error`;
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [actualSize, setActualSize] = useState(false);

  // Object URL for the thumbnail, derived from the file and released when it changes.
  const previewUrl = useMemo(
    () => (value?.kind === "image" ? URL.createObjectURL(value.file) : null),
    [value],
  );
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // Cancel any running compression when the component goes away.
  useEffect(() => () => abortRef.current?.abort(), []);

  function setBusyState(next: boolean) {
    setBusy(next);
    onBusyChange?.(next);
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setProgress(0);
    setBusyState(true);
    const result = await compressFile(file, { onProgress: setProgress, signal: controller.signal });
    if (controller.signal.aborted) return;
    setBusyState(false);

    if (result.ok) {
      onChange(result.value);
    } else {
      setError(result.error);
      onChange(null);
    }
  }

  function clear() {
    abortRef.current?.abort();
    setBusyState(false);
    setError(null);
    onChange(null);
  }

  const showInvalid = invalid || Boolean(error);

  return (
    <div className={cn("space-y-2", className)}>
      {/* Hidden native inputs; the visible buttons below open them. */}
      <input
        ref={fileInput}
        id={inputId}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled || busy}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        disabled={disabled || busy}
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {!value && !busy && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!disabled) void handleFile(e.dataTransfer.files?.[0]);
          }}
          aria-invalid={showInvalid || undefined}
          className={cn(
            "flex flex-col items-center gap-3 rounded-lg border border-dashed bg-background px-4 py-5 text-center transition-colors",
            dragOver && "border-brand-blue bg-brand-cyan/10",
            showInvalid && "border-destructive",
            disabled && "opacity-60",
          )}
        >
          <p className="text-sm text-muted-foreground">
            Drop a bill photo or PDF here — photos are compressed automatically.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" disabled={disabled} onClick={() => fileInput.current?.click()}>
              <Paperclip data-icon="inline-start" />
              Choose file
            </Button>
            <Button type="button" variant="outline" disabled={disabled} onClick={() => cameraInput.current?.click()}>
              <Camera data-icon="inline-start" />
              Take photo
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">JPG, PNG, WebP or PDF (PDF up to 1 MB)</p>
        </div>
      )}

      {busy && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-lg border bg-background px-4 py-3 text-sm"
        >
          <LoaderCircle className="size-4 animate-spin text-brand-blue" aria-hidden />
          <span>Compressing photo… {formatNumber(progress)}%</span>
          <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={clear}>
            Cancel
          </Button>
        </div>
      )}

      {value && !busy && (
        <div className="flex items-center gap-3 rounded-lg border bg-background p-2 pr-3">
          {value.kind === "image" && previewUrl ? (
            <button
              type="button"
              onClick={() => {
                setActualSize(false);
                setZoomOpen(true);
              }}
              className="group relative size-16 shrink-0 overflow-hidden rounded-md border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label="Zoom in to check the bill is readable"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview */}
              <img src={previewUrl} alt="" className="size-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <ZoomIn className="size-5" aria-hidden />
              </span>
            </button>
          ) : (
            <span className="flex size-16 shrink-0 items-center justify-center rounded-md border bg-muted">
              <FileText className="size-7 text-brand-navy" aria-hidden />
            </span>
          )}

          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-sm font-medium" title={value.originalName}>
              {value.originalName}
            </p>
            <CompressionBadge file={value} />
            {value.kind === "image" && (
              <button
                type="button"
                className="block text-xs text-primary underline-offset-4 hover:underline"
                onClick={() => {
                  setActualSize(false);
                  setZoomOpen(true);
                }}
              >
                Click to zoom
              </button>
            )}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            onClick={clear}
            aria-label="Remove attachment"
          >
            <X />
          </Button>
        </div>
      )}

      {error && (
        <p id={errorId} role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}

      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="max-w-[min(96vw,1100px)] sm:max-w-[min(96vw,1100px)]">
          <DialogHeader>
            <DialogTitle>Check the bill is readable</DialogTitle>
            <DialogDescription>
              Make sure the bill number, date, amount and GSTIN are clear before saving.
            </DialogDescription>
          </DialogHeader>
          {previewUrl && (
            <div className="max-h-[75vh] overflow-auto rounded-md border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview */}
              <img
                src={previewUrl}
                alt={`Compressed preview of ${value?.originalName ?? "the bill"}`}
                onClick={() => setActualSize((v) => !v)}
                className={cn(
                  "mx-auto",
                  actualSize ? "max-w-none cursor-zoom-out" : "max-h-[72vh] w-auto cursor-zoom-in object-contain",
                )}
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {actualSize ? "Showing actual size — click the image to fit." : "Click the image to view at actual size."}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** "Compressed: 4.2 MB → 185 KB (95% saved)" status pill (PRD §3.G). */
export function CompressionBadge({ file }: { file: PreparedFile }) {
  let text: string;
  if (file.kind === "pdf") {
    text = `PDF: ${formatFileSize(file.storedBytes)} (stored as is)`;
  } else if (!file.wasCompressed) {
    text = `Already small: ${formatFileSize(file.storedBytes)}`;
  } else {
    text = `Compressed: ${formatFileSize(file.originalBytes)} → ${formatFileSize(file.storedBytes)} (${formatNumber(
      Math.round(file.savedPercent),
    )}% saved)`;
  }
  return (
    <span
      data-testid="compression-badge"
      className="inline-flex items-center rounded-full border border-brand-cyan/50 bg-brand-cyan/10 px-2 py-0.5 text-xs font-medium text-brand-navy"
    >
      {text}
    </span>
  );
}
