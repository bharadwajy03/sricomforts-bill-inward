import { NotFoundMessage } from "@/components/not-found-message";

// Addresses that match no page.
export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <NotFoundMessage />
    </main>
  );
}
