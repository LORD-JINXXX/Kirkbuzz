
import { createNextBall } from "../services/match.service";
import { Match } from "../models/Match";

const runningMatches = new Set<string>();

const BALL_INTERVAL_MS = 2000;

export function startSimulator(matchId: string) {
  if (runningMatches.has(matchId)) {
    console.log(`Simulator already running: ${matchId}`);
    return;
  }

  runningMatches.add(matchId);

  console.log(`Simulator started for match: ${matchId}`);

  const run = async () => {
    try {
      const match = await Match.findById(matchId);

      if (!match || match.status === "completed") {
        console.log(`Simulator stopped: ${matchId}`);
        runningMatches.delete(matchId);
        return;
      }

      if (match.status === "innings_break") {
        setTimeout(run, 1000);
        return;
      }

      const ball = await createNextBall(matchId);

      if (ball) {
        console.log(
          `Innings ${ball.innings} | Ball ${ball.seq} | ${ball.totalRuns} runs`
        );
      }
    } catch (error) {
      console.error("Simulator error:", error);
    }

    if (runningMatches.has(matchId)) {
      setTimeout(run, BALL_INTERVAL_MS);
    }
  };

  void run();
}
