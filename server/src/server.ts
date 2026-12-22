
import "dotenv/config";

import { createServer } from "http";

import app from "./app";
import { connectDatabase } from "./config/database";

import { ensureDemoMatch, getMatches } from "./services/match.service";
import { startSimulator } from "./simulator/ballSimulator";

import { initializeWebSocket } from "./websocket/websocket";

import { seedDemoPlayers } from "./services/player.service";

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  try {
    // 1. Connect MongoDB.
    await connectDatabase();

    // 2. Seed demo players.
    await seedDemoPlayers();

    // 3. Create the demo match if it doesn't exist.
    await ensureDemoMatch();

    // 4. Create HTTP server.
    const server = createServer(app);

    // 5. Attach WebSocket hub.
    initializeWebSocket(server);

    // 6. Start listening.
    server.listen(PORT, async () => {
      console.log(`Krikbuzz API running at http://localhost:${PORT}`);
      console.log(`WebSocket running at ws://localhost:${PORT}/ws`);

      // 7. Start simulators for all live matches.
      const matches = await getMatches();

      for (const match of matches) {
        if (match._id === "demo" || match.status === "live" || match.status === "innings_break") {
          startSimulator(match._id);
        }
      }
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
}

void startServer();
