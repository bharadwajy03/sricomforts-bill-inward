import { notFound } from "next/navigation";
import { AttachmentHarness } from "./harness";

// Development-only test page for the attachment picker (used by the
// Playwright test in tests/e2e). Returns 404 in production builds.
export default function DevAttachmentPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto w-full max-w-xl space-y-4 p-8">
      <h1 className="text-lg font-semibold">Dev: attachment compression</h1>
      <AttachmentHarness />
    </main>
  );
}
