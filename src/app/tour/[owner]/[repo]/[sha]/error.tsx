"use client";

import Link from "next/link";
import { TourMissingMarker } from "@/components/tour-missing";
import { Button, buttonVariants } from "@/components/ui/button";

export default function TourError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" data-tour-missing className="mx-auto flex min-h-[calc(100dvh-var(--header-h))] max-w-2xl flex-col justify-center gap-4 px-4 py-16">
      <TourMissingMarker />
      <h1 className="text-2xl font-semibold">Something went wrong showing this tour</h1>
      <p className="text-muted-foreground">Reload the page. If it keeps happening, analyse the repository again.</p>
      <div className="flex gap-3">
        <Button onClick={() => reset()}>Reload</Button>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Go to the landing page
        </Link>
      </div>
    </main>
  );
}
