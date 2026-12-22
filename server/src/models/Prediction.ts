import mongoose, { Schema } from "mongoose";

export type PredictionBucket = "0-5" | "6-10" | "11+";

export interface IPrediction {
  matchId: string;
  userId: mongoose.Types.ObjectId;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number;
  actualBucket: PredictionBucket | null;
  scoredAt: Date | null;
  createdAt: Date;
}

const predictionSchema = new Schema<IPrediction>({
  matchId: { type: String, required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  innings: { type: Number, required: true },
  over: { type: Number, required: true },
  bucket: { type: String, enum: ["0-5", "6-10", "11+"], required: true },
  points: { type: Number, default: 0 },
  actualBucket: { type: String, enum: ["0-5", "6-10", "11+", null], default: null },
  scoredAt: { type: Date, default: null },
}, { timestamps: true });

predictionSchema.index({ matchId: 1, userId: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, points: -1 });

export const Prediction = mongoose.model<IPrediction>("Prediction", predictionSchema);
