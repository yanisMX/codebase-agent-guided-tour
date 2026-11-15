import { Compass } from "lucide-react";
import { UrlForm } from "@/components/url-form";
import { ExampleStep } from "@/components/landing/example-step";
import { buttonVariants } from "@/components/ui/button";

/** One container for the header and every section: equal left and right edges (80 px margin at 1440, 16 px on a phone). */
const WRAP = "mx-auto w-full max-w-[1280px] px-4 sm:px-8 xl:px-0";
/** 12-column grid, 24 px gap: the two-column splits start their right column on column 7. */
const SPLIT = "grid gap-10 lg:grid-cols-12 lg:gap-x-6";

const STAGES = [
  { name: "Download", text: "We fetch the latest commit of the repository from GitHub." },
  { name: "Read the structure", text: "We list the source files and follow their imports to find the entry points." },
  { name: "Summarise files", text: "Claude reads each source file and writes a short summary of it." },
  { name: "Compose the tour", text: "Claude picks 5 to 10 files and puts them in reading order, from the entry point to the core." },
];

/** Landing (ticket 10). The form, its progress and its refusals live in `UrlForm`; this is the composition around it. */
export default function Home() {
  return (
    <>
      <header className="border-b border-border">
        <div className={`${WRAP} flex h-16 items-center gap-2`}>
          <Compass aria-hidden="true" className="size-6 text-primary" />
          <p className="text-lg font-semibold tracking-tight">Guided tour</p>
        </div>
      </header>

      <main id="main">
        <section className="py-12 sm:py-16 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center">
          <div className={`${WRAP} ${SPLIT} lg:items-start`}>
            <div className="space-y-6 lg:col-span-6">
              <h1
                data-enter
                style={{ "--i": 0 } as React.CSSProperties}
                className="text-balance text-[clamp(2.5rem,5vw+0.5rem,3.5rem)] font-semibold leading-[1.05] tracking-tight"
              >
                Know where to start reading any TypeScript repo.
              </h1>
              <p data-enter style={{ "--i": 1 } as React.CSSProperties} className="max-w-[60ch] text-lg text-muted-foreground">
                Paste a public GitHub repository. Get a guided tour of 5 to 10 files, from the entry point to the core, with the code
                next to the explanation.
              </p>
              <div data-enter style={{ "--i": 2 } as React.CSSProperties} className="pt-2">
                <UrlForm />
              </div>
            </div>
            <div data-enter style={{ "--i": 3 } as React.CSSProperties} className="min-w-0 lg:col-span-6">
              <ExampleStep />
            </div>
          </div>
        </section>

        <section aria-labelledby="how-heading" className="border-t border-border py-16 sm:py-24 lg:py-28">
          <div className={`${WRAP} ${SPLIT} lg:items-start`}>
            <h2 id="how-heading" className="text-3xl font-semibold tracking-tight sm:text-4xl lg:col-span-6">
              How it works
            </h2>
            <ol className="space-y-6 lg:col-span-6">
              {STAGES.map((stage, i) => (
                <li key={stage.name} className="grid grid-cols-[2.5rem_1fr] gap-x-2 border-t border-border pt-4">
                  <p className="font-mono text-lg text-muted-foreground">
                    <span className="sr-only">Stage </span>
                    {i + 1}
                  </p>
                  <div>
                    <h3 className="text-lg font-semibold">{stage.name}</h3>
                    <p className="text-muted-foreground">{stage.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="limits-heading" className="border-t border-border py-16 sm:py-24 lg:py-28">
          <div className={`${WRAP} ${SPLIT} lg:items-start`}>
            <div className="space-y-8 lg:col-span-6">
              <h2 id="limits-heading" className="text-3xl font-semibold tracking-tight sm:text-4xl">
                What it can read
              </h2>
              <a href="#repo-url" className={buttonVariants()}>
                Paste a repository
              </a>
            </div>
            <ul className="space-y-4 text-lg lg:col-span-6">
              <li className="border-t border-border pt-4">Public repositories only. Private ones aren&apos;t supported yet.</li>
              <li className="border-t border-border pt-4">TypeScript or JavaScript projects. Other languages are planned.</li>
              <li className="border-t border-border pt-4">
                Up to 200 source files in <code className="font-mono text-[0.9em]">src/</code>,{" "}
                <code className="font-mono text-[0.9em]">app/</code> or <code className="font-mono text-[0.9em]">lib/</code>. Monorepos
                with <code className="font-mono text-[0.9em]">packages/*</code> aren&apos;t supported yet.
              </li>
              <li className="border-t border-border pt-4">10 new tours a day per visitor. Tours that already exist open instantly.</li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-10">
        <p className={`${WRAP} text-sm text-muted-foreground`}>
          Code is analysed with Claude. Tours are cached per commit. No account, no personal data stored.
        </p>
      </footer>
    </>
  );
}
