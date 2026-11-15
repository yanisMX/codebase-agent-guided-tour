import type { Metadata } from "next";
import { connection } from "next/server";
import "./globals.css";

export const metadata: Metadata = {
  title: "Guided tour: know where to start reading any TypeScript repo",
  description: "Paste a public GitHub repository and get a guided tour of 5 to 10 files, from the entry point to the core.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Dynamic rendering: the per-request CSP nonce set by the proxy must reach Next's scripts.
  await connection();
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:left-4 focus:top-4 focus:rounded-lg focus:bg-background focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
