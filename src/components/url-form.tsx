"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { useAnnounce } from "@/components/announcer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AnalysisProgress, STAGES } from "@/components/analysis-progress";
import { OpeningTour } from "@/components/opening-tour";
import { FailureAlert, RefusalAlert } from "@/components/refusal-alert";
import { parseTourPath } from "@/web/tour-path";
import { readTerminalLine, type StreamLine } from "@/web/analysis-stream";

type Status =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "analysing"; stage: number; files?: { done: number; total: number }; slow: boolean; waiting: boolean }
  | { kind: "opening"; repo: string; sha: string }
  | { kind: "refused"; reason: string; count?: unknown; retryAt?: unknown }
  | { kind: "failed"; requestId?: string }
  | { kind: "offline" };

const SLOW_AFTER_MS = 60_000;
/** Evaluation repository, cached before go-live (ticket 12). The link fills the field; it never submits. */
const EXAMPLE_URL = "https://github.com/pmndrs/zustand";

/** Display only: the server has already validated the URL when the first stage arrives. */
function repoName(url: string): string {
  const match = /github\.com\/([^/\s]+)\/([^/\s?#]+)/i.exec(url);
  return match ? `${match[1]}/${match[2].replace(/\.git$/i, "")}` : "this repository";
}

export function UrlForm({ initialUrl = "", onUrlChange }: { initialUrl?: string; onUrlChange?: (url: string) => void }) {
  const [url, setUrl] = useState(initialUrl);
  const announce = useAnnounce();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLHeadingElement>(null);
  const progressRef = useRef<HTMLHeadingElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const focusFieldRef = useRef(false);

  // Leaving the form (the navigation dialog closing) abandons the client wait; the server keeps working and caches the result.
  useEffect(() => () => abortRef.current?.abort(), []);

  const checking = status.kind === "checking";
  const invalidUrl = status.kind === "refused" && status.reason === "invalid_url";
  const lateStage = status.kind === "analysing" && status.stage >= 3;

  // Focus after the commit, so the field is no longer read-only and the alert exists.
  useEffect(() => {
    if (status.kind === "analysing") progressRef.current?.focus();
    else if (status.kind === "opening") progressRef.current?.focus();
    else if (status.kind === "refused" && status.reason === "invalid_url") inputRef.current?.focus();
    else if (status.kind === "refused" || status.kind === "failed" || status.kind === "offline") alertRef.current?.focus();
    else if (status.kind === "idle" && focusFieldRef.current) inputRef.current?.focus();
    focusFieldRef.current = false;
    // Only a change of kind moves focus; stage updates must not pull it back to the heading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.kind, status.kind === "refused" ? status.reason : null]);

  // "Taking longer than usual" after 60 s in stage 3 or 4 (counted from entering stage 3).
  useEffect(() => {
    if (!lateStage) return;
    const timer = setTimeout(() => setStatus((s) => (s.kind === "analysing" ? { ...s, slow: true } : s)), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [lateStage]);

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    if (checking) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus({ kind: "checking" });
    announce("");
    let lastStage = 0;
    const onLine = (line: StreamLine) => {
      if (line.type !== "stage" || controller.signal.aborted) return;
      const index = STAGES.findIndex((s) => s.key === line.stage);
      if (index < 0) {
        // `waiting`: another request is building this commit; keep the current stage.
        setStatus((s) => (s.kind === "analysing" ? { ...s, waiting: true } : { kind: "analysing", stage: 0, slow: false, waiting: true }));
        return;
      }
      const stage = index + 1;
      const files =
        typeof line.filesDone === "number" && typeof line.filesTotal === "number"
          ? { done: line.filesDone, total: line.filesTotal }
          : undefined;
      setStatus((s) => ({ kind: "analysing", stage, files, slow: s.kind === "analysing" ? s.slow : false, waiting: false }));
      // One polite announcement per stage change, never per file.
      if (stage !== lastStage) {
        lastStage = stage;
        announce(STAGES[index].label);
      }
    };

    let terminal;
    try {
      const response = await fetch("/api/analyses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: controller.signal,
      });
      terminal = response.ok ? await readTerminalLine(response, onLine) : { type: "failed" as const, requestId: undefined };
    } catch {
      if (!controller.signal.aborted) setStatus({ kind: "offline" });
      return;
    }
    if (controller.signal.aborted) return;

    if (terminal?.type === "tour") {
      // A tour that was already built: show the brief panel while the tour page loads.
      const target = parseTourPath(terminal.href);
      if (!target) {
        // Defence in depth: only ever navigate to a well-formed same-origin tour path.
        setStatus({ kind: "failed" });
        return;
      }
      if (terminal.cached) {
        setStatus({ kind: "opening", repo: `${target.owner}/${target.repo}`, sha: target.sha });
        announce("Opening your tour");
      }
      window.location.assign(terminal.href);
      return;
    }
    if (terminal?.type === "refused") {
      setStatus({ kind: "refused", reason: terminal.refusal.reason, count: terminal.refusal.count, retryAt: terminal.refusal.retryAt });
      return;
    }
    setStatus({ kind: "failed", requestId: terminal?.requestId });
  }

  function cancel() {
    abortRef.current?.abort();
    focusFieldRef.current = true;
    announce("");
    setStatus({ kind: "idle" });
  }

  const editUrl = () => inputRef.current?.focus();

  if (status.kind === "opening") {
    return (
      <div>
        <OpeningTour repo={status.repo} sha={status.sha} headingRef={progressRef} />
      </div>
    );
  }

  if (status.kind === "analysing") {
    return (
      <div>
        <AnalysisProgress
          repo={repoName(url)}
          stage={status.stage}
          files={status.files}
          slow={status.slow}
          waiting={status.waiting}
          headingRef={progressRef}
          onCancel={cancel}
        />
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate aria-busy={checking} className="space-y-4">
      {status.kind === "refused" && !invalidUrl && <RefusalAlert refusal={status} headingRef={alertRef} onEdit={editUrl} />}
      {(status.kind === "failed" || status.kind === "offline") && (
        <FailureAlert
          kind={status.kind}
          requestId={status.kind === "failed" ? status.requestId : undefined}
          headingRef={alertRef}
          onRetry={() => submit()}
          onEdit={editUrl}
        />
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
          onChange={(e) => {
            setUrl(e.target.value);
            onUrlChange?.(e.target.value);
          }}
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
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <Button type="submit" disabled={checking}>
          {checking ? "Checking..." : "Show me the tour"}
        </Button>
        <button
          type="button"
          disabled={checking}
          onClick={() => {
            setUrl(EXAMPLE_URL);
            onUrlChange?.(EXAMPLE_URL);
            inputRef.current?.focus();
          }}
          className="inline-flex min-h-11 items-center focus-ring rounded-lg px-1 text-primary underline decoration-1 underline-offset-4 transition-[text-underline-offset] hover:underline-offset-8 disabled:opacity-60"
        >
          Try an example: pmndrs/zustand
        </button>
      </div>
    </form>
  );
}
