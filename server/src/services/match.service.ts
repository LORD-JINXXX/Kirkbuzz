import { Match } from "../models/Match";
import { Ball } from "../models/Ball";
import { generateBall } from "../utils/generateBall";
import { matchEvents } from "../events/matchEvents";
import { calculateScoreUpdate } from "./scoring.service";

export async function ensureDemoMatch() {
  const match = await Match.findById("demo");

  if (match) return match;

  return Match.create({
    _id: "demo",
    teamA: "India",
    teamB: "Australia",
    status: "live",
    innings: 1,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    nextSeq: 0,
  });
}

export async function getMatches() {
  return Match.find().sort({ createdAt: -1 }).lean();
}

export async function getBallsSince(matchId: string, since: number) {
  return Ball.find({
    matchId,
    seq: { $gt: since },
  })
    .sort({ seq: 1 })
    .lean();
}

export async function createNextBall(matchId: string) {
  // Read current match state.
  const currentMatch = await Match.findById(matchId);

  if (!currentMatch || currentMatch.status !== "live") {
    return null;
  }

  // Atomically allocate the next sequence number.
  const updatedMatch = await Match.findByIdAndUpdate(
    matchId,
    { $inc: { nextSeq: 1 } },
    { new: true },
  );

  if (!updatedMatch) return null;

  // Generate the delivery.
  const outcome = generateBall();

  const ballInOver = (currentMatch.legalBalls % 6) + 1;

  const over = Math.floor(currentMatch.legalBalls / 6);

  const ball = await Ball.create({
    matchId,
    seq: updatedMatch.nextSeq,
    innings: currentMatch.innings,

    over,
    ballInOver,

    batsman: "Player A",
    bowler: "Player B",

    ...outcome,
  });

  // Update the match scoreboard.
  const scoreUpdate = calculateScoreUpdate(outcome);

  await Match.findByIdAndUpdate(matchId, {
    $inc: {
      totalRuns: scoreUpdate.totalRuns,
      wickets: scoreUpdate.wickets,
      legalBalls: scoreUpdate.legalBalls,
    },
    $set: {
      lastSeq: ball.seq,
    },
  });

  // Convert to a plain object before broadcasting.
  const ballEvent = {
    ...ball.toObject(),
    type: "ball",
  };

  // Broadcast only after persistence.
  matchEvents.emit("ball", ballEvent);

  return ballEvent;
}
