
import { BallOutcome } from "../services/scoring.service";

export function generateBall(isFreeHit = false): BallOutcome {
  const random = Math.random() * 100;

  // Dot ball: 30%
  if (random < 30) {
    return {
      batterRuns: 0,
      extras: 0,
      totalRuns: 0,
      extraType: null,
      noBallType: null,
      isLegal: true,
      wicket: false,
      wicketType: null,
      isFreeHit,
    };
  }

  // Single: 25%
  if (random < 55) {
    return {
      batterRuns: 1,
      extras: 0,
      totalRuns: 1,
      extraType: null,
      noBallType: null,
      isLegal: true,
      wicket: false,
      wicketType: null,
      isFreeHit,
    };
  }

  // Two runs: 15%
  if (random < 70) {
    return {
      batterRuns: 2,
      extras: 0,
      totalRuns: 2,
      extraType: null,
      noBallType: null,
      isLegal: true,
      wicket: false,
      wicketType: null,
      isFreeHit,
    };
  }

  // Four: 15%
  if (random < 85) {
    return {
      batterRuns: 4,
      extras: 0,
      totalRuns: 4,
      extraType: null,
      noBallType: null,
      isLegal: true,
      wicket: false,
      wicketType: null,
      isFreeHit,
    };
  }

  // Six: 8%
  if (random < 93) {
    return {
      batterRuns: 6,
      extras: 0,
      totalRuns: 6,
      extraType: null,
      noBallType: null,
      isLegal: true,
      wicket: false,
      wicketType: null,
      isFreeHit,
    };
  }

  // Wide: 3%
  if (random < 96) {
    return {
      batterRuns: 0,
      extras: 1,
      totalRuns: 1,
      extraType: "wide",
      noBallType: null,
      isLegal: false,
      wicket: false,
      wicketType: null,
      isFreeHit,
    };
  }

  // No-ball: 2% split between front-foot and waist-high.
  if (random < 98) {
    const noBallType =
      Math.random() < 0.5 ? "front-foot" : "waist-high";

    return {
      batterRuns: 0,
      extras: 1,
      totalRuns: 1,
      extraType: "no-ball",
      noBallType,
      isLegal: false,
      wicket: false,
      wicketType: null,
      isFreeHit,
    };
  }

  // Wicket: only run-out is possible on a free hit.
  const wicketType = isFreeHit ? "run-out" : "bowled";

  return {
    batterRuns: 0,
    extras: 0,
    totalRuns: 0,
    extraType: null,
    noBallType: null,
    isLegal: true,
    wicket: true,
    wicketType,
    isFreeHit,
  };
}
