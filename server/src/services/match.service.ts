
import { Match } from "../models/Match";
import { Ball } from "../models/Ball";
import { generateBall } from "../utils/generateBall";
import { matchEvents } from "../events/matchEvents";
import { calculateScoreUpdate, isInningsComplete } from "./scoring.service";
import { seedDemoPlayers, createInningsDetails } from "./player.service";
import { scoreCompletedOver, generateAiCommentary } from "./fan.service";

const INNINGS_BREAK_MS = 10000;
const processingMatches = new Set<string>();

function getOpeningBowlerName(team: string): string {
  return team === "India" ? "Jasprit Bumrah" : "Pat Cummins";
}

function swapStrike(
  inningsDetails: {
    striker: { toString(): string } | null;
    nonStriker: { toString(): string } | null;
  },
) {
  const previousStriker = inningsDetails.striker;

  inningsDetails.striker = inningsDetails.nonStriker as typeof inningsDetails.striker;
  inningsDetails.nonStriker = previousStriker;
}

export async function createNewMatch() {
  await seedDemoPlayers();

  // Find the highest existing match number.
  const matches = await Match.find({}).select("_id matchNumber").lean();

  const highestNumber = Math.max(
    0,
    ...matches.map((match) => {
      if (typeof match.matchNumber === "number") {
        return match.matchNumber;
      }

      if (match._id === "demo") {
        return 1;
      }

      const matchIdNumber = String(match._id).match(/^match-(\d+)$/);

      return matchIdNumber ? Number(matchIdNumber[1]) : 0;
    }),
  );

  const matchNumber = highestNumber + 1;
  const matchId = `match-${matchNumber}`;

  const teams = ["India", "Australia"];
  const tossWinner = teams[Math.floor(Math.random() * teams.length)];

  const tossDecision = Math.random() < 0.5 ? "bat" : "bowl";

  const battingFirst =
    tossDecision === "bat"
      ? tossWinner
      : teams.find((team) => team !== tossWinner)!;

  const bowlingFirst = teams.find((team) => team !== battingFirst)!;

  const openingBowlerName = getOpeningBowlerName(bowlingFirst);

  const innings1Details = await createInningsDetails(
    battingFirst,
    bowlingFirst,
    openingBowlerName,
  );

  return Match.create({
    _id: matchId,
    matchNumber,

    teamA: "India",
    teamB: "Australia",

    tossWinner,
    tossDecision,
    battingFirst,
    bowlingFirst,

    format: "T20",
    oversPerInnings: 20,
    status: "upcoming",

    innings: 1,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,

    isFreeHitPending: false,

    innings1: { totalRuns: 0, wickets: 0, legalBalls: 0 },
    innings2: { totalRuns: 0, wickets: 0, legalBalls: 0 },

    innings1Details,
    innings2Details: null,

    target: null,
    result: null,

    nextSeq: 0,
    lastSeq: 0,
  });
}

export async function startMatch(matchId: string) {
  const match = await Match.findById(matchId);

  if (!match) {
    throw new Error("Match not found.");
  }

  if (match.status !== "upcoming") {
    throw new Error("Only upcoming matches can be started.");
  }

  if (!match.battingFirst || !match.bowlingFirst || !match.innings1Details) {
    throw new Error("Match setup is incomplete.");
  }

  match.status = "live";

  await match.save();

  emitMatchState(match);

  return match;
}

export async function ensureDemoMatch() {
  await seedDemoPlayers();

  const existingMatch = await Match.findById("demo");

  if (existingMatch) {
    if (existingMatch.status === "completed") {
      existingMatch.status = "live";
      existingMatch.innings = 1;
      existingMatch.totalRuns = 0;
      existingMatch.wickets = 0;
      existingMatch.legalBalls = 0;
      existingMatch.isFreeHitPending = false;
      existingMatch.innings1 = { totalRuns: 0, wickets: 0, legalBalls: 0 };
      existingMatch.innings2 = { totalRuns: 0, wickets: 0, legalBalls: 0 };
      existingMatch.innings1Details = await createInningsDetails("India", "Australia", "Pat Cummins");
      existingMatch.innings2Details = null;
      existingMatch.target = null;
      existingMatch.result = null;
      await existingMatch.save();
    }
    return existingMatch;
  }

  const innings1Details = await createInningsDetails(
    "India",
    "Australia",
    "Pat Cummins",
  );

  return Match.create({
    _id: "demo",
    matchNumber: 1,

    teamA: "India",
    teamB: "Australia",

    tossWinner: null,
    tossDecision: null,
    battingFirst: "India",
    bowlingFirst: "Australia",

    format: "T20",
    oversPerInnings: 20,
    status: "live",

    innings: 1,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,

    innings1: { totalRuns: 0, wickets: 0, legalBalls: 0 },
    innings2: { totalRuns: 0, wickets: 0, legalBalls: 0 },

    innings1Details,
    innings2Details: null,

    isFreeHitPending: false,
    target: null,
    result: null,

    nextSeq: 0,
    lastSeq: 0,
  });
}

