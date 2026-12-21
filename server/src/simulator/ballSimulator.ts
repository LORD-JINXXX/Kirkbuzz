
import { createNextBall } from "../services/match.service";

const runningMatches = new Set<string>();

export function startSimulator(matchId: string) {
  // Prevent duplicate simulator loops in this process.
  if (runningMatches.has(matchId)) {
    console.log(`Simulator already running: ${matchId}`);
    return;
  }

  runningMatches.add(matchId);

  console.log(`Simulator started for match: ${matchId}`);

  const run = async () => {
    try {
      const ball = await createNextBall(matchId);

      if (!ball) {
        console.log(`Simulator stopped: ${matchId}`);
        runningMatches.delete(matchId);
        return;
      }

      console.log(
        `Ball ${ball.seq}: ${ball.totalRuns} runs`
      );
    } catch (error) {
      console.error("Simulator error:", error);
    }

    // Keep generating even if one iteration fails.
    if (runningMatches.has(matchId)) {
      setTimeout(run, 2000);
    }
  };

  void run();
}
