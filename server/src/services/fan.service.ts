
import { Types } from "mongoose";
import { Match } from "../models/Match";
import { Prediction, PredictionBucket } from "../models/Prediction";
import { ChatMessage } from "../models/ChatMessage";
import { User } from "../models/User";
import { Ball } from "../models/Ball";
import { matchEvents } from "../events/matchEvents";

const BUCKETS: PredictionBucket[] = ["0-5", "6-10", "11+"];

// Groq free-tier protection.
const COMMENTARY_INTERVAL_MS = 12_000;
const GROQ_COOLDOWN_MS = 60_000;

let nextCommentaryRequestAt = 0;
let groqCooldownUntil = 0;

function bucketFor(runs: number): PredictionBucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

function bucketDistance(a: PredictionBucket, b: PredictionBucket): number {
  return Math.abs(BUCKETS.indexOf(a) - BUCKETS.indexOf(b));
}

export async function submitPrediction(
  matchId: string,
  userId: string,
  innings: number,
  over: number,
  bucket: PredictionBucket,
) {
  if (!BUCKETS.includes(bucket)) {
    throw new Error("Invalid prediction bucket.");
  }

  if (
    !Number.isInteger(innings) ||
    innings < 1 ||
    innings > 2 ||
    !Number.isInteger(over) ||
    over < 0
  ) {
    throw new Error("Invalid innings or over.");
  }

  const match = await Match.findById(matchId);

  if (!match) {
    throw new Error("Match not found.");
  }

  if (match.status !== "live" || innings !== match.innings) {
    throw new Error(
      "Predictions are only available for the current live innings."
    );
  }

  const currentOver = Math.floor(match.legalBalls / 6);

  const currentOverHasStarted = await Ball.exists({
    matchId,
    innings,
    over: currentOver,
  });

  const targetOver = currentOverHasStarted
    ? currentOver + 1
    : currentOver;

  if (over !== targetOver) {
    throw new Error(
      `Predictions are currently open for over ${targetOver + 1}.`
    );
  }

  try {
    return await Prediction.create({
      matchId,
      userId,
      innings,
      over: targetOver,
      bucket,
      points: 0,
      actualBucket: null,
      scoredAt: null,
    });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new Error("You have already predicted this over.");
    }

    throw error;
  }
}

export async function getUserPrediction(
  matchId: string,
  userId: string,
  innings: number,
  over: number,
) {
  return Prediction.findOne({ matchId, userId, innings, over }).lean();
}

export async function scoreCompletedOver(
  matchId: string,
  innings: number,
  over: number
) {
  const balls = await Ball.find({ matchId, innings, over }).lean();
  const actual = bucketFor(
    balls.reduce((sum, ball) => sum + ball.totalRuns, 0)
  );

  const predictions = await Prediction.find({
    matchId,
    innings,
    over,
    scoredAt: null,
  });

  for (const prediction of predictions) {
    const distance = bucketDistance(prediction.bucket, actual);
    prediction.points = distance === 0 ? 10 : distance === 1 ? 3 : 0;
    prediction.actualBucket = actual;
    prediction.scoredAt = new Date();
    await prediction.save();
  }

  if (predictions.length) {
    matchEvents.emit("prediction_scored", {
      type: "prediction_scored",
      matchId,
      innings,
      over,
      actualBucket: actual,
    });
  }
}

export async function getLeaderboard(matchId: string) {
  const rows = await Prediction.aggregate([
    { $match: { matchId } },
    {
      $group: {
        _id: "$userId",
        points: { $sum: "$points" },
        predictions: { $sum: 1 },
      },
    },
    { $sort: { points: -1, predictions: -1 } },
    { $limit: 100 },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        as: "user",
      },
    },
    { $unwind: "$user" },
    {
      $project: {
        _id: 0,
        userId: "$_id",
        name: "$user.name",
        points: 1,
        predictions: 1,
      },
    },
  ]);

  return rows;
}

const messageWindows = new Map<string, number[]>();

export async function sendChatMessage(
  matchId: string,
  userId: string,
  text: string
) {
  const clean = text.trim();

  if (!clean || clean.length > 500) {
    throw new Error("Message must contain 1–500 characters.");
  }

  const match = await Match.findById(matchId).select("_id");

  if (!match) {
    throw new Error("Match not found.");
  }

  const now = Date.now();
  const timestamps = (messageWindows.get(userId) ?? []).filter(
    (time) => now - time < 10_000
  );

  if (timestamps.length >= 5) {
    throw new Error(
      "Rate limit exceeded. Maximum 5 messages every 10 seconds."
    );
  }

  timestamps.push(now);
  messageWindows.set(userId, timestamps);

  const moderated = await moderateText(clean);

  if (!moderated) {
    throw Object.assign(
      new Error("Message blocked by moderation."),
      { statusCode: 422 }
    );
  }

  const user = await User.findById(userId).select("name");

  if (!user) {
    throw new Error("User not found.");
  }

  const message = await ChatMessage.create({
    matchId,
    userId,
    userName: user.name,
    text: clean,
  });

  const payload = {
    type: "chat_message",
    matchId,
    message: {
      id: message.id,
      matchId,
      userId,
      userName: user.name,
      text: clean,
      createdAt: message.createdAt,
    },
  };

  matchEvents.emit("chat_message", payload);

  return payload.message;
}

