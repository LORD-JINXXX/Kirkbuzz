import { Router, Request, Response } from "express";

import {
  getMatches,
  getBallsSince,
  createNewMatch,
} from "../services/match.service";

import { authenticateToken, requireAdmin } from "../middleware/auth.middleware";

import { startMatch } from "../services/match.service";
import { Match } from "../models/Match";
import { startSimulator } from "../simulator/ballSimulator";
import { AuthRequest } from "../middleware/auth.middleware";
import {
  submitPrediction,
  getUserPrediction,
  getLeaderboard,
  sendChatMessage,
  getChatMessages,
  askMatch,
} from "../services/fan.service";

const router = Router();

// GET /api/matches
// Requires valid JWT token
router.get("/", authenticateToken, async (_req: Request, res: Response) => {
  try {
    const matches = await getMatches();

    res.status(200).json({
      matches,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Unable to fetch matches",
    });
  }
});

// POST /api/matches
// Admin only: create the next match
router.post(
  "/",
  authenticateToken,
  requireAdmin,
  async (_req: Request, res: Response) => {
    try {
      const match = await createNewMatch();

      res.status(201).json({
        message: "New match created successfully",
        match,
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: "Unable to create new match",
      });
    }
  },
);

// POST /:id/start
// Admin only: start an upcoming match
router.post(
  "/:id/start",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const matchId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id;

      const match = await startMatch(matchId);

      startSimulator(matchId);

      res.status(200).json({
        message: "Match started successfully",
        match,
      });
    } catch (error) {
      console.error(error);

      res.status(400).json({
        message:
          error instanceof Error ? error.message : "Unable to start match",
      });
    }
  },
);

// GET /api/matches/:id/balls?since=0
// Requires valid JWT token
router.get(
  "/:id/balls",
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const matchId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id;

      const since = Number(req.query.since ?? 0);

      if (!Number.isSafeInteger(since) || since < 0) {
        res.status(400).json({
          message: "Invalid sequence number",
        });

        return;
      }

      const balls = await getBallsSince(matchId, since);

      res.status(200).json({
        balls,
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: "Unable to fetch balls",
      });
    }
  },
);


// Admin-only simulator trigger required by the public API contract.
router.post(
  "/:id/simulate",
  authenticateToken,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    try {
      const match = await Match.findById(matchId).select("status");
      if (!match) return res.status(404).json({ message: "Match not found" });
      if (match.status !== "live" && match.status !== "innings_break") {
        return res.status(409).json({ message: "Only live matches can be simulated" });
      }
      startSimulator(matchId);
      return res.status(202).json({ message: "Simulator started", matchId });
    } catch (error) {
      return res.status(400).json({ message: error instanceof Error ? error.message : "Unable to start simulator" });
    }
  },
);

// Submit one prediction for the next over. A unique database index enforces
// one prediction per user/innings/over even across concurrent requests.
router.get(
  "/:id/predictions",
  authenticateToken,
  async (req: AuthRequest, res: Response) => {
    try {
      const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const innings = Number(req.query.innings);
      const over = Number(req.query.over);
      const prediction = await getUserPrediction(matchId, req.user!.id, innings, over);
      return res.status(200).json({ prediction });
    } catch (error) {
      return res.status(400).json({ message: error instanceof Error ? error.message : "Unable to load prediction" });
    }
  },
);

router.post(
  "/:id/predictions",
  authenticateToken,
  async (req: AuthRequest, res: Response) => {
    try {
      const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const { innings, over, bucket } = req.body ?? {};
      const prediction = await submitPrediction(matchId, req.user!.id, Number(innings), Number(over), bucket);
      return res.status(201).json({ prediction });
    } catch (error) {
      return res.status(400).json({ message: error instanceof Error ? error.message : "Unable to submit prediction" });
    }
  },
);

router.get(
  "/:id/leaderboard",
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const leaderboard = await getLeaderboard(matchId);
      return res.status(200).json({ leaderboard });
    } catch {
      return res.status(500).json({ message: "Unable to load leaderboard" });
    }
  },
);

router.get(
  "/:id/chat",
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const messages = await getChatMessages(matchId);
      return res.status(200).json({ messages: messages.reverse() });
    } catch {
      return res.status(500).json({ message: "Unable to load chat messages" });
    }
  },
);

router.post(
  "/:id/chat",
  authenticateToken,
  async (req: AuthRequest, res: Response) => {
    try {
      const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const message = await sendChatMessage(matchId, req.user!.id, String(req.body?.text ?? ""));
      return res.status(201).json({ message });
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode ?? 400;
      return res.status(status).json({ message: error instanceof Error ? error.message : "Unable to send message" });
    }
  },
);

router.post(
  "/:id/ask",
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const matchId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const answer = await askMatch(matchId, String(req.body?.question ?? ""));
      return res.status(200).json({ answer });
    } catch (error) {
      return res.status(400).json({ message: error instanceof Error ? error.message : "Unable to answer question" });
    }
  },
);

export default router;
