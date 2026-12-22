import { Router, Request, Response } from "express";

import {
  getMatches,
  getBallsSince,
  createNewMatch,
} from "../services/match.service";

import { authenticateToken, requireAdmin } from "../middleware/auth.middleware";

import { startMatch } from "../services/match.service";
import { startSimulator } from "../simulator/ballSimulator";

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

export default router;