export async function getMatches() {
  const matches = await Match.find({}).lean();

  return matches.sort((a, b) => {
    const getMatchNumber = (match: (typeof matches)[number]) => {
      if (typeof match.matchNumber === "number") {
        return match.matchNumber;
      }

      if (match._id === "demo") {
        return 1;
      }

      const matchIdNumber = String(match._id).match(/^match-(\d+)$/);

      return matchIdNumber ? Number(matchIdNumber[1]) : 999999;
    };

    return getMatchNumber(a) - getMatchNumber(b);
  });
}

export async function getBallsSince(matchId: string, since: number) {
  return Ball.find({
    matchId,
    seq: { $gt: since },
  })
    .sort({ seq: 1 })
    .lean();
}

function emitMatchState(match: {
  _id: string;
  status: string;
  innings: number;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  result: string | null;
  innings1?: unknown;
  innings2?: unknown;
  innings1Details?: unknown;
  innings2Details?: unknown;
}) {
  matchEvents.emit("match_state", {
    type: "match_state",
    matchId: match._id,
    status: match.status,
    innings: match.innings,
    totalRuns: match.totalRuns,
    wickets: match.wickets,
    legalBalls: match.legalBalls,
    target: match.target,
    result: match.result,
    innings1: match.innings1,
    innings2: match.innings2,
    innings1Details: match.innings1Details,
    innings2Details: match.innings2Details,
  });
}

function generateCommentary(outcome: {
  batterRuns: number;
  totalRuns: number;
  extraType: string | null;
  noBallType: "front-foot" | "waist-high" | null;
  wicket: boolean;
  wicketType: string | null;
  isFreeHit: boolean;
}): string {
  if (outcome.extraType === "no-ball") {
    return outcome.noBallType === "front-foot"
      ? "No ball! Bowler oversteps the front crease. One extra run."
      : "No ball! Dangerous waist-high delivery. One extra run.";
  }

  if (outcome.extraType === "wide") {
    return "Wide ball! One extra run awarded.";
  }

  if (outcome.wicket) {
    return outcome.wicketType === "run-out"
      ? "Run out! The batter is dismissed while attempting a run."
      : "WICKET! The batter is bowled.";
  }

  if (outcome.isFreeHit) {
    if (outcome.totalRuns === 6) {
      return "Free hit! The batter launches it over the boundary for SIX!";
    }

    if (outcome.totalRuns === 4) {
      return "Free hit! The batter drives it to the boundary for FOUR!";
    }

    if (outcome.totalRuns === 0) {
      return "Free hit! The batter cannot score.";
    }

    return `Free hit! The batter takes ${outcome.totalRuns} run(s).`;
  }

  if (outcome.totalRuns === 6) {
    return "SIX! The batter sends it over the boundary.";
  }

  if (outcome.totalRuns === 4) {
    return "FOUR! The batter finds the boundary.";
  }

  if (outcome.totalRuns === 0) {
    return "Dot ball! No runs scored.";
  }

  return `The batter takes ${outcome.totalRuns} run(s).`;
}

export async function startSecondInnings(matchId: string) {
  const match = await Match.findById(matchId);

  if (!match || match.status !== "innings_break") return;

  if (!match.battingFirst || !match.bowlingFirst) {
    throw new Error("Match team configuration is incomplete.");
  }

  // The team that bowled first now bats.
  const secondInningsBattingTeam = match.bowlingFirst;

  // The team that batted first now bowls.
  const secondInningsBowlingTeam = match.battingFirst;

  const openingBowlerName = getOpeningBowlerName(
    secondInningsBowlingTeam,
  );

  const innings2Details = await createInningsDetails(
    secondInningsBattingTeam,
    secondInningsBowlingTeam,
    openingBowlerName,
  );

  match.innings = 2;
  match.totalRuns = 0;
  match.wickets = 0;
  match.legalBalls = 0;
  match.target = match.innings1.totalRuns + 1;
  match.status = "live";
  match.isFreeHitPending = false;
  match.innings2Details = innings2Details;

  await match.save();

  emitMatchState(match);
}

