import Image from "next/image";

// Temporary landing page for Phase 1. Replaced by the Dashboard in Phase 4
// (see PLAN.md). Intentionally has no buttons or links.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <Image
        src="/brand/sricomforts-logo.png"
        alt="Sri Comforts — calm. cool. comfortable…"
        width={480}
        height={192}
        priority
      />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-brand-navy">
          Sri Comforts Air Products &amp; Services — Bill Inward Portal
        </h1>
        <p className="text-muted-foreground">
          Application setup in progress.
        </p>
      </div>
    </main>
  );
}
