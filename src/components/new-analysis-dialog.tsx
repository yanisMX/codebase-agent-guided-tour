"use client";

import { Plus, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnnouncerProvider } from "@/components/announcer";
import { useTourMissing } from "@/components/tour-missing";
import { UrlForm } from "@/components/url-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { parseTourPath } from "@/web/tour-path";

/** `userAgentData.platform` where the browser has it, the deprecated `navigator.platform` otherwise. */
function platform(): string {
  const data = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  return data?.platform || navigator.platform;
}

const noSubscription = () => () => {};
/** `⌘K` on Apple platforms, `Ctrl K` elsewhere; nothing on the server and during hydration (no mismatch). */
function useShortcutHint(): string | null {
  return useSyncExternalStore(
    noSubscription,
    () => (/Mac|iPhone|iPad/.test(platform()) ? "⌘K" : "Ctrl K"),
    () => null,
  );
}

/**
 * The bar's "New analysis" (story 28a). On the landing the field is already the hero, so the button
 * is an in-page link that scrolls to it and focuses it; everywhere else it opens a native modal
 * `<dialog>` hosting the same `UrlForm` (focus trap, Esc, inert background and focus return come
 * from the platform). `Ctrl K` / `⌘K` does the same as the button. Closing the dialog unmounts the
 * form, which abandons any client wait; the typed URL is kept for the next opening.
 */
export function NewAnalysisDialog() {
  const pathname = usePathname();
  const onLanding = pathname === "/";
  const tourMissing = useTourMissing();
  const onTour = parseTourPath(pathname) !== null && !tourMissing;
  const hint = useShortcutHint();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const pressedOnScrim = useRef(false);
  const [open, setOpen] = useState(false);
  /** Each request to open bumps this, so a request made before the previous `close` event arrived still opens it. */
  const [requests, setRequests] = useState(0);
  const [url, setUrl] = useState("");

  const request = () => {
    setOpen(true);
    setRequests((n) => n + 1);
  };

  const focusHeroField = () => {
    window.scrollTo({ top: 0 });
    document.getElementById("repo-url")?.focus();
  };

  // The shortcut: a modified key, so a single-key-shortcut rule does not apply (WCAG 2.1.4).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault(); // the browser's own Ctrl K must not fire
      if (dialog.current?.open) return;
      if (onLanding) focusHeroField();
      else request();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  // Open after the form is in the tree, then put the focus in the field.
  useEffect(() => {
    if (requests === 0 || !dialog.current) return;
    if (!dialog.current.open) dialog.current.showModal();
    dialog.current.querySelector<HTMLElement>("#repo-url")?.focus();
  }, [requests]);

  const onClose = () => {
    // The `close` event arrives a moment after the dialog closed: a new request in between wins.
    if (dialog.current?.open) return;
    setOpen(false);
    // Opened by the shortcut, nothing had focus to return to: the button is the trigger.
    if (!document.activeElement || document.activeElement === document.body) trigger.current?.focus();
  };

  const label = (
    <>
      <Plus aria-hidden className="size-4" />
      <span className="max-sm:sr-only">New analysis</span>
      {hint && (
        <kbd aria-hidden className="hidden rounded-md bg-[rgb(10_11_18/0.12)] px-1.5 font-mono text-xs text-primary-foreground lg:inline">
          {hint}
        </kbd>
      )}
    </>
  );
  const buttonClass = "shrink-0 max-sm:w-11 max-sm:px-0";

  return (
    <>
      {onLanding ? (
        <a
          ref={trigger as React.Ref<HTMLAnchorElement>}
          href="#repo-url"
          aria-keyshortcuts="Control+K Meta+K"
          onClick={(event) => {
            event.preventDefault();
            focusHeroField();
          }}
          className={cn(buttonVariants(), buttonClass)}
        >
          {label}
        </a>
      ) : (
        <Button ref={trigger as React.Ref<HTMLButtonElement>} aria-keyshortcuts="Control+K Meta+K" className={buttonClass} onClick={request}>
          {label}
        </Button>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="new-analysis-title"
        onClose={onClose}
        onPointerDown={(event) => {
          pressedOnScrim.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          // A selection that starts in the field and ends over the scrim is not a click on the scrim.
          if (event.target === event.currentTarget && pressedOnScrim.current) dialog.current?.close();
          pressedOnScrim.current = false;
        }}
        className="nav-dialog max-sm:[&_button[type=submit]]:w-full fixed inset-x-0 top-3 m-0 mx-auto max-w-none max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-2rem)] overflow-auto rounded-[1.25rem] border border-border-strong bg-surface-2 p-0 text-foreground shadow-[0_50px_120px_-30px_rgb(0_0_0/0.9),0_0_120px_-30px_rgb(129_140_248/0.4)] sm:top-[12vh] sm:w-[min(40rem,calc(100vw-2rem))]"
      >
        {open && (
          // showModal() makes the rest of the page inert, so the form announces into a region inside the dialog.
          <AnnouncerProvider>
            <div className="space-y-4 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="new-analysis-title" className="text-xl font-semibold tracking-tight">
                    Analyse a repository
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Paste a public GitHub URL.
                    {onTour && <span data-nav-context> Your current tour stays one click away.</span>}
                  </p>
                </div>
                <Button variant="outline" className="shrink-0 px-3 max-sm:w-11 max-sm:px-0" onClick={() => dialog.current?.close()}>
                  <X aria-hidden className="size-4" />
                  <span className="max-sm:sr-only">Close</span>
                </Button>
              </div>
              <UrlForm initialUrl={url} onUrlChange={setUrl} />
              <p className="hidden justify-end text-sm text-muted-foreground sm:flex [@media(hover:none)]:hidden">Esc to close</p>
            </div>
          </AnnouncerProvider>
        )}
      </dialog>
    </>
  );
}
