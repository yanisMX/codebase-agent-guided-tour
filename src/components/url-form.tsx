"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RefusalAlert } from "@/components/refusal-alert";
import { readTerminalLine } from "@/web/analysis-stream";

const STAGE_LABELS: Record<string, string> = {
  downloading: "Downloading the repository",
  reading_structure: "Reading the structure",
  summarising: "Summarising files",
  composing: "Composing your tour",
  waiting: "Another request is already building this tour",
};

type Status =
  | { kind: "idle" }
  | { kind: "checking"; stage?: string }
  | { kind: "refused"; reason: string; count?: unknown }
  | { kind: "failed"; requestId?: string }
  | { kind: "offline" };

export function UrlForm({ initialUrl = "" }: { initialUrl?: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLHeadingElement>(null);

  const checking = status.kind === "checking";
  const invalidUrl = status.kind === "refused" && status.reason === "invalid_url";

  // Focus after the commit, so the field is no longer read-only and the alert exists.
  useEffect(() => {
    if (status.kind === "refused" && status.reason === "invalid_url") inputRef.current?.focus();
    else if (status.kind === "refused" || status.kind === "failed" || status.kind === "offline") alertRef.current?.focus();
  }, [status]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (checking) return;
    setStatus({ kind: "checking" });
    let terminal;
    try {
      const response = await fetch("/api/analyses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      terminal = response.ok
        ? await readTerminalLine(response, (line) => line.type === "stage" && setStatus({ kind: "checking", stage: line.stage }))
        : { type: "failed" as const, requestId: undefined };
    } catch {
      setStatus({ kind: "offline" });
      return;
    }

    if (terminal?.type === "tour") {
      window.location.assign(terminal.href);
      return;
    }
    if (terminal?.type === "refused") {
      setStatus({ kind: "refused", reason: terminal.refusal.reason, count: terminal.refusal.count });
      return;
    }
    setStatus({ kind: "failed", requestId: terminal?.requestId });
  }

  return (
    <form onSubmit={submit} noValidate aria-busy={checking} className="space-y-4">
      {status.kind === "refused" && !invalidUrl && (
        <RefusalAlert refusal={status} headingRef={alertRef} onEdit={() => inputRef.current?.focus()} />
      )}
      {checking && status.stage && (
        <p role="status" className="text-muted-foreground">
          {STAGE_LABELS[status.stage] ?? "Working"}...
        </p>
      )}
      {status.kind === "failed" && (
        <Alert headingRef={alertRef} heading="Something went wrong while building the tour">
          That&apos;s on us, not your repository. Nothing was saved. Try again; if it keeps happening, try later.
          {status.requestId && <span className="mt-1 block font-mono text-sm">Request id: {status.requestId}</span>}
        </Alert>
      )}
      {status.kind === "offline" && (
        <Alert headingRef={alertRef} heading="You seem to be offline">
          Check your connection, then try again.
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="repo-url">GitHub repository URL</Label>
        <Input
          ref={inputRef}
          id="repo-url"
          name="url"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://github.com/owner/repo"
          value={url}
          readOnly={checking}
          onChange={(e) => setUrl(e.target.value)}
          aria-invalid={invalidUrl || undefined}
          aria-describedby={invalidUrl ? "repo-url-error repo-url-help" : "repo-url-help"}
        />
        {invalidUrl && (
          <div id="repo-url-error" className="flex gap-2 text-destructive">
            <AlertCircle aria-hidden="true" className="mt-1 size-5 shrink-0" />
            <p>
              <strong className="block font-semibold">That doesn&apos;t look like a GitHub repository URL</strong>
              Paste a link like https://github.com/owner/repo. Links to a branch (/tree/main) work too.
            </p>
          </div>
        )}
        <p id="repo-url-help" className="text-sm text-muted-foreground">
          Public TypeScript or JavaScript repositories with up to 200 source files in <code>src/</code>, <code>app/</code> or{" "}
          <code>lib/</code>.
        </p>
      </div>
      <Button type="submit" disabled={checking}>
        {checking ? "Checking..." : "Show me the tour"}
      </Button>
    </form>
  );
}

function Alert({
  heading,
  headingRef,
  children,
}: {
  heading: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-2 rounded-lg border border-destructive p-4 text-destructive">
      <AlertCircle aria-hidden="true" className="mt-1 size-5 shrink-0" />
      <div>
        <h2 ref={headingRef} tabIndex={-1} role="alert" className="font-semibold outline-none">
          {heading}
        </h2>
        <p>{children}</p>
      </div>
    </div>
  );
}
