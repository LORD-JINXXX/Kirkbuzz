# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live is a real-time cricket match-centre application.

The system consists of:

- A Next.js frontend.
- A Node.js and Express backend written in TypeScript.
- MongoDB for persistent storage.
- WebSockets for real-time match and fan-feature updates.
- A ball simulator for the continuously running demo match.
- Optional Groq integration for AI commentary, moderation and match questions.

The frontend communicates with the backend through HTTP APIs and authenticated WebSocket connections.

## 2. High-level architecture

```mermaid
flowchart TB
    U[Fan / Admin Browser]
    F[Next.js Frontend]
    API[Express REST API]
    WS[WebSocket Service]
    SIM[Ball Simulator]
    MS[Match Service]
    FS[Fan Service]
    DB[(MongoDB)]
    AI[Groq API]

    U --> F
    F -->|HTTP requests| API
    F <-->|Authenticated WebSocket| WS

    API --> MS
    API --> FS

    SIM --> MS
    MS --> DB
    FS --> DB

    MS -->|Ball and match events| WS
    FS -->|Chat and prediction events| WS

    FS -.->|Optional AI requests| AI
    MS -.->|Async commentary request| FS
```

## 3. Frontend architecture

The frontend is implemented using Next.js, React and TypeScript.

### Main responsibilities

- Display the match centre and live scoreboard.
- Retrieve match and ball data through the API.
- Maintain real-time updates through WebSockets.
- Display innings information and match results.
- Display individual batting and bowling scorecards.
- Provide authentication-related UI.
- Provide fan prediction controls and leaderboard.
- Provide match chat.
- Provide the Ask the Match interface.
- Display loading, empty and error states.

### Main frontend areas

| Area | Responsibility |
|---|---|
| `client/app/` | Application pages and main match-centre UI |
| `client/components/` | Reusable UI components and fan features |

The match page presents the live match information, while the fan features component handles prediction, leaderboard, chat and Ask the Match interactions.

## 4. Backend architecture

The backend uses Node.js, Express and TypeScript.

The main backend responsibilities are separated into routes, services and data models.

### Routes

Routes receive HTTP requests, validate request information, apply authentication and role checks, and call the appropriate services.

Main API areas include:

- Authentication.
- Match retrieval and simulation.
- Ball history.
- Predictions.
- Leaderboard.
- Chat.
- Ask the Match.

### Services

Services contain the application's business logic.

**Match service**
- Creates and starts matches.
- Ensures the demo match exists.
- Generates the next simulated delivery.
- Updates innings and player statistics.
- Handles innings transitions and match completion.
- Persists ball records.
- Emits real-time match events.

**Fan service**
- Creates and retrieves predictions.
- Scores predictions after an over is completed.
- Calculates leaderboard information.
- Creates and retrieves chat messages.
- Applies chat rate limiting and moderation.
- Handles Ask the Match requests.
- Integrates with Groq when configured.

**WebSocket service**
- Authenticates WebSocket connections.
- Associates connections with a match.
- Replays missed balls using sequence numbers.
- Sends live ball, match and fan-feature events to subscribed clients.

## 5. Data model

MongoDB is used as the persistent database.

The main application entities are described below.

### User

Stores account and authentication information.

Important fields include:
- Name.
- Email.
- Password hash.
- Role (`fan` or `admin`).

Passwords are stored as hashes rather than plain text.

### Match

Stores match-level information.

Important information includes:
- Match identifier.
- Teams.
- Match format and overs.
- Match status.
- Current innings.
- Innings scores and details.
- Toss information.
- Target and result.
- Sequence tracking information.

The demo match uses the ID `demo`.

### Player

Stores the player roster and player information.

Important information includes:
- Player name.
- Team.
- Player role.
- Batting position.

Player records are used to populate the playing XI and individual scorecards.

### Ball

Stores every generated delivery.

Important fields include:
- Match ID.
- Sequence number.
- Innings.
- Over and ball number.
- Batsman and bowler.
- Batter runs.
- Extras and total runs.
- Extra type.
- Legal-delivery status.
- Wicket information.
- Free-hit information.
- Commentary.
- Creation timestamp.

The ball sequence is unique within a match using the match ID and sequence number.

### Prediction

Stores fan predictions for an over.

Important information includes:
- User.
- Match.
- Innings.
- Over.
- Predicted bucket.
- Scoring information.

The prediction system allows one prediction per fan per over.

### Chat message

Stores match-specific fan messages.

Important information includes:
- Match.
- User.
- Message text.
- Creation timestamp.

Chat messages are persisted so they can be retrieved after a page reload.

## 6. Live match data flow

The demo match is driven by a server-side simulator.

The simulator generates deliveries continuously, with a configured interval of approximately two seconds.

The main flow is:

```mermaid
sequenceDiagram
    participant S as Simulator
    participant M as Match Service
    participant D as MongoDB
    participant W as WebSocket Service
    participant C as Connected Clients

    S->>M: Generate next delivery
    M->>M: Calculate delivery outcome
    M->>M: Update innings and player statistics
    M->>D: Persist ball and match state
    M->>W: Emit live ball event
    W->>C: Broadcast ball update
    M-->>S: Continue simulation
```

Each delivery is assigned an increasing sequence number.

The frontend uses the received ball information to update its live match view.

AI commentary is requested asynchronously and does not need to block the delivery broadcast.

## 7. WebSocket recovery and ordering

A sequence number is assigned to each ball in a match.

The client tracks the most recently received sequence number and provides it when connecting or reconnecting:

```text
/ws?matchId=demo&since=LAST_RECEIVED_SEQUENCE
```

