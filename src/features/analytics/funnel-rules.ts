/** Pure funnel math, kept out of the DB layer so it can be tested. */
export function rate(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}
