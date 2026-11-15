"use client";

import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CodePane } from "@/components/code-pane";
import { InlineText } from "@/components/inline-text";
import { cn } from "@/lib/utils";
import type { CodeLine } from "@/web/highlight";

/** What the page needs from a tour. `usage` is deliberately absent: it is never shown. */
export type TourViewData = {
  repo: { owner: string; name: string; sha: string };
  overview: { summary: string; parts: { name: string; description: string }[] };
  steps: {
    path: string;
    label: string;
    role: string;
    why: string;
    githubUrl: string;
    /** Highlighted on the server: tokens, never HTML (T4). */
    code: { lines: CodeLine[]; totalLines: number; truncated: boolean };
  }[];
};

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Targets of the keyboard shortcut that must keep the arrow keys: the code region, fields, dialogs. */
const KEEPS_ARROWS = '[role="region"], input, textarea, select, [contenteditable]:not([contenteditable="false"]), dialog, [role="dialog"]';

/**
 * The reading experience (ticket 09). Overview, then one step at a time: explanation beside the
 * highlighted code. The step lives in the URL (`?step=N`, `replaceState`, so Back leaves the tour),
 * moves by buttons, arrow keys, the stepper (desktop) or the "All steps" sheet (mobile), and each
 * change moves focus to the heading and is announced. Every string is a React text node and every
 * href is server-built (T1, T4).
 */
