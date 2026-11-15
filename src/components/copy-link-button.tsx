"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAnnounce } from "@/components/announcer";
import { Button } from "@/components/ui/button";

/** Copies the current URL (the step included), says so for 3 s, and announces it (story 21). */
export function CopyLinkButton() {
  const announce = useAnnounce();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      announce("Link copied");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 3000);
    } catch {
      announce("Couldn't copy the link. Copy it from the address bar.");
    }
  };

  return (
    <Button variant="ghost" className="shrink-0 px-3 max-sm:w-11 max-sm:px-0" onClick={copy}>
      {copied ? <Check aria-hidden className="size-4 text-success" /> : <Copy aria-hidden className="size-4" />}
      <span className={copied ? "text-success max-sm:sr-only" : "max-sm:sr-only"}>{copied ? "Link copied" : "Copy link"}</span>
    </Button>
  );
}
