
import mongoose, { Schema } from "mongoose";

export interface IInningsScore {
  totalRuns: number;
  wickets: number;
  legalBalls: number;
}

export interface IBatterStats {
  playerId: mongoose.Types.ObjectId;
  name: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissal: string | null;
}

export interface IBowlerStats {
  playerId: mongoose.Types.ObjectId;
  name: string;
  legalBalls: number;
  runsConceded: number;
  wickets: number;
}

export interface IPlayingXIPlayer {
  playerId: mongoose.Types.ObjectId;
  name: string;
  role: string;
  battingPosition: string;
}

export interface IInningsDetails extends IInningsScore {
  battingTeam: string;
  bowlingTeam: string;

  // Complete playing XI of both teams.
  playingXI: IPlayingXIPlayer[];
  bowlingPlayingXI: IPlayingXIPlayer[];

  batters: IBatterStats[];
  bowlers: IBowlerStats[];

  striker: mongoose.Types.ObjectId | null;
  nonStriker: mongoose.Types.ObjectId | null;
  currentBowler: mongoose.Types.ObjectId | null;

  nextBatterIndex: number;
}

export interface IMatch {
  _id: string;

  teamA: string;
  teamB: string;

  format: "T20" | "ODI" | "TEST";
  oversPerInnings: number;

  status: "upcoming" | "live" | "innings_break" | "completed";

  innings: number;

  totalRuns: number;
  wickets: number;
  legalBalls: number;
  isFreeHitPending: boolean;

  innings1: IInningsScore;
  innings2: IInningsScore;

  innings1Details: IInningsDetails | null;
  innings2Details: IInningsDetails | null;

  matchNumber: number;

  tossWinner: string | null;
  tossDecision: "bat" | "bowl" | null;

  battingFirst: string | null;
  bowlingFirst: string | null;

  target: number | null;
  result: string | null;

  nextSeq: number;
  lastSeq: number;

  createdAt: Date;
  updatedAt: Date;
}

const inningsScoreSchema = new Schema<IInningsScore>(
  {
    totalRuns: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
  },
  { _id: false },
);

const batterStatsSchema = new Schema<IBatterStats>(
  {
    playerId: {
      type: Schema.Types.ObjectId,
      ref: "Player",
      required: true,
    },
    name: { type: String, required: true },
    runs: { type: Number, default: 0 },
    ballsFaced: { type: Number, default: 0 },
    fours: { type: Number, default: 0 },
    sixes: { type: Number, default: 0 },
    isOut: { type: Boolean, default: false },
    dismissal: { type: String, default: null },
  },
  { _id: false },
);

const bowlerStatsSchema = new Schema<IBowlerStats>(
  {
    playerId: {
      type: Schema.Types.ObjectId,
      ref: "Player",
      required: true,
    },
    name: { type: String, required: true },
    legalBalls: { type: Number, default: 0 },
    runsConceded: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
  },
  { _id: false },
);

const playingXIPlayerSchema = new Schema<IPlayingXIPlayer>(
  {
    playerId: {
      type: Schema.Types.ObjectId,
      ref: "Player",
      required: true,
    },
    name: { type: String, required: true },
    role: { type: String, required: true },
    battingPosition: { type: String, required: true },
  },
  { _id: false },
);

const inningsDetailsSchema = new Schema<IInningsDetails>(
  {
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },

    totalRuns: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },

    // All 11 players from the batting team.
    playingXI: {
      type: [playingXIPlayerSchema],
      default: [],
    },

    // All 11 players from the bowling team.
    bowlingPlayingXI: {
      type: [playingXIPlayerSchema],
      default: [],
    },

    batters: {
      type: [batterStatsSchema],
      default: [],
    },

    bowlers: {
      type: [bowlerStatsSchema],
      default: [],
    },

    striker: {
      type: Schema.Types.ObjectId,
      ref: "Player",
      default: null,
    },

    nonStriker: {
      type: Schema.Types.ObjectId,
      ref: "Player",
      default: null,
    },

    currentBowler: {
      type: Schema.Types.ObjectId,
      ref: "Player",
      default: null,
    },

    nextBatterIndex: {
      type: Number,
      default: 2,
    },
  },
  { _id: false },
);

const matchSchema = new Schema<IMatch>(
  {
    _id: {
      type: String,
      required: true,
    },

    teamA: {
      type: String,
      required: true,
    },

    teamB: {
      type: String,
      required: true,
    },

    format: {
      type: String,
      enum: ["T20", "ODI", "TEST"],
      default: "T20",
    },

    oversPerInnings: {
      type: Number,
      default: 20,
    },

    status: {
      type: String,
      enum: ["upcoming", "live", "innings_break", "completed"],
      default: "live",
    },

    innings: {
      type: Number,
      default: 1,
    },

    totalRuns: {
      type: Number,
      default: 0,
    },

    wickets: {
      type: Number,
      default: 0,
    },

    legalBalls: {
      type: Number,
      default: 0,
    },

    isFreeHitPending: {
      type: Boolean,
      default: false,
    },

    innings1: {
      type: inningsScoreSchema,
      default: () => ({}),
    },

    innings2: {
      type: inningsScoreSchema,
      default: () => ({}),
    },

    matchNumber: {
      type: Number,
      required: true,
    },

    tossWinner: {
      type: String,
      default: null,
    },

    tossDecision: {
      type: String,
      enum: ["bat", "bowl", null],
      default: null,
    },

    battingFirst: {
      type: String,
      default: null,
    },

    bowlingFirst: {
      type: String,
      default: null,
    },

    innings1Details: {
      type: inningsDetailsSchema,
      default: null,
    },

    innings2Details: {
      type: inningsDetailsSchema,
      default: null,
    },

    target: {
      type: Number,
      default: null,
    },

    result: {
      type: String,
      default: null,
    },

    nextSeq: {
      type: Number,
      default: 0,
    },

    lastSeq: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  },
);

export const Match = mongoose.model<IMatch>("Match", matchSchema);
