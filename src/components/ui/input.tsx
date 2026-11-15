import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "focus-ring h-11 w-full rounded-2xl border border-input bg-surface-1 px-4 text-base text-foreground placeholder:text-[#8b91a6] aria-invalid:border-destructive read-only:opacity-80",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
