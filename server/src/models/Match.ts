
import mongoose, { Schema } from "mongoose";

// Match document interface
// Do not extend Mongoose Document here.
export interface IMatch {
  _id: string;

  teamA: string;
  teamB: string;

  status: "live" | "completed";

  innings: number;

  totalRuns: number;
  wickets: number;
  legalBalls: number;

  nextSeq: number;
  lastSeq: number;

  createdAt: Date;
  updatedAt: Date;
}

const matchSchema = new Schema<IMatch>(
  {
    _id: {
      type: String,
      required: true
    },

    teamA: {
      type: String,
      required: true
    },

    teamB: {
      type: String,
      required: true
    },

    status: {
      type: String,
      enum: ["live", "completed"],
      default: "live"
    },

    innings: {
      type: Number,
      default: 1
    },

    totalRuns: {
      type: Number,
      default: 0
    },

    wickets: {
      type: Number,
      default: 0
    },

    legalBalls: {
      type: Number,
      default: 0
    },

    nextSeq: {
      type: Number,
      default: 0
    },

    lastSeq: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

export const Match = mongoose.model<IMatch>(
  "Match",
  matchSchema
);
