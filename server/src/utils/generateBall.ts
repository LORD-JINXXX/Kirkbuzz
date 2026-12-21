
import { BallOutcome } from "../services/scoring.service";

export function generateBall(): BallOutcome {
  const random = Math.random() * 100;

  // Dot ball: 30%
  if (random < 30) {
    return {
      batterRuns: 0,
      extras: 0,
      totalRuns: 0,
      extraType: null,
      isLegal: true,
      wicket: false
    };
  }

  // Single: 25%
  if (random < 55) {
    return {
      batterRuns: 1,
      extras: 0,
      totalRuns: 1,
      extraType: null,
      isLegal: true,
      wicket: false
    };
  }

  // Two runs: 15%
  if (random < 70) {
    return {
      batterRuns: 2,
      extras: 0,
      totalRuns: 2,
      extraType: null,
      isLegal: true,
      wicket: false
    };
  }

  // Four: 15%
  if (random < 85) {
    return {
      batterRuns: 4,
      extras: 0,
      totalRuns: 4,
      extraType: null,
      isLegal: true,
      wicket: false
    };
  }

  // Six: 8%
  if (random < 93) {
    return {
      batterRuns: 6,
      extras: 0,
      totalRuns: 6,
      extraType: null,
      isLegal: true,
      wicket: false
    };
  }

  // Wide: 3%
  if (random < 96) {
    return {
      batterRuns: 0,
      extras: 1,
      totalRuns: 1,
      extraType: "wide",
      isLegal: false,
      wicket: false
    };
  }

  // No ball: 2%
  if (random < 98) {
    return {
      batterRuns: 0,
      extras: 1,
      totalRuns: 1,
      extraType: "no-ball",
      isLegal: false,
      wicket: false
    };
  }

  // Wicket: 2%
  return {
    batterRuns: 0,
    extras: 0,
    totalRuns: 0,
    extraType: null,
    isLegal: true,
    wicket: true
  };
}
