"use client";

import { Compass } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CopyLinkButton } from "@/components/copy-link-button";
import { NewAnalysisDialog } from "@/components/new-analysis-dialog";
import { buttonVariants } from "@/components/ui/button";
import { useTourMissing } from "@/components/tour-missing";
import { cn } from "@/lib/utils";
import { parseTourPath } from "@/web/tour-path";

const chip =
  "focus-ring inline-flex min-h-8 min-w-0 items-center rounded-full border border-border-strong bg-white/[0.04] px-3 font-mono text-sm transition-colors hover:border-primary/50 hover:bg-white/[0.08] max-sm:min-h-11";

/**
 * The persistent bar (story 28a), rendered once in the root layout so it is on the landing, the tour
 * page and the not-found and error screens. On a tour it shows the repository and the short commit,
 * taken from the URL (validated shape, rendered as text) and never from model text (T1, T4). The
 * chips and Copy link are left out on the not-found and error screens (`TourMissingMarker`); until
 * hydration the server HTML carries them and CSS on `data-nav-context` hides them there.
 */
export function SiteNav() {
  const pathname = usePathname();
  const tour = useTourMissing() ? null : parseTourPath(pathname);

  return (
    <header className="sticky top-0 z-30 h-[var(--header-h)] border-b border-border bg-[rgb(6_7_11/0.72)] backdrop-blur-[14px]">
      <nav aria-label="Site" className="mx-auto flex h-full w-full max-w-[1280px] items-center gap-2 px-4 sm:gap-3 sm:px-8 xl:px-0">
        <Link
          href="/"
          aria-label="Guided tour, home"
          className="focus-ring inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl pr-2 font-semibold tracking-tight"
        >
          <span aria-hidden className="accent-fill grid size-8 place-items-center rounded-[0.625rem]">
            <Compass className="size-[1.125rem]" />
          </span>
          <span aria-hidden className={cn(tour && "max-sm:hidden")}>
            Guided tour
          </span>
        </Link>

        {tour && (
          <>
            <span aria-hidden data-nav-context className="h-5 w-px shrink-0 bg-border-strong max-sm:hidden" />
            <a
              data-nav-context
              href={`https://github.com/${tour.owner}/${tour.repo}`}
              target="_blank"
              rel="noopener noreferrer"
              title={`${tour.owner}/${tour.repo}`}
              className={cn(chip, "max-w-[16rem] truncate sm:max-w-[20rem]")}
            >
              <span className="truncate">
                {tour.owner}/{tour.repo}
              </span>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <a
              data-nav-context
              href={`https://github.com/${tour.owner}/${tour.repo}/commit/${tour.sha}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${tour.sha.slice(0, 7)}, analysed at commit ${tour.sha}. Opens the commit on GitHub.`}
              className={cn(chip, "shrink-0 text-muted-foreground max-sm:hidden")}
            >
              {tour.sha.slice(0, 7)}
            </a>
          </>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          {pathname === "/" && (
            <a href="#how" className={cn(buttonVariants({ variant: "ghost" }), "max-sm:hidden")}>
              How it works
            </a>
          )}
          {tour && (
            <span data-nav-context className="contents">
              <CopyLinkButton />
            </span>
          )}
          <NewAnalysisDialog />
        </div>
      </nav>
    </header>
  );
}
