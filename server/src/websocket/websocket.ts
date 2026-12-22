import { Server as HTTPServer } from "http";
import { WebSocket, WebSocketServer } from "ws";
import jwt from "jsonwebtoken";

import { matchEvents } from "../events/matchEvents";
import { getBallsSince } from "../services/match.service";
import { Match } from "../models/Match";

interface BallEvent {
  type: "ball";
  matchId: string;
  seq: number;
  [key: string]: unknown;
}

interface JwtPayload {
  sub: string;
  role: "fan" | "admin";
}

function sendMessage(socket: WebSocket, message: unknown) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

// Extract the krikbuzz_token cookie from the request.
function getAuthToken(cookieHeader?: string): string | null {
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";");

  for (const cookie of cookies) {
    const separatorIndex = cookie.indexOf("=");

    if (separatorIndex === -1) continue;

    const name = cookie.slice(0, separatorIndex).trim();
    const value = cookie.slice(separatorIndex + 1).trim();

    if (name === "krikbuzz_token") {
      try {
        return decodeURIComponent(value);
      } catch {
        return null;
      }
    }
  }

  return null;
}

function isValidToken(token: string): boolean {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    console.error("JWT_SECRET is missing");
    return false;
  }

  try {
    const decoded = jwt.verify(token, secret);

    if (typeof decoded === "string") {
      return false;
    }

    const payload = decoded as JwtPayload;

    return (
      typeof payload.sub === "string" &&
      payload.sub.length > 0 &&
      (payload.role === "fan" || payload.role === "admin")
    );
  } catch {
    return false;
  }
}

export function initializeWebSocket(server: HTTPServer) {
  const wss = new WebSocketServer({
    noServer: true,
  });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url || "/", "http://localhost");

    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }

    // Authenticate before accepting the WebSocket connection.
    const token = getAuthToken(request.headers.cookie);

    if (!token || !isValidToken(token)) {
      socket.write(
        "HTTP/1.1 401 Unauthorized\r\n" +
          "Connection: close\r\n" +
          "Content-Length: 0\r\n\r\n",
      );

      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  });

  wss.on("connection", async (socket, request) => {
    const url = new URL(request.url || "/", "http://localhost");

    const matchId = url.searchParams.get("matchId");
    const rawSince = url.searchParams.get("since") ?? "0";
    const since = Number(rawSince);
    const fanOnly = url.searchParams.get("fanOnly") === "1";

    if (!matchId || !Number.isSafeInteger(since) || since < 0) {
      sendMessage(socket, {
        type: "error",
        message: "Invalid matchId or since",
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

    if (!fanOnly) matchEvents.on("ball", listener);

    const stateListener = (state: {
      matchId: string;
      [key: string]: unknown;
    }) => {
      if (state.matchId !== matchId) return;

      sendMessage(socket, state);
    };

    if (!fanOnly) matchEvents.on("match_state", stateListener);

    const fanEventNames = ["chat_message", "ball_commentary", "prediction_scored"] as const;
    const fanListeners = fanEventNames.map((eventName) => {
      const listener = (event: { matchId?: string; [key: string]: unknown }) => {
        if (event.matchId === matchId) sendMessage(socket, event);
      };
      matchEvents.on(eventName, listener);
      return { eventName, listener };
    });

    socket.on("close", () => {
      for (const item of fanListeners) matchEvents.off(item.eventName, item.listener);
      matchEvents.off("ball", listener);
      matchEvents.off("match_state", stateListener);
    });

    try {
      // Retrieve all previously missed balls.
      const historicalBalls = fanOnly ? [] : await getBallsSince(matchId, since);

      for (const ball of historicalBalls) {
        sendBall({
          ...ball,
          type: "ball",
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
        lastSeq,
      });
    } catch (error) {
      console.error("WebSocket replay error:", error);

      sendMessage(socket, {
        type: "error",
        message: "Unable to recover match history",
      });

      socket.close(1011, "Replay failed");
    }
  });

  return wss;
}