export function TourView({ tour, initialStep = 0 }: { tour: TourViewData; initialStep?: number }) {
  const { owner, name, sha } = tour.repo;
  const total = tour.steps.length;
  const [current, setCurrent] = useState(initialStep); // 0 is the overview
  const [visited, setVisited] = useState<Set<number>>(() => new Set(initialStep > 0 ? [initialStep] : []));
  const [announcement, setAnnouncement] = useState("");
  const [fade, setFade] = useState(false);
  const [copied, setCopied] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const firstRender = useRef(true);
  const step = current > 0 ? tour.steps[current - 1] : undefined;

  const go = (index: number) => {
    if (index < 0 || index > total || index === current) return;
    setCurrent(index);
    setFade(true);
    if (index > 0) setVisited((seen) => new Set(seen).add(index));
    setAnnouncement(index === 0 ? `Overview of ${name}` : `Step ${index} of ${total}: ${tour.steps[index - 1].path}`);
  };

  // Keep the document in step with the state: title, URL (no history entry), focus on the heading.
  useEffect(() => {
    document.title =
      current === 0
        ? `Overview · ${owner}/${name} · Guided tour`
        : `Step ${current} of ${total}: ${tour.steps[current - 1].path} · ${owner}/${name} · Guided tour`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.history.replaceState(null, "", current === 0 ? window.location.pathname : `${window.location.pathname}?step=${current}`);
    heading.current?.focus();
    if (window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: 0 });
  }, [current, owner, name, total, tour.steps]);

  // Left and right arrows move between steps, except where they already mean something.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.target instanceof Element && event.target.closest(KEEPS_ARROWS)) return;
      go(current + (event.key === "ArrowRight" ? 1 : -1));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setAnnouncement("Link copied");
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 3000);
    } catch {
      setAnnouncement("Couldn't copy the link. Copy it from the address bar.");
    }
  };

  const select = (index: number) => {
    sheet.current?.close();
    go(index);
  };

  const stepLabel = (index: number) => (
    <>
      <span className="sr-only">Step </span>
      {index}
      <span className="sr-only">:</span>
    </>
  );

  return (
    <div className="flex min-h-dvh flex-col [--header-h:3.5rem] [--stepper-h:3rem]">
      <header className="sticky top-0 z-20 h-[var(--header-h)] border-b border-border bg-background">
        <div className="mx-auto flex h-full max-w-7xl items-center gap-x-4 px-4">
          <Link href="/" className={cn("inline-flex min-h-11 shrink-0 items-center rounded-lg font-semibold", focusRing)}>
            Guided tour
          </Link>
          <a
            href={`https://github.com/${owner}/${name}`}
            target="_blank"
            rel="noopener noreferrer"
            title={`${owner}/${name}`}
            className={cn("inline-block min-w-0 truncate rounded-lg font-mono text-primary underline", focusRing)}
          >
            {owner}/{name}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a
            href={`https://github.com/${owner}/${name}/commit/${sha}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Analysed at commit ${sha}. Opens the commit on GitHub.`}
            className={cn("shrink-0 rounded-lg font-mono text-sm text-muted-foreground underline", focusRing)}
          >
            {sha.slice(0, 7)}
          </a>
          <Button variant="outline" className="ml-auto shrink-0 px-3 md:px-4" onClick={copyLink}>
            {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
            <span className="sr-only md:not-sr-only">{copied ? "Link copied" : "Copy link"}</span>
          </Button>
        </div>
      </header>

      <nav aria-label="Tour steps" className="border-b border-border bg-background lg:sticky lg:top-[var(--header-h)] lg:z-10">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2 lg:h-[var(--stepper-h)]">
          <Button variant="outline" className="lg:hidden" onClick={() => sheet.current?.showModal()}>
            All steps
          </Button>
          <ol className="hidden flex-wrap items-center gap-2 lg:flex">
            <li>
              <button
                type="button"
                aria-label="Tour overview"
                aria-current={current === 0 ? "step" : undefined}
                onClick={() => go(0)}
                className={cn(
                  "inline-flex h-8 items-center rounded-lg border px-3 text-sm font-medium",
                  focusRing,
                  current === 0 ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background hover:bg-border/40",
                )}
              >
                Overview
              </button>
            </li>
            {tour.steps.map((s, i) => {
              const index = i + 1;
              const seen = visited.has(index) && current !== index;
              return (
                <li key={s.path}>
                  <button
                    type="button"
                    aria-label={`Step ${index}: ${s.path}${seen ? ", visited" : ""}`}
                    aria-current={current === index ? "step" : undefined}
                    onClick={() => go(index)}
                    className={cn(
                      "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg border px-2 text-sm font-medium",
                      focusRing,
                      current === index ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background hover:bg-border/40",
                    )}
                  >
                    {index}
                    {seen && <Check aria-hidden className="size-3.5" />}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </nav>

      <dialog
        ref={sheet}
        aria-labelledby="all-steps-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) sheet.current?.close();
        }}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-auto rounded-t-lg border border-border bg-background p-0 text-foreground backdrop:bg-black/60 lg:hidden"
      >
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="all-steps-title" className="text-lg font-semibold">
              All steps
            </h2>
            <Button variant="outline" onClick={() => sheet.current?.close()}>
              Close
            </Button>
          </div>
          <ol className="space-y-1">
            <li>
              <button
                type="button"
                aria-current={current === 0 ? "step" : undefined}
                onClick={() => select(0)}
                className={cn("flex min-h-11 w-full items-center rounded-lg px-2 text-left", focusRing, current === 0 && "bg-primary text-primary-foreground")}
              >
                Overview
              </button>
            </li>
            {tour.steps.map((s, i) => {
              const index = i + 1;
              const seen = visited.has(index) && current !== index;
              return (
                <li key={s.path}>
                  <button
                    type="button"
                    aria-current={current === index ? "step" : undefined}
                    onClick={() => select(index)}
                    className={cn(
                      "flex min-h-11 w-full flex-wrap items-center gap-x-2 rounded-lg px-2 py-1 text-left",
                      focusRing,
                      current === index && "bg-primary text-primary-foreground",
                    )}
                  >
                    <span>{stepLabel(index)}</span>
                    <span className="break-all font-mono text-sm">{s.path}</span>
                    <span className="text-sm">
                      <InlineText text={s.label} />
                    </span>
                    {seen && (
                      <>
                        <Check aria-hidden className="size-4" />
                        <span className="sr-only">visited</span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </dialog>

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {!step ? (
          <section aria-labelledby="tour-heading" className={cn("space-y-4", fade && "step-fade")}>
            <h1 id="tour-heading" ref={heading} tabIndex={-1} className="font-mono text-xl font-semibold outline-none">
              Overview of {name}
            </h1>
            <p className="max-w-[65ch]">
              <InlineText text={tour.overview.summary} />
            </p>
            <ul className="max-w-[65ch] list-disc space-y-1 pl-5">
              {tour.overview.parts.map((part) => (
                <li key={part.name}>
                  <strong>
                    <InlineText text={part.name} />
                  </strong>
                  : <InlineText text={part.description} />
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground">
              This tour has {total} steps · analysed at commit {sha.slice(0, 7)}
            </p>
            <Button onClick={() => go(1)}>Start the tour</Button>
            <h2 className="pt-4 text-lg font-semibold">Steps in this tour</h2>
            <ol className="space-y-1">
              {tour.steps.map((s, i) => (
                <li key={s.path}>
                  <button
                    type="button"
                    onClick={() => go(i + 1)}
                    className={cn("min-h-11 rounded-lg py-1 text-left underline lg:min-h-8", focusRing)}
                  >
                    <span className="break-all font-mono">{s.path}</span> <InlineText text={s.label} />
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[clamp(360px,40%,520px)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:gap-y-6">
            <section aria-labelledby="tour-heading" key={current} className={cn("min-w-0 space-y-4 lg:col-start-1 lg:row-start-1", fade && "step-fade")}>
              <p className="text-sm text-muted-foreground">
                Step {current} of {total}
              </p>
              <h1 id="tour-heading" ref={heading} tabIndex={-1} className="break-words font-mono text-xl font-semibold outline-none">
                {step.path}
              </h1>
              <h2 className="font-semibold">Role in the project</h2>
              <p className="max-w-[65ch] text-lg">
                <InlineText text={step.role} />
              </p>
              <h2 className="font-semibold">Why read it now</h2>
              <p className="max-w-[65ch]">
                <InlineText text={step.why} />
              </p>
              <p>
                <a
                  href={step.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn("inline-flex min-h-8 items-center rounded-lg text-primary underline", focusRing)}
                >
                  <span>
                    View <span className="break-all font-mono">{step.path}</span> on GitHub
                  </span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            </section>

            <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <CodePane path={step.path} lines={step.code.lines} totalLines={step.code.totalLines} truncated={step.code.truncated} githubUrl={step.githubUrl} />
            </div>

            <div className="sticky bottom-0 z-10 -mx-4 flex h-16 items-center gap-3 border-t border-border bg-background px-4 lg:static lg:col-start-1 lg:row-start-2 lg:mx-0 lg:h-auto lg:flex-wrap lg:border-0 lg:px-0 lg:self-start">
              <Button variant="outline" className="flex-1 lg:flex-none" onClick={() => go(current - 1)}>
                {current === 1 ? "Overview" : "Previous"}
              </Button>
              {current < total ? (
                <Button className="flex-1 lg:flex-none" onClick={() => go(current + 1)}>
                  Next
                </Button>
              ) : (
                <Button className="flex-1 lg:flex-none" onClick={() => go(0)}>
                  Finish
                </Button>
              )}
              <p className="hidden w-full text-sm text-muted-foreground lg:block [@media(hover:none)]:hidden">
                Tip: use the left and right arrow keys to move between steps.
              </p>
            </div>
          </div>
        )}
      </main>

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}