async function createNextBallUnlocked(matchId: string) {
  const currentMatch = await Match.findById(matchId);

  if (!currentMatch || currentMatch.status !== "live") {
    return null;
  }

  const inningsDetails =
    currentMatch.innings === 1
      ? currentMatch.innings1Details
      : currentMatch.innings2Details;

  if (!inningsDetails) {
    throw new Error("Current innings player information is missing.");
  }

  if (
    !inningsDetails.striker ||
    !inningsDetails.nonStriker ||
    !inningsDetails.currentBowler
  ) {
    throw new Error("Current batter or bowler information is missing.");
  }

  const strikerId = inningsDetails.striker.toString();
  const bowlerId = inningsDetails.currentBowler.toString();

  const striker = inningsDetails.batters.find(
    (player) => player.playerId.toString() === strikerId,
  );

  const bowler = inningsDetails.bowlers.find(
    (player) => player.playerId.toString() === bowlerId,
  );

  if (!striker) {
    throw new Error("Current striker was not found in the batting lineup.");
  }

  if (!bowler) {
    throw new Error("Current bowler was not found in the bowling lineup.");
  }

  const outcome = generateBall(currentMatch.isFreeHitPending);
  const scoreUpdate = calculateScoreUpdate(outcome);

  const nextRuns = currentMatch.totalRuns + scoreUpdate.totalRuns;
  const nextWickets = currentMatch.wickets + scoreUpdate.wickets;
  const nextLegalBalls = currentMatch.legalBalls + scoreUpdate.legalBalls;

  const inningsComplete = isInningsComplete(
    nextWickets,
    nextLegalBalls,
    currentMatch.oversPerInnings,
  );

  const targetReached =
    currentMatch.innings === 2 &&
    currentMatch.target !== null &&
    nextRuns >= currentMatch.target;

  // A wide does not count as a ball faced.
  // A no-ball does count as a ball faced.
  if (outcome.extraType !== "wide") {
    striker.ballsFaced += 1;
  }

  // Batter statistics only include runs scored by the batter.
  striker.runs += outcome.batterRuns;

  if (outcome.batterRuns === 4) {
    striker.fours += 1;
  }

  if (outcome.batterRuns === 6) {
    striker.sixes += 1;
  }

  // The bowler is charged with batter runs and generated extras.
  bowler.runsConceded += outcome.totalRuns;

  if (outcome.isLegal) {
    bowler.legalBalls += 1;
  }

  // Run-outs are not credited as wickets to the bowler.
  if (outcome.wicket && outcome.wicketType !== "run-out") {
    bowler.wickets += 1;
  }

  let dismissedBatsman: string | null = null;

  if (outcome.wicket) {
    striker.isOut = true;
    striker.dismissal = outcome.wicketType;

    dismissedBatsman = striker.name;

    // Bring in the next batter when one is available.
    const nextBatter = inningsDetails.batters[
      inningsDetails.nextBatterIndex
    ];

    if (nextBatter && nextWickets < 10) {
      inningsDetails.striker = nextBatter.playerId;
      inningsDetails.nextBatterIndex += 1;
    }
  }

  // Rotate strike when an odd number of runs is scored by the batter.
  if (outcome.batterRuns % 2 === 1) {
    swapStrike(inningsDetails);
  }

  // At the end of a completed over, swap ends and change the bowler.
  if (outcome.isLegal && nextLegalBalls % 6 === 0) {
    swapStrike(inningsDetails);

    const currentBowlerIndex = inningsDetails.bowlers.findIndex(
      (player) => player.playerId.toString() === bowlerId,
    );

    if (inningsDetails.bowlers.length > 1) {
      const nextBowlerIndex =
        (currentBowlerIndex + 1) % inningsDetails.bowlers.length;

      inningsDetails.currentBowler =
        inningsDetails.bowlers[nextBowlerIndex].playerId;
    }
  }

  // Allocate the sequence atomically in MongoDB. This prevents two
  // server processes from allocating the same sequence number.
  const sequenceOwner = await Match.findOneAndUpdate(
    { _id: matchId },
    { $inc: { nextSeq: 1 } },
    { new: true, projection: { nextSeq: 1 } },
  );
  if (!sequenceOwner) throw new Error("Match disappeared while allocating a ball sequence.");
  const allocatedSeq = sequenceOwner.nextSeq;
  currentMatch.nextSeq = allocatedSeq;
  currentMatch.lastSeq = allocatedSeq;

  const ball = await Ball.create({
    matchId,
    seq: allocatedSeq,
    innings: currentMatch.innings,

    over: Math.floor(currentMatch.legalBalls / 6),
    ballInOver: (currentMatch.legalBalls % 6) + 1,

    batsman: striker.name,
    bowler: bowler.name,

    batterRuns: outcome.batterRuns,
    extras: outcome.extras,
    totalRuns: outcome.totalRuns,

    extraType: outcome.extraType,
    noBallType: outcome.noBallType,

    isLegal: outcome.isLegal,
    wicket: outcome.wicket,
    wicketType: outcome.wicketType,
    dismissedBatsman,

    isFreeHit: outcome.isFreeHit,
    commentary: generateCommentary(outcome),
  });

  currentMatch.totalRuns = nextRuns;
  currentMatch.wickets = nextWickets;
  currentMatch.legalBalls = nextLegalBalls;

  // A no-ball creates a free hit.
  // An illegal delivery during a free hit carries the free hit forward.
  if (outcome.extraType === "no-ball") {
    currentMatch.isFreeHitPending = true;
  } else if (outcome.isLegal) {
    currentMatch.isFreeHitPending = false;
  }

  if (currentMatch.innings === 1) {
    currentMatch.innings1 = {
      totalRuns: nextRuns,
      wickets: nextWickets,
      legalBalls: nextLegalBalls,
    };
  } else {
    currentMatch.innings2 = {
      totalRuns: nextRuns,
      wickets: nextWickets,
      legalBalls: nextLegalBalls,
    };
  }

  if (targetReached) {
    const wicketsRemaining = 10 - nextWickets;
    const winningTeam = inningsDetails.battingTeam;

    currentMatch.status = "completed";
    currentMatch.result = `${winningTeam} won by ${wicketsRemaining} wickets`;
  } else if (inningsComplete) {
    if (currentMatch.innings === 1) {
      currentMatch.status = "innings_break";
    } else {
      currentMatch.status = "completed";

      if (nextRuns === (currentMatch.target ?? 0) - 1) {
        currentMatch.result = "Match tied";
      } else {
        const runsDifference =
          (currentMatch.target ?? 1) - 1 - nextRuns;

        const winningTeam =
          currentMatch.innings1Details?.battingTeam ?? "First innings team";

        currentMatch.result =
          `${winningTeam} won by ${runsDifference} runs`;
      }
    }
  }

  await currentMatch.save();

  const ballEvent = {
    ...ball.toObject(),
    type: "ball",
  };

  matchEvents.emit("ball", ballEvent);
  emitMatchState(currentMatch);

  // AI commentary is deliberately asynchronous: the live delivery event
  // is broadcast immediately and never waits for the LLM.
  void generateAiCommentary(String(ball._id), JSON.stringify({
    innings: ball.innings,
    over: ball.over + 1,
    ball: ball.ballInOver,
    batter: ball.batsman,
    bowler: ball.bowler,
    batterRuns: ball.batterRuns,
    extras: ball.extras,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    wicket: ball.wicket,
    wicketType: ball.wicketType,
    freeHit: ball.isFreeHit,
  }));

  if ((outcome.isLegal && nextLegalBalls % 6 === 0) || inningsComplete || targetReached) {
    const completedOver = Math.max(0, Math.floor(Math.max(1, nextLegalBalls) - 1) / 6);
    void scoreCompletedOver(matchId, currentMatch.innings, Math.floor(completedOver))
      .catch((error) => console.error("Prediction scoring failed:", error));
  }

  if (currentMatch.status === "innings_break") {
    setTimeout(() => {
      void startSecondInnings(matchId);
    }, INNINGS_BREAK_MS);
  }

  return ballEvent;
}


export async function createNextBall(matchId: string) {
  // A process-local guard prevents overlapping scoring mutations in one API
  // process. The MongoDB sequence increment above remains atomic across processes.
  if (processingMatches.has(matchId)) return null;
  processingMatches.add(matchId);
  try {
    return await createNextBallUnlocked(matchId);
  } finally {
    processingMatches.delete(matchId);
  }
}

export async function resetDemoMatch() {
  const match = await Match.findById("demo");
  if (!match || match.status !== "completed") return match;

  const innings1Details = await createInningsDetails("India", "Australia", "Pat Cummins");
  match.innings = 1;
  match.totalRuns = 0;
  match.wickets = 0;
  match.legalBalls = 0;
  match.status = "live";
  match.isFreeHitPending = false;
  match.innings1 = { totalRuns: 0, wickets: 0, legalBalls: 0 };
  match.innings2 = { totalRuns: 0, wickets: 0, legalBalls: 0 };
  match.innings1Details = innings1Details;
  match.innings2Details = null;
  match.target = null;
  match.result = null;
  // Keep nextSeq/lastSeq so the demo's sequence never moves backwards.
  await match.save();
  emitMatchState(match);
  return match;
}
