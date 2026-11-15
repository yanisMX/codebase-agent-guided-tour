import Link from "next/link";
import { TourMissingMarker } from "@/components/tour-missing";
import { buttonVariants } from "@/components/ui/button";

export default function TourNotFound() {
  return (
    <main id="main" data-tour-missing className="mx-auto flex min-h-[calc(100dvh-var(--header-h))] max-w-2xl flex-col justify-center gap-4 px-4 py-16">
      <TourMissingMarker />
      <h1 className="text-2xl font-semibold">We couldn&apos;t find that tour</h1>
      <p className="text-muted-foreground">The link may be wrong, or the tour may have been removed.</p>
      <p>
        <Link href="/" className={buttonVariants()}>
          Analyse a repository
        </Link>
      </p>
    </main>
  );
}