The server uses this value to retrieve historical balls after that sequence number and replay them before continuing with live updates.

This approach helps clients recover deliveries missed during temporary network interruptions.

### Design considerations

- Ball sequence numbers are persisted.
- Ball records are retrieved in sequence order.
- The database uses a unique match-and-sequence index.
- WebSocket subscriptions are match-specific.
- A fan-only subscription mode is used for fan features that do not need the full ball stream.

The current implementation has been manually tested in a local browser by temporarily disconnecting and reconnecting the network.

## 8. Cricket scoring and innings logic

The current simulator focuses on T20 cricket.

The scoring service accounts for:
- Batter runs.
- Extras.
- Total runs.
- Wickets.
- Legal deliveries.
- Overs and run rate.
- Innings completion.
- Chase target and match result.

### Legal deliveries

Legal deliveries contribute to the over's ball count.

Wides and no-balls do not count as legal deliveries.

### Free hits

The simulator supports no-ball handling and free-hit state.

A free hit is carried forward when the next delivery is another wide or no-ball. The simplified simulator restricts dismissals on a free hit to run-out dismissals.

### Innings transitions

The match service handles:
- Completion of an innings.
- Transition to an innings break.
- Starting the second innings.
- Target and chase calculations.
- Match completion.
- Restarting the completed demo match for continuous demonstration.

## 9. Predictions and leaderboard

Fans can predict the total runs scored in an over.

The available buckets are:

| Bucket | Runs |
|---|---:|
| `0-5` | 0–5 |
| `6-10` | 6–10 |
| `11+` | 11 or more |

The server validates the match, innings and over before accepting a prediction.

One prediction is permitted per fan per over.

After the over completes, the scoring service compares the predicted bucket with the actual bucket:

- Exact bucket: 10 points.
- Adjacent bucket: 3 points.

The leaderboard is calculated from the stored prediction results.

## 10. Fan chat and moderation

Chat messages are associated with a match and user.

The chat flow is:

1. The client submits a message to the chat API.
2. The backend checks authentication and request validity.
3. A per-user rate limit is applied.
4. The message is checked by moderation logic.
5. Accepted messages are saved in MongoDB.
6. A chat event is emitted to connected subscribers.

The configured rate limit is five messages per ten seconds per user.

The implementation includes deterministic moderation checks and optional Groq-based moderation. Provider availability and configuration affect which moderation path is used.

## 11. Ask the Match and AI integration

The application includes optional integration with Groq through its OpenAI-compatible API.

The integration supports three use cases.

### AI commentary

- Uses delivery information as the input context.
- Generates short delivery-specific commentary.
- Runs asynchronously so live scoring is not blocked.
- Updates the saved ball commentary and emits a commentary update when generated.

### Ask the Match

- Receives a match-related question.
- Builds context from stored match information.
- Uses the available match facts to produce an answer.
- Includes fallback handling for supported questions.
- Avoids answering unsupported questions as though the information were known.

### Chat moderation

- Applies deterministic moderation checks.
- Can use Groq moderation when configured.
- Uses provider-dependent fallback and error-handling behaviour.

### Configuration

The backend can use environment variables for Groq configuration:

```env
GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile
```

The API key must remain private and must not be committed to the repository.

AI features are optional for local development. The fallback behaviour is not equivalent to a fully configured AI provider.

## 12. Authentication and authorization

Authentication is based on JWTs and cookie-based session handling.

The main flow is:

1. A user registers or logs in.
2. The backend validates the account credentials.
3. The backend returns an authentication token.
4. The browser uses the authentication cookie for protected requests.
5. The backend verifies the token and identifies the user.
6. Role checks protect administrative operations.

Two application roles are supported:

- `fan`
- `admin`

Admin-only operations are enforced on the backend, rather than relying only on frontend visibility.

WebSocket connections also use authentication.

Production deployments should use HTTPS and appropriately configured secure cookie settings.

## 13. Implementation trade-offs and limitations

### MongoDB persistence

MongoDB stores match, player, ball, prediction and chat data. This provides persistent match history and allows ball replay after reconnecting.

### Sequence-based recovery

A persisted sequence number makes it possible to request missed deliveries without relying solely on the timing of WebSocket messages.

### Process-local simulation coordination

The current simulator and match-processing coordination are implemented within the backend process. This is suitable for the current local demo implementation, but a multi-instance deployment would need shared coordination.

### WebSocket scaling

The current implementation does not include Redis-backed WebSocket fanout. Redis or another shared event mechanism would be a future improvement for horizontally scaled backend instances.

### Cricket format

The current simulator focuses on T20. ODI and Test support would require additional format-specific rules and validation.

### Automated testing

Manual browser testing and build checks have been performed during development. A more extensive automated integration and end-to-end test suite remains a future improvement.

### AI provider dependency

Groq-powered behaviour requires a valid API key. Without it, some features use fallback logic, and AI commentary may not be generated.

## 14. Future improvements

- Redis-backed WebSocket fanout and shared coordination.
- Automated backend integration tests.
- Frontend end-to-end tests.
- Production monitoring and logging.
- Push notifications for wickets.
- PWA and offline support.
- ODI and Test match formats.
- More extensive AI feature testing.
- Deployment hardening and performance testing.

## 15. Summary

Krikbuzz Live combines a persistent cricket scoring backend, a real-time WebSocket delivery system and a responsive match-centre frontend.

The current implementation provides a working local T20 demo, individual player scorecards, authentication, predictions, chat, leaderboard and Ask the Match functionality.

The architecture is designed around persistent ball records and sequence-based recovery so that connected clients can continue receiving match updates even after temporary disconnections.