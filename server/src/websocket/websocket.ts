
import { Server as HTTPServer } from "http";
import { WebSocket, WebSocketServer } from "ws";
import { matchEvents } from "../events/matchEvents";
import { getBallsSince } from "../services/match.service";
import { Match } from "../models/Match";

interface BallEvent {
  type: "ball";
  matchId: string;
  seq: number;
  [key: string]: unknown;
}

function sendMessage(
  socket: WebSocket,
  message: unknown
) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

export function initializeWebSocket(
  server: HTTPServer
) {
  const wss = new WebSocketServer({
    noServer: true
  });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(
      request.url || "/",
      "http://localhost"
    );

    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  });

  wss.on("connection", async (socket, request) => {
    const url = new URL(
      request.url || "/",
      "http://localhost"
    );

    const matchId = url.searchParams.get("matchId");
    const rawSince = url.searchParams.get("since") ?? "0";
    const since = Number(rawSince);

    if (
      !matchId ||
      !Number.isSafeInteger(since) ||
      since < 0
    ) {
      sendMessage(socket, {
        type: "error",
        message: "Invalid matchId or since"
      });

      socket.close(1008, "Invalid parameters");
      return;
    }

    const match = await Match.findById(matchId);

    if (!match) {
      socket.close(1008, "Match not found");
      return;
    }

    let buffering = true;
    let lastSeq = since;

    const pending: BallEvent[] = [];

    const sendBall = (ball: BallEvent) => {
      if (ball.seq <= lastSeq) return;

      sendMessage(socket, ball);
      lastSeq = ball.seq;
    };

    // Subscribe BEFORE reading history.
    const listener = (ball: BallEvent) => {
      if (ball.matchId !== matchId) return;

      if (buffering) {
        pending.push(ball);
        return;
      }

      sendBall(ball);
    };

    matchEvents.on("ball", listener);

    socket.on("close", () => {
      matchEvents.off("ball", listener);
    });

    try {
      // Retrieve all previously missed balls.
      const historicalBalls = await getBallsSince(
        matchId,
        since
      );

      for (const ball of historicalBalls) {
        sendBall({
          ...ball,
          type: "ball"
        } as unknown as BallEvent);
      }

      // Flush live events captured during replay.
      buffering = false;

      pending.sort((a, b) => a.seq - b.seq);

      for (const ball of pending) {
        sendBall(ball);
      }

      pending.length = 0;

      sendMessage(socket, {
        type: "connected",
        matchId,
        lastSeq
      });

    } catch (error) {
      console.error("WebSocket replay error:", error);

      sendMessage(socket, {
        type: "error",
        message: "Unable to recover match history"
      });

      socket.close(1011, "Replay failed");
    }
  });

  return wss;
}
