"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InlineText } from "@/components/inline-text";

/** What the page needs from a tour. `usage` is deliberately absent: it is never shown. */
export type TourViewData = {
  repo: { owner: string; name: string; sha: string };
  overview: { summary: string; parts: { name: string; description: string }[] };
  steps: { path: string; label: string; role: string; why: string; githubUrl: string; code: { text: string; totalLines: number; truncated: boolean } }[];
};

/**
 * Minimal reading view (ticket 04): overview, then one step at a time with Previous / Next and the
 * file as plain preformatted text. Highlighting, the stepper and keyboard shortcuts are ticket 09.
 * Every string below is rendered as a React text node; every href is server-built.
 */
export function TourView({ tour }: { tour: TourViewData }) {
  const { owner, name, sha } = tour.repo;
  const total = tour.steps.length;
  const [current, setCurrent] = useState(0); // 0 is the overview
  const heading = useRef<HTMLHeadingElement>(null);
  const go = (index: number) => {
    setCurrent(index);
    // The heading is re-rendered with the new step; focus it after the commit.
    requestAnimationFrame(() => heading.current?.focus());
  };
  const step = current > 0 ? tour.steps[current - 1] : undefined;

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border pb-4">
        <Link href="/" className="font-semibold">
          Guided tour
        </Link>
        <a href={`https://github.com/${owner}/${name}`} target="_blank" rel="noopener noreferrer" className="font-mono text-primary underline">
          {owner}/{name}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        <a
          href={`https://github.com/${owner}/${name}/commit/${sha}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Analysed at commit ${sha}. Opens the commit on GitHub.`}
          className="font-mono text-sm text-muted-foreground underline"
        >
          {sha.slice(0, 7)}
        </a>
      </header>

      <main id="main" className="flex flex-1 flex-col gap-6">
        {!step ? (
          <section aria-labelledby="tour-heading" className="space-y-4">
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
            <ol className="space-y-2">
              {tour.steps.map((s, i) => (
                <li key={s.path}>
                  <button type="button" onClick={() => go(i + 1)} className="text-left underline">
                    <span className="font-mono">{s.path}</span> <InlineText text={s.label} />
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <section aria-labelledby="tour-heading" className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Step {current} of {total}
            </p>
            <h1 id="tour-heading" ref={heading} tabIndex={-1} className="break-words font-mono text-xl font-semibold outline-none">
              {step.path}
            </h1>
            <h3 className="font-semibold">Role in the project</h3>
            <p className="max-w-[65ch] text-lg">
              <InlineText text={step.role} />
            </p>
            <h3 className="font-semibold">Why read it now</h3>
            <p className="max-w-[65ch]">
              <InlineText text={step.why} />
            </p>
            <p>
              <a href={step.githubUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                View <span className="font-mono">{step.path}</span> on GitHub<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
            <div
              role="region"
              aria-label={`Code of ${step.path}`}
              tabIndex={0}
              className="max-h-[70dvh] overflow-auto rounded-lg border border-border bg-[var(--code-bg)] p-4"
            >
              <pre className="font-mono text-sm leading-normal">
                <code>{step.code.text}</code>
              </pre>
              {step.code.truncated && (
                <p className="mt-2 border-t border-border pt-2 text-sm text-muted-foreground">
                  Showing the first {step.code.text.split("\n").length} of {step.code.totalLines} lines.{" "}
                  <a href={step.githubUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    View the full file on GitHub
                  </a>
                  .
                </p>
              )}
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => go(current - 1)}>
                {current === 1 ? "Overview" : "Previous"}
              </Button>
              {current < total ? (
                <Button onClick={() => go(current + 1)}>Next</Button>
              ) : (
                <Button onClick={() => go(0)}>Finish</Button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
