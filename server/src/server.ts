import "dotenv/config";

import { createServer } from "http";

import app from "./app";
import { connectDatabase } from "./config/database";

import { ensureDemoMatch } from "./services/match.service";
import { startSimulator } from "./simulator/ballSimulator";

import { initializeWebSocket } from "./websocket/websocket";

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  try {
    // 1. Connect MongoDB.
    await connectDatabase();

    // 2. Create the demo match if it doesn't exist.
    await ensureDemoMatch();

    // 3. Create HTTP server.
    const server = createServer(app);

    // 4. Attach WebSocket hub.
    initializeWebSocket(server);

    // 5. Start listening.
    server.listen(PORT, () => {
      console.log(
        `Krikbuzz API running at http://localhost:${PORT}`
      );

      console.log(
        `WebSocket running at ws://localhost:${PORT}/ws`
      );

      // 6. Start the simulator.
      startSimulator("demo");
    });

  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
}

void startServer();