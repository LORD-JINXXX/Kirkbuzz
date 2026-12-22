import mongoose, { Schema, Document } from "mongoose";

export type PlayerRole = "batter" | "bowler" | "all-rounder" | "wicket-keeper";

export type BattingPosition =
  | "opener"
  | "top-order"
  | "middle-order"
  | "lower-order"
  | "tailender";

export interface IPlayer extends Document {
  name: string;
  team: string;
  role: PlayerRole;
  battingStyle: "right-hand" | "left-hand";
  battingPosition: BattingPosition;
  bowlingStyle: string | null;
}

const playerSchema = new Schema<IPlayer>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    team: {
      type: String,
      required: true,
      enum: ["India", "Australia"],
    },

    role: {
      type: String,
      required: true,
      enum: ["batter", "bowler", "all-rounder", "wicket-keeper"],
    },

    battingStyle: {
      type: String,
      enum: ["right-hand", "left-hand"],
      default: "right-hand",
    },

    battingPosition: {
      type: String,
      required: true,
      enum: ["opener", "top-order", "middle-order", "lower-order", "tailender"],
    },

    bowlingStyle: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

playerSchema.index({ name: 1, team: 1 }, { unique: true });

export const Player = mongoose.model<IPlayer>("Player", playerSchema);
