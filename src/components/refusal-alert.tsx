import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** One table for refusal copy (design.md, "Copy: validation and refusals"). */

type RefusalView = { reason: string; count?: unknown };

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
            It has {typeof refusal.count === "number" ? refusal.count : "more than 200"} source files in {code("src/")}, {code("app/")} and {code("lib/")}.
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
            It has {typeof refusal.count === "number" ? refusal.count : "fewer than 3"} source files in {code("src/")}, {code("app/")} and {code("lib/")}.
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
    default:
      // Placeholder for the refusals later tickets give copy to (rate limits).
      return { heading: "We can't analyse that repository", body: "Try another public repository.", edit: true };
  }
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
    <div className="flex gap-2 rounded-lg border border-destructive p-4 text-destructive">
      <AlertCircle aria-hidden="true" className="mt-1 size-5 shrink-0" />
      <div>
        <h2 ref={headingRef} tabIndex={-1} role="alert" className="font-semibold outline-none">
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
