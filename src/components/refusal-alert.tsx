import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describeRetry } from "@/web/retry-time";
import { sourceFiles } from "@/web/source-files";

/** One table for refusal copy (design.md, "Copy: validation and refusals"). */

type RefusalView = { reason: string; count?: unknown; retryAt?: unknown };

const code = (text: string) => <code>{text}</code>;

function copyFor(refusal: RefusalView): { heading: string; body: React.ReactNode; edit: boolean } {
  switch (refusal.reason) {
    case "not_found":
      return {
        heading: "We can't see that repository",
        body: "It is private, or it doesn't exist. Check the spelling, or try a public repository. Private repositories aren't supported yet.",
        edit: true,
      };
    case "not_typescript":
      return {
        heading: "This isn't a TypeScript or JavaScript project",
        body: "For now, tours only work for TypeScript and JavaScript repositories. Other languages are planned.",
        edit: true,
      };
    case "no_source_roots":
      return {
        heading: "We couldn't find the code",
        body: (
          <>
            This repository has no {code("src/")}, {code("app/")} or {code("lib/")} folder, and those are the only folders we read for now. Monorepos
            with {code("packages/*")} aren&apos;t supported yet.
          </>
        ),
        edit: true,
      };
    case "too_many_files":
      return {
        heading: "This repository is too large for now",
        body: (
          <>
            It has {sourceFiles(refusal.count, "more than 200")} in {code("src/")}, {code("app/")} and {code("lib/")}.
            Tours are limited to 200 so they stay accurate and free. Try a smaller repository.
          </>
        ),
        edit: true,
      };
    case "too_few_files":
      return {
        heading: "This repository is too small for a tour",
        body: (
          <>
            It has {sourceFiles(refusal.count, "fewer than 3")} in {code("src/")}, {code("app/")} and {code("lib/")}.
            A tour needs at least 3 to be useful. Try a larger repository.
          </>
        ),
        edit: true,
      };
    case "too_large":
      return {
        heading: "This repository is too large for now",
        body: "Its download or its source files are bigger than we can read within our limits. Try a smaller repository.",
        edit: true,
      };
    case "too_expensive":
      return {
        heading: "We can't analyse this one within our budget",
        body: "Its files are too big to summarise within our per-tour cost limit. Try a smaller repository.",
        edit: true,
      };
    case "rate_limited": {
      const retry = typeof refusal.retryAt === "string" ? describeRetry(refusal.retryAt, new Date()) : null;
      return {
        heading: "You've reached today's limit",
        body: (
          <>
            Each visitor can generate 10 new tours a day.{" "}
            {retry ? `You can generate another at ${retry.local} (${retry.relative}).` : "You can generate another tomorrow."} Tours you&apos;ve already
            opened still load instantly.
          </>
        ),
        // The field stays editable: a repository that is already cached still opens.
        edit: true,
      };
    }
    case "at_capacity":
      return {
        heading: "We've reached today's capacity",
        body: "This is a free service with a daily budget, and it's used up for today. Try again tomorrow, or open a tour that was already generated.",
        edit: true,
      };
    default:
      // Placeholder for refusals without copy.
      return { heading: "We can't analyse that repository", body: "Try another public repository.", edit: true };
  }
}

function AlertShell({ heading, headingRef, children }: { heading: string; headingRef: React.Ref<HTMLHeadingElement>; children: React.ReactNode }) {
  return (
    <div role="alert" className="flex gap-2 rounded-2xl border border-destructive bg-surface-1 p-4 text-destructive">
      <AlertCircle aria-hidden="true" className="mt-1 size-5 shrink-0" />
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="font-semibold outline-none">
          {heading}
        </h2>
        {children}
      </div>
    </div>
  );
}

/** Failure ("Something went wrong...") and offline: fixed copy, never upstream text (T8). */
export function FailureAlert({
  kind,
  requestId,
  headingRef,
  onRetry,
  onEdit,
}: {
  kind: "failed" | "offline";
  requestId?: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  onRetry: () => void;
  onEdit: () => void;
}) {
  const failed = kind === "failed";
  return (
    <AlertShell heading={failed ? "Something went wrong while building the tour" : "You seem to be offline"} headingRef={headingRef}>
      <p>
        {failed
          ? "That's on us, not your repository. Nothing was saved. Try again; if it keeps happening, try later."
          : "Check your connection, then try again."}
        {failed && requestId && <span className="mt-1 block font-mono text-sm">Request id: {requestId}</span>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="button" onClick={onRetry}>
          Retry
        </Button>
        {failed && (
          <Button type="button" variant="outline" onClick={onEdit}>
            Edit URL
          </Button>
        )}
      </div>
    </AlertShell>
  );
}

export function RefusalAlert({
  refusal,
  headingRef,
  onEdit,
}: {
  refusal: RefusalView;
  headingRef: React.Ref<HTMLHeadingElement>;
  onEdit: () => void;
}) {
  const { heading, body, edit } = copyFor(refusal);
  return (
    <div role="alert" className="flex gap-2 rounded-2xl border border-destructive bg-surface-1 p-4 text-destructive">
      <AlertCircle aria-hidden="true" className="mt-1 size-5 shrink-0" />
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="font-semibold outline-none">
          {heading}
        </h2>
        <p>{body}</p>
        {edit && (
          <Button type="button" variant="outline" className="mt-2" onClick={onEdit}>
            Edit URL
          </Button>
        )}
      </div>
    </div>
  );
}
