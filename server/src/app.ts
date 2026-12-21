
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

import healthRoutes from "./routes/health.routes";
import matchRoutes from "./routes/match.routes";
import authRoutes from "./routes/auth.routes";

const app = express();

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:3000",
  credentials: true
}));

app.use(express.json());
app.use(cookieParser());

app.use("/api/health", healthRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/auth", authRoutes);

app.get("/", (_req, res) => {
  res.json({ message: "Welcome to Krikbuzz Live API" });
});

export default app;
