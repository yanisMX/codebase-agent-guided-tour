import { Download, FileCode, FileText, FolderTree, Gauge, Globe, Network, Route } from "lucide-react";
import { UrlForm } from "@/components/url-form";
import { ExampleStep } from "@/components/landing/example-step";
import { buttonVariants } from "@/components/ui/button";

/** One container for the header and every section: equal left and right edges (80 px margin at 1440, 16 px on a phone). */
const WRAP = "mx-auto w-full max-w-[1280px] px-4 sm:px-8 xl:px-0";
/** 12-column grid, 24 px gap: the two-column splits start their right column on column 7. */
const SPLIT = "grid gap-10 lg:grid-cols-12 lg:gap-x-6";

const CARD =
  "rounded-2xl border border-border-strong bg-surface-1 p-6 transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-primary/50";

const STAGES = [
  { icon: Download, name: "Download", text: "We fetch the latest commit of the repository from GitHub." },
  { icon: Network, name: "Read the structure", text: "We list the source files and follow their imports to find the entry points." },
  { icon: FileText, name: "Summarise files", text: "Claude reads each source file and writes a short summary of it." },
  { icon: Route, name: "Compose the tour", text: "Claude picks 5 to 10 files and puts them in reading order, from the entry point to the core." },
];

const LIMITS = [
  { icon: Globe, title: "Public repositories only", text: "Private ones aren't supported yet." },
  { icon: FileCode, title: "TypeScript or JavaScript", text: "Other languages are planned." },
  {
    icon: FolderTree,
    title: "Up to 200 source files",
    text: (
      <>
        In <code className="font-mono text-[0.9em]">src/</code>, <code className="font-mono text-[0.9em]">app/</code> or{" "}
        <code className="font-mono text-[0.9em]">lib/</code>. Monorepos with <code className="font-mono text-[0.9em]">packages/*</code>{" "}
        aren&apos;t supported yet.
      </>
    ),
  },
  { icon: Gauge, title: "10 new tours a day per visitor", text: "Tours that already exist open instantly." },
];

function SectionIntro({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <div className="max-w-2xl">
      <p aria-hidden className="font-mono text-sm uppercase tracking-[0.14em] text-primary">
        {eyebrow}
      </p>
      <h2 id={id} className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-lg text-muted-foreground">{children}</p>
    </div>
  );
}

/** Landing (ticket 10). The form, its progress and its refusals live in `UrlForm`; this is the composition around it. */
export default function Home() {
  return (
    <>
      <main id="main">
        <section
          data-hero
          aria-label="Introduction"
          className="on-glow relative isolate overflow-hidden py-12 sm:py-16 lg:flex lg:min-h-[calc(100svh-3.5rem)] lg:items-center"
        >
          <div data-glow aria-hidden="true" className="hero-glow" />
          <div aria-hidden="true" className="hero-grid" />
          <div className={`${WRAP} ${SPLIT} lg:items-center`}>
            <div className="lg:col-span-6">
              <p
                data-enter
                style={{ "--i": 0 } as React.CSSProperties}
                className="mb-6 inline-flex min-h-8 items-center gap-2 rounded-full border border-border-strong bg-white/[0.04] px-3 text-sm text-muted-foreground"
              >
                <b className="font-semibold text-primary">Free</b> No account, public repositories
              </p>
              <h1
                data-enter
                style={{ "--i": 1 } as React.CSSProperties}
                className="text-balance text-[clamp(2.5rem,5.6vw+0.4rem,4.5rem)] font-[650] leading-[1.02] tracking-[-0.035em]"
              >
                Know where to start reading <span className="grad-text">any TypeScript repo.</span>
              </h1>
              <p data-enter style={{ "--i": 2 } as React.CSSProperties} className="mt-5 max-w-[56ch] text-lg text-muted-foreground sm:text-[1.15rem]">
                Paste a public GitHub repository. Get a guided tour of 5 to 10 files, from the entry point to the core, with the code
                next to the explanation.
              </p>
              <div data-enter style={{ "--i": 3 } as React.CSSProperties} className="mt-8 max-w-xl">
                <UrlForm />
              </div>
            </div>
            <div data-enter style={{ "--i": 3 } as React.CSSProperties} className="relative min-w-0 lg:col-span-6">
              <div data-frame-back aria-hidden="true" className="frame-back frame-back-1" />
              <div data-frame-back aria-hidden="true" className="frame-back frame-back-2" />
              <div data-frame-ring className="frame-ring">
                <ExampleStep />
              </div>
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-heading" className="scroll-mt-14 border-t border-border py-20 sm:py-24">
          <div className={WRAP}>
            <SectionIntro id="how-heading" eyebrow="Pipeline" title="How it works">
              Four stages, usually under a minute for a repository you have never seen. The result is cached, so the next visitor
              gets it instantly.
            </SectionIntro>
            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STAGES.map((stage, i) => (
                <li key={stage.name} className={CARD}>
                  <div className="flex items-center justify-between">
                    <span aria-hidden className="grid size-10 place-items-center rounded-xl border border-border-strong bg-white/[0.04] text-primary">
                      <stage.icon className="size-5" />
                    </span>
                    <p className="font-mono text-sm text-muted-foreground">
                      <span className="sr-only">Stage </span>0{i + 1}
                    </p>
                  </div>
                  <h3 className="mt-6 text-lg font-semibold">{stage.name}</h3>
                  <p className="mt-1.5 text-muted-foreground">{stage.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="limits-heading" className="border-t border-border py-20 sm:py-24">
          <div className={WRAP}>
            <SectionIntro id="limits-heading" eyebrow="Scope" title="What it can read">
              A proof of concept with honest limits. When a repository is out of scope, you are told why before anything is spent.
            </SectionIntro>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2">
              {LIMITS.map((limit) => (
                <li key={limit.title} className={`${CARD} flex gap-4`}>
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl border border-border-strong bg-white/[0.04] text-primary">
                    <limit.icon className="size-5" />
                  </span>
                  <div>
                    <h3 className="font-semibold">{limit.title}</h3>
                    <p className="mt-1 text-muted-foreground">{limit.text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <a href="#repo-url" className={`${buttonVariants()} mt-10`}>
              Paste a repository
            </a>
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
