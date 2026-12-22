

export interface BallOutcome {
  batterRuns: number;
  extras: number;
  totalRuns: number;

  extraType: string | null;
  noBallType: "front-foot" | "waist-high" | null;

  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;

  isFreeHit: boolean;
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

// Maximum legal deliveries in an innings.
export function getBallsPerInnings(
  oversPerInnings: number
): number {
  return oversPerInnings * 6;
}

// Check whether an innings has finished.
export function isInningsComplete(
  wickets: number,
  legalBalls: number,
  oversPerInnings: number
): boolean {
  return (
    wickets >= 10 ||
    legalBalls >= getBallsPerInnings(oversPerInnings)
  );
}

// Calculate second-innings chase information.
export function calculateChase(
  target: number,
  totalRuns: number,
  legalBalls: number,
  oversPerInnings: number
) {
  const ballsRemaining = Math.max(
    0,
    getBallsPerInnings(oversPerInnings) - legalBalls
  );

  const runsRequired = Math.max(0, target - totalRuns);

  const requiredRunRate =
    ballsRemaining > 0 && runsRequired > 0
      ? Number(
          (runsRequired / (ballsRemaining / 6)).toFixed(2)
        )
      : 0;

  return {
    target,
    runsRequired,
    ballsRemaining,
    requiredRunRate
  };
}
