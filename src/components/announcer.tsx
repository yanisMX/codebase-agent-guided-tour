"use client";

import { createContext, useContext, useState } from "react";

const AnnounceContext = createContext<(message: string) => void>(() => {});

/** The one polite status region of the whole app (design.md, Components): stages, step changes, "Link copied". */
export function AnnouncerProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState("");
  return (
    <AnnounceContext.Provider value={setMessage}>
      {children}
      <div data-live-region role="status" aria-live="polite" className="sr-only">
        {message}
      </div>
    </AnnounceContext.Provider>
  );
}

export const useAnnounce = () => useContext(AnnounceContext);
