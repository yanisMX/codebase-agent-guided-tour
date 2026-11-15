import { Check, Circle, CircleDot, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The four stages, in the order the analysis reports them (design.md, "Copy: progress stages"). */
export const STAGES = [
  { key: "downloading", label: "Downloading the repository" },
  { key: "reading_structure", label: "Reading the structure" },
  { key: "summarising", label: "Summarising files" },
  { key: "composing", label: "Composing your tour" },
] as const;

type Props = {
  repo: string;
  /** Current stage, 1 to 4; 0 before the first stage is reported. */
  stage: number;
  files?: { done: number; total: number };
  slow: boolean;
  /** Another request is already building this tour (stage `waiting`). */
  waiting?: boolean;
  headingRef: React.Ref<HTMLHeadingElement>;
  onCancel: () => void;
};

const STATE_WORD = { pending: "pending", current: "in progress", done: "done" } as const;

/** Replaces the form in place while an analysis runs. Stage changes are announced by the form's live region. */
export function AnalysisProgress({ repo, stage, files, slow, waiting, headingRef, onCancel }: Props) {
  return (
    <section aria-labelledby="progress-heading" className="space-y-4 rounded-2xl border border-border-strong bg-surface-1 p-4">
      <h2 ref={headingRef} id="progress-heading" tabIndex={-1} className="text-xl font-semibold outline-none">
        Building your tour of {repo}
      </h2>
      <ol aria-label="Analysis stages" className="space-y-2">
        {STAGES.map((s, i) => {
          const state = i + 1 < stage ? "done" : i + 1 === stage ? "current" : "pending";
          return (
            <li key={s.key} className="flex items-center gap-2">
              <StageGlyph state={state} />
              <span className={state === "pending" ? "text-muted-foreground" : undefined}>
                {s.label}
                {s.key === "summarising" && files && state !== "pending" && (
                  <span className="text-muted-foreground">
                    {" "}
                    ({files.done} of {files.total} files)
                  </span>
                )}
              </span>
              <span className="sr-only">{STATE_WORD[state]}</span>
            </li>
          );
        })}
      </ol>
      {waiting && <p className="text-muted-foreground">Another request is already building this tour.</p>}
      {slow && (
        <p className="text-muted-foreground">
          This one is taking longer than usual. Large repositories can take a couple of minutes.
        </p>
      )}
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancel and edit URL
      </Button>
    </section>
  );
}

function StageGlyph({ state }: { state: "pending" | "current" | "done" }) {
  const cls = "size-5 shrink-0";
  if (state === "done") return <Check aria-hidden="true" className={`${cls} text-primary`} />;
  if (state === "pending") return <Circle aria-hidden="true" className={`${cls} text-muted-foreground`} />;
  return (
    <>
      <Loader2 data-glyph="spinner" aria-hidden="true" className={`${cls} hidden text-primary motion-safe:block motion-safe:animate-spin`} />
      <CircleDot data-glyph="static" aria-hidden="true" className={`${cls} text-primary motion-safe:hidden`} />
    </>
  );
}
