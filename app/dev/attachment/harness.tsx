"use client";

import { useState } from "react";
import { AttachmentInput } from "@/components/attachment-input";
import type { PreparedFile } from "@/lib/compressFile";

export function AttachmentHarness() {
  const [value, setValue] = useState<PreparedFile | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <AttachmentInput value={value} onChange={setValue} onBusyChange={setBusy} />
      <pre data-testid="result" className="rounded bg-muted p-2 text-xs">
        {JSON.stringify(
          value && {
            kind: value.kind,
            name: value.file.name,
            type: value.file.type,
            originalBytes: value.originalBytes,
            storedBytes: value.storedBytes,
            wasCompressed: value.wasCompressed,
          },
        )}
      </pre>
      <p data-testid="busy">{String(busy)}</p>
    </>
  );
}
