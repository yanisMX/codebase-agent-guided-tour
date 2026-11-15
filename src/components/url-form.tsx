"use client";

import { useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readTerminalLine } from "@/web/analysis-stream";

type Status =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "refused"; reason: string }
  | { kind: "failed"; requestId?: string }
  | { kind: "offline" };

export function UrlForm({ initialUrl = "" }: { initialUrl?: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLHeadingElement>(null);

  const checking = status.kind === "checking";
  const invalidUrl = status.kind === "refused" && status.reason === "invalid_url";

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
      terminal = response.ok ? await readTerminalLine(response) : { type: "failed" as const, requestId: undefined };
    } catch {
      setStatus({ kind: "offline" });
      queueMicrotask(() => alertRef.current?.focus());
      return;
    }

    if (terminal?.type === "tour") {
      window.location.assign(terminal.href);
      return;
    }
    if (terminal?.type === "refused") {
      setStatus({ kind: "refused", reason: terminal.refusal.reason });
      // Wait for the re-render so the field is no longer read-only before focusing.
      setTimeout(() => (terminal.refusal.reason === "invalid_url" ? inputRef.current : alertRef.current)?.focus(), 0);
      return;
    }
    setStatus({ kind: "failed", requestId: terminal?.requestId });
    setTimeout(() => alertRef.current?.focus(), 0);
  }

  return (
    <form onSubmit={submit} noValidate aria-busy={checking} className="space-y-4">
      {status.kind === "refused" && !invalidUrl && (
        // Placeholder for the refusals later tickets produce; copy comes with them.
        <Alert headingRef={alertRef} heading="We can't analyse that repository">
          Try another public repository.
        </Alert>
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
