import { Loader2 } from "lucide-react";

type Props = {
  repo: string;
  sha: string;
  headingRef: React.Ref<HTMLHeadingElement>;
};

/** Brief panel for a tour that was already built: nothing to wait for, so no stages (design.md, "Cached instant load"). */
export function OpeningTour({ repo, sha, headingRef }: Props) {
  return (
    <section aria-labelledby="opening-heading" className="space-y-2 rounded-2xl border border-border-strong bg-surface-1 p-4">
      <h2 ref={headingRef} id="opening-heading" tabIndex={-1} className="flex items-center gap-2 text-xl font-semibold outline-none">
        <Loader2 aria-hidden="true" className="hidden size-5 text-primary motion-safe:block motion-safe:animate-spin" />
        Opening your tour...
      </h2>
      <p className="text-muted-foreground">
        {repo} at commit <code>{sha.slice(0, 7)}</code>
      </p>
    </section>
  );
}
