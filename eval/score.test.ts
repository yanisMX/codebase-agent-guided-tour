import { describe, expect, it } from "vitest";
import { fileValidityRate, keyFileRecall, orderAgreement, qualityScore, scoreTour } from "./score";

// Worked example, computed by hand.
// Reference order: A B C D. Key files: A B C E. Tour steps: B A C X D.
//  - recall: A, B, C are in the tour, E is not -> 3 / 4 = 0.75
//  - files shared with the reference order, in tour order: B A C D; reference ranks 1 0 2 3
//    pairs: (B,A) discordant, the other 5 concordant -> tau = (5 - 1) / 6 = 2/3 -> agreement (tau + 1) / 2 = 5/6
//  - quality = (3/4 + 5/6) / 2 = 19/24
const referenceOrder = ["A", "B", "C", "D"];
const keyFiles = ["A", "B", "C", "E"];
const tourPaths = ["B", "A", "C", "X", "D"];

describe("tour scoring", () => {
  it("key-file recall is the share of key files the tour visits", () => {
    expect(keyFileRecall(tourPaths, keyFiles)).toBeCloseTo(0.75, 10);
  });

  it("order agreement is Kendall tau on the shared files, scaled to 0..1", () => {
    expect(orderAgreement(tourPaths, referenceOrder)).toBeCloseTo(5 / 6, 10);
  });

  it("order agreement is 1 for the reference order and 0 for the reverse", () => {
    expect(orderAgreement(["A", "B", "C", "D"], referenceOrder)).toBe(1);
    expect(orderAgreement(["D", "C", "B", "A"], referenceOrder)).toBe(0);
  });

  it("order agreement is 0 when fewer than 2 files are shared (no evidence of order)", () => {
    expect(orderAgreement(["A", "X", "Y"], referenceOrder)).toBe(0);
    expect(orderAgreement(["X", "Y"], referenceOrder)).toBe(0);
  });

  it("quality is the mean of recall and order agreement", () => {
    expect(qualityScore(0.75, 5 / 6)).toBeCloseTo(19 / 24, 10);
  });

  it("file validity is valid paths over paths the model returned, 0 when it returned none", () => {
    expect(fileValidityRate({ pathsChecked: 10, pathsValid: 9 })).toBeCloseTo(0.9, 10);
    expect(fileValidityRate({ pathsChecked: 0, pathsValid: 0 })).toBe(0);
    expect(fileValidityRate(undefined)).toBe(0);
  });

  it("scoreTour combines the three on the worked example", () => {
    const score = scoreTour({ tourPaths, reference: { keyFiles, referenceOrder }, validator: { pathsChecked: 5, pathsValid: 5 } });
    expect(score.validity).toBe(1);
    expect(score.recall).toBeCloseTo(0.75, 10);
    expect(score.order).toBeCloseTo(5 / 6, 10);
    expect(score.quality).toBeCloseTo(19 / 24, 10);
  });
});
