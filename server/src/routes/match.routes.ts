
import { Router, Request, Response } from "express";

import {
  getMatches,
  getBallsSince
} from "../services/match.service";

import { authenticateToken } from "../middleware/auth.middleware";

const router = Router();

// GET /api/matches
// Requires valid JWT token
router.get(
  "/",
  authenticateToken,
  async (_req: Request, res: Response) => {
    try {
      const matches = await getMatches();

      res.status(200).json({
        matches
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: "Unable to fetch matches"
      });
    }
  }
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
          message: "Invalid sequence number"
        });

        return;
      }

      const balls = await getBallsSince(matchId, since);

      res.status(200).json({
        balls
      });
    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: "Unable to fetch balls"
      });
    }
  }
);

export default router;
