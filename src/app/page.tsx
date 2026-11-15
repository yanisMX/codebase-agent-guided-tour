import { UrlForm } from "@/components/url-form";

/** Functional skeleton of the landing (ticket 02). The polished landing is ticket 10. */
export default function Home() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-4 py-16">
      <header className="space-y-4">
        <h1 className="text-[clamp(2.5rem,6vw,3.5rem)] font-semibold leading-tight tracking-tight">
          Know where to start reading any TypeScript repo.
        </h1>
        <p className="text-lg text-muted-foreground">
          Paste a public GitHub repository. Get a guided tour of 5 to 10 files, from the entry point to the core, with the
          code next to the explanation.
        </p>
      </header>
      <UrlForm />
      <footer className="text-sm text-muted-foreground">
        Code is analysed with Claude. Tours are cached per commit. No account, no personal data stored.
      </footer>
    </main>
  );
}
