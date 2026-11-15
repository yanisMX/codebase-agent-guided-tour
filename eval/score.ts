/**
 * Scoring of one tour against its reference (architecture.md, Evaluation). Pure functions.
 */

export type Reference = { keyFiles: readonly string[]; referenceOrder: readonly string[] };

export type ValidatorCounts = { pathsChecked: number; pathsValid: number } | undefined;

export type TourScore = { validity: number; recall: number; order: number; quality: number };

/** Paths in the archive listing, out of the paths the model returned before validation. */
export function fileValidityRate(counts: ValidatorCounts): number {
  if (!counts || counts.pathsChecked === 0) return 0;
  return counts.pathsValid / counts.pathsChecked;
}

/** Share of the expected key files that the tour visits. */
export function keyFileRecall(tourPaths: readonly string[], keyFiles: readonly string[]): number {
  if (keyFiles.length === 0) return 0;
  const visited = new Set(tourPaths);
  return keyFiles.filter((f) => visited.has(f)).length / keyFiles.length;
}

/**
 * Kendall tau between the tour order and the reference order, on the files both contain, scaled
 * to 0..1 as (tau + 1) / 2. With fewer than 2 shared files there is no order to compare: 0.
 */
export function orderAgreement(tourPaths: readonly string[], referenceOrder: readonly string[]): number {
  const rank = new Map(referenceOrder.map((path, i) => [path, i]));
  const shared = tourPaths.filter((p) => rank.has(p)).map((p) => rank.get(p) as number);
  if (shared.length < 2) return 0;
  let concordant = 0;
  let discordant = 0;
  for (let i = 0; i < shared.length; i++) {
    for (let j = i + 1; j < shared.length; j++) {
      if (shared[i] < shared[j]) concordant++;
      else discordant++;
    }
  }
  const tau = (concordant - discordant) / (concordant + discordant);
  return (tau + 1) / 2;
}

export function qualityScore(recall: number, order: number): number {
  return (recall + order) / 2;
}

export function scoreTour(args: { tourPaths: readonly string[]; reference: Reference; validator: ValidatorCounts }): TourScore {
  const recall = keyFileRecall(args.tourPaths, args.reference.keyFiles);
  const order = orderAgreement(args.tourPaths, args.reference.referenceOrder);
  return { validity: fileValidityRate(args.validator), recall, order, quality: qualityScore(recall, order) };
}
