import mongoose, { Schema, Document } from "mongoose";

export interface IBall extends Document {
  matchId: string;
  seq: number;
  innings: number;

  over: number;
  ballInOver: number;

  batsman: string;
  bowler: string;

  batterRuns: number;
  extras: number;
  totalRuns: number;

  extraType: string | null;
  isLegal: boolean;
  wicket: boolean;

  noBallType: "front-foot" | "waist-high" | null;
  wicketType: string | null;
  dismissedBatsman: string | null;
  isFreeHit: boolean;

  commentary: string;

  createdAt: Date;
}

const ballSchema = new Schema<IBall>(
  {
    matchId: {
      type: String,
      required: true,
    },

    seq: {
      type: Number,
      required: true,
    },

    innings: {
      type: Number,
      required: true,
    },

    over: {
      type: Number,
      required: true,
    },

    ballInOver: {
      type: Number,
      required: true,
    },

    batsman: {
      type: String,
      required: true,
    },

    bowler: {
      type: String,
      required: true,
    },

    batterRuns: {
      type: Number,
      default: 0,
    },

    extras: {
      type: Number,
      default: 0,
    },

    totalRuns: {
      type: Number,
      default: 0,
    },

    extraType: {
      type: String,
      default: null,
    },

    isLegal: {
      type: Boolean,
      default: true,
    },

    noBallType: {
      type: String,
      enum: ["front-foot", "waist-high", null],
      default: null,
    },

    wicketType: {
      type: String,
      default: null,
    },

    dismissedBatsman: {
      type: String,
      default: null,
    },

    isFreeHit: {
      type: Boolean,
      default: false,
    },

    wicket: {
      type: Boolean,
      default: false,
    },

    commentary: { type: String, required: true },
  },
  {
    timestamps: true,
  },
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

ballSchema.index({ matchId: 1, innings: 1, over: 1, seq: 1 });

export const Ball = mongoose.model<IBall>("Ball", ballSchema);
