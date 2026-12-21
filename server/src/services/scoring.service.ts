
export interface BallOutcome {
  batterRuns: number;
  extras: number;
  totalRuns: number;
  extraType: string | null;
  isLegal: boolean;
  wicket: boolean;
}

export function calculateScoreUpdate(
  outcome: BallOutcome
) {
  return {
    totalRuns: outcome.totalRuns,
    wickets: outcome.wicket ? 1 : 0,
    legalBalls: outcome.isLegal ? 1 : 0
  };
}

export function getOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const remainingBalls = legalBalls % 6;

  return `${completedOvers}.${remainingBalls}`;
}

export function getRunRate(
  totalRuns: number,
  legalBalls: number
): number {
  if (legalBalls === 0) return 0;

  return Number(
    (totalRuns / (legalBalls / 6)).toFixed(2)
  );
}