export async function getChatMessages(matchId: string, limit = 50) {
  return ChatMessage.find({ matchId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
}

async function groqChat(
  system: string,
  user: string,
  temperature = 0.2
): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) return null;

  // Avoid requests during the shared provider cooldown.
  if (Date.now() < groqCooldownUntil) {
    return null;
  }

  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature,
        max_tokens: 180,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(5000),
    }
  );

  if (response.status === 429) {
    groqCooldownUntil = Date.now() + GROQ_COOLDOWN_MS;
    console.warn(
      "Groq rate limit reached. Pausing Groq requests for 60 seconds."
    );
    return null;
  }

  if (!response.ok) {
    throw new Error(`Groq request failed (${response.status}).`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  return data.choices?.[0]?.message?.content?.trim() || null;
}

async function moderateText(text: string): Promise<boolean> {
  const abusive =
    /\b(kill yourself|go die|racial slur|rape you|f\*\*k you|n[i1]gg?er)\b/i.test(
      text
    );

  if (abusive) return false;

  if (!process.env.GROQ_API_KEY) return true;

  try {
    const result = await groqChat(
      "You are a strict sports fan chat safety moderator. Return only ALLOW or BLOCK. Block threats, targeted harassment, hate, sexual harassment, and severe profanity. Allow ordinary cricket banter.",
      text,
      0
    );

    return (result ?? "BLOCK").toUpperCase().startsWith("ALLOW");
  } catch (error) {
    console.error("Chat moderation request failed:", error);
    return false;
  }
}

export async function generateAiCommentary(
  ballId: string,
  facts: string
) {
  if (!process.env.GROQ_API_KEY) return;

  const now = Date.now();

  if (now < groqCooldownUntil) return;

  // Only one AI commentary request every 12 seconds.
  // The deterministic commentary already stored for other balls stays intact.
  if (now < nextCommentaryRequestAt) return;

  nextCommentaryRequestAt = now + COMMENTARY_INTERVAL_MS;

  try {
    const commentary = await groqChat(
      "Write one concise cricket commentary sentence using only the supplied delivery facts. Do not invent player actions, venue, context, or statistics.",
      facts,
      0.35
    );

    if (!commentary) return;

    const updated = await Ball.findByIdAndUpdate(
      ballId,
      { commentary },
      { new: true }
    ).lean();

    if (updated) {
      matchEvents.emit("ball_commentary", {
        type: "ball_commentary",
        matchId: updated.matchId,
        seq: updated.seq,
        innings: updated.innings,
        commentary,
      });
    }
  } catch (error) {
    console.error(
      "AI commentary failed; deterministic commentary retained:",
      error
    );
  }
}

export async function askMatch(matchId: string, question: string) {
  const clean = question.trim();

  if (!clean || clean.length > 300) {
    throw new Error("Question must contain 1–300 characters.");
  }

  const match = await Match.findById(matchId).lean();

  if (!match) {
    throw new Error("Match not found.");
  }

  const details =
    match.innings === 1
      ? match.innings1Details
      : match.innings2Details;

  const batters = [...(details?.batters ?? [])].sort(
    (a, b) => b.runs - a.runs
  );

  const bowlers = [...(details?.bowlers ?? [])].sort(
    (a, b) =>
      b.wickets - a.wickets || a.runsConceded - b.runsConceded
  );

  const facts = {
    teams: [match.teamA, match.teamB],
    status: match.status,
    innings: match.innings,
    battingTeam: details?.battingTeam ?? null,
    score: `${match.totalRuns}/${match.wickets}`,
    overs: `${Math.floor(match.legalBalls / 6)}.${match.legalBalls % 6}`,
    runRate: match.legalBalls
      ? Number(
          (match.totalRuns / (match.legalBalls / 6)).toFixed(2)
        )
      : 0,
    target: match.target,
    topScorer: batters[0]
      ? {
          name: batters[0].name,
          runs: batters[0].runs,
          balls: batters[0].ballsFaced,
        }
      : null,
    leadingBowler: bowlers[0]
      ? {
          name: bowlers[0].name,
          wickets: bowlers[0].wickets,
          runsConceded: bowlers[0].runsConceded,
        }
      : null,
    batters,
    bowlers,
    result: match.result,
  };

  if (!process.env.GROQ_API_KEY) {
    const q = clean.toLowerCase();

    if (q.includes("top scorer") && facts.topScorer) {
      return `Top scorer: ${facts.topScorer.name} with ${facts.topScorer.runs} runs from ${facts.topScorer.balls} balls.`;
    }

    if (q.includes("run rate")) {
      return `The current run rate is ${facts.runRate}.`;
    }

    if (
      q.includes("score") ||
      q.includes("runs") ||
      q.includes("wicket")
    ) {
      return `The current score is ${facts.score} after ${facts.overs} overs.`;
    }

    if (q.includes("bowler") && facts.leadingBowler) {
      return `Leading bowler: ${facts.leadingBowler.name} with ${facts.leadingBowler.wickets} wickets for ${facts.leadingBowler.runsConceded} runs.`;
    }

    return "I can only answer questions supported by the currently stored scorecard. Try asking about the current score, run rate, top scorer or leading bowler.";
  }

  try {
    const answer = await groqChat(
      "You are Ask the Match. Answer only from the supplied JSON match data. Never infer missing values or invent statistics. If the data does not answer the question, say so clearly. Keep the answer concise.",
      `MATCH DATA:\n${JSON.stringify(facts)}\n\nQUESTION: ${clean}`,
      0.1
    );

    return (
      answer ??
      "The AI service is temporarily busy. Please try again shortly."
    );
  } catch (error) {
    console.error("Ask the Match request failed:", error);
    return "The AI service is temporarily unavailable. Please try again shortly.";
  }
}

export function isValidObjectId(value: string) {
  return Types.ObjectId.isValid(value);
}
