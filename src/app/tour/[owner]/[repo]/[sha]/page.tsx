import { notFound } from "next/navigation";
import { TourView } from "@/components/tour-view";
import { getAnalyser } from "@/server/composition-root";

export default async function TourPage({ params }: { params: Promise<{ owner: string; repo: string; sha: string }> }) {
  const { owner, repo, sha } = await params;
  // loadTour validates the segments and the stored record; anything invalid or absent is null.
  const tour = await (await getAnalyser()).loadTour({ owner, repo, sha });
  if (!tour) notFound();
  const { repo: tourRepo, overview, steps } = tour;
  return <TourView tour={{ repo: tourRepo, overview, steps }} />;
}
