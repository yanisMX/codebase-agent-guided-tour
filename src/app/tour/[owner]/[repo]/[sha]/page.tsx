import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TourView } from "@/components/tour-view";
import { getAnalyser } from "@/server/composition-root";
import { highlight } from "@/web/highlight";

type PageProps = {
  params: Promise<{ owner: string; repo: string; sha: string }>;
  searchParams: Promise<{ step?: string | string[] }>;
};

/** `?step=N` with N in 1..total selects a step; anything else (absent, 0, text, out of range) is the overview. */
function parseStep(value: string | string[] | undefined, total: number): number {
  if (typeof value !== "string" || !/^[0-9]{1,2}$/.test(value)) return 0;
  const step = Number(value);
  return step >= 1 && step <= total ? step : 0;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { owner, repo, sha } = await params;
  const tour = await (await getAnalyser()).loadTour({ owner, repo, sha });
  if (!tour) return {};
  const step = parseStep((await searchParams).step, tour.steps.length);
  const where = `${tour.repo.owner}/${tour.repo.name} · Guided tour`;
  return { title: step === 0 ? `Overview · ${where}` : `Step ${step} of ${tour.steps.length}: ${tour.steps[step - 1].path} · ${where}` };
}

export default async function TourPage({ params, searchParams }: PageProps) {
  const { owner, repo, sha } = await params;
  // loadTour validates the segments and the stored record; anything invalid or absent is null.
  const tour = await (await getAnalyser()).loadTour({ owner, repo, sha });
  if (!tour) notFound();
  const { step } = await searchParams;
  // Highlighting happens here, on the server: the client gets tokens, not a highlighter and not HTML (T4).
  const steps = await Promise.all(
    tour.steps.map(async ({ path, label, role, why, githubUrl, code }) => ({
      path,
      label,
      role,
      why,
      githubUrl,
      code: { lines: await highlight(code.text, path), totalLines: code.totalLines, truncated: code.truncated },
    })),
  );
  return <TourView tour={{ repo: tour.repo, overview: tour.overview, steps }} initialStep={parseStep(step, steps.length)} />;
}
