# Krikbuzz Live 🏏

**A real-time cricket match centre built with Next.js, TypeScript, Node.js, Express, MongoDB and WebSockets.**

Krikbuzz Live brings live cricket scoring, ball-by-ball updates, player scorecards, fan predictions, chat, leaderboards and an Ask the Match feature into one responsive application.

The project includes a continuously running simulated demo match so that live match-centre features can be explored without depending on an external cricket data provider.

## Features

### Live cricket match centre
- Live T20 match simulation.
- Ball-by-ball scoring and commentary.
- Live team score, wickets, overs and run rate.
- Current striker, non-striker and bowler.
- Individual batting and bowling scorecards.
- Toss information and playing XI.
- Innings transitions, chase information and match result.
- Wide and no-ball handling, including free-hit state.

### Authentication and roles
- User registration and login.
- Password hashing.
- JWT-based authentication using cookies.
- Protected application routes.
- Fan and admin roles.
- Server-side role enforcement for admin operations.
- Authenticated WebSocket connections.

### Fan features
- Predict the runs scored in an over using three buckets:
  - `0-5`
  - `6-10`
  - `11+`
- One prediction per fan per over.
- Prediction scoring after an over is completed.
- Leaderboard with points.
- Match-specific fan chat.
- Chat rate limiting and moderation.
- Ask the Match for information based on stored match data.

### Real-time infrastructure
- WebSocket updates for live deliveries.
- Increasing ball sequence numbers.
- Historical ball replay using the last received sequence number.
- Reconnection support to retrieve missed deliveries.
- Persistent match, ball, prediction and chat data in MongoDB.

### AI integration
The backend includes optional Groq integration for:
- Ball-by-ball AI commentary.
- Chat moderation.
- Ask the Match responses.

AI commentary is generated asynchronously so that it does not block the live scoring flow.

When an AI API key is not configured, some features use deterministic or rule-based fallback behaviour. AI-generated commentary is not available without a configured provider.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Node.js, Express, TypeScript |
| Database | MongoDB |
| Database runtime | Docker |
| Real-time communication | WebSockets |
| Authentication | JWT, password hashing, cookies |
| AI integration | Groq API (optional) |

## Project structure

```text
Krikbuzz/
├── client/
│   ├── app/
│   ├── components/
│   └── ...
├── server/
│   ├── src/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   └── ...
│   └── ...
├── README.md
├── ARCHITECTURE.md
├── progress.md
└── .gitignore
```

The frontend and backend are maintained as separate applications inside the same repository.

## Prerequisites

Install the following before running the project:

- Node.js and npm.
- Docker Desktop.
- Git.

## Local setup

### 1. Clone the repository

```bash
git clone YOUR_PUBLIC_GITHUB_REPOSITORY_URL
cd KirkBuzz
```

Replace the repository URL with the actual public GitHub URL.

### 2. Start MongoDB

Start Docker Desktop, then run:

```bash
docker run -d \
  --name krikbuzz-mongo \
  -p 27017:27017 \
  -v krikbuzz-data:/data/db \
  mongo:8
```

If the container already exists, start it using:

```bash
docker start krikbuzz-mongo
```

MongoDB should be available at:

```text
mongodb://127.0.0.1:27017
```

### 3. Configure backend environment variables

Create a `.env` file inside the `server` directory.

Example:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/krikbuzz
JWT_SECRET=replace_with_a_long_random_secret
GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile
```

Use the exact variable names expected by the backend configuration if they differ from this example.

`GROQ_API_KEY` is optional for running the application without Groq-powered features.

Never commit `.env` files or real API keys.

### 4. Install and run the backend

```bash
cd server
npm install
npm run dev
```

The backend starts using the configured port.

### 5. Install and run the frontend

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Open the local Next.js address shown in the terminal, normally:

```text
http://localhost:3000
```

## Running checks

Backend type checking:

```bash
cd server
npm run typecheck
```

Backend production build:

```bash
npm run build
```

Frontend production build:

```bash
cd client
npm run build
```

## API overview

The backend exposes the following main endpoints.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | Signup endpoint | Register a user |
| POST | Login endpoint | Authenticate a user |
| GET | `/api/matches` | List matches |
| GET | `/api/matches/:id/balls?since=:seq` | Retrieve balls after a sequence number |
| POST | `/api/matches/:id/predictions` | Submit an over prediction |
| GET | `/api/matches/:id/leaderboard` | Retrieve prediction leaderboard |
| POST | `/api/matches/:id/chat` | Send a chat message |
| GET | `/api/matches/:id/chat` | Retrieve chat messages |
| POST | `/api/matches/:id/ask` | Ask a match-related question |
| POST | `/api/matches/:id/simulate` | Admin-only simulation operation |

The signup and login endpoints use the request bodies:

```json
{
  "email": "fan@example.com",
  "password": "example-password",
  "name": "Cricket Fan"
}
```

```json
{
  "email": "fan@example.com",
  "password": "example-password"
}
```

The WebSocket endpoint is:

```text
/ws?matchId=demo&since=0
```

The `since` parameter allows the client to resume from its last received ball sequence number.

## Demo match

The application uses a demo match with the match ID:

```text
demo
```

The simulator continuously generates deliveries for the demo match. The match data and ball records are stored in MongoDB.

The demo match supports:
- Live scoring.
- Ball-by-ball updates.
- Batting and bowling statistics.
- Innings transitions.
- Chase and match completion.
- Continuous demo simulation.


## Demo Accounts

Use the following credentials to explore Krikbuzz Live:

| Role | Email | Password |
|---|---|---|
| Admin | demo@email.com | demo1234... |

The admin account can access administrative match-management features, including creating and starting matches.

Public registration creates fan accounts by default. Admin privileges are assigned separately and enforced on the backend.

Please use this account only for project evaluation.

## Prediction scoring

Fans can predict the total runs scored in an over.

The prediction buckets are:

| Bucket | Runs |
|---|---:|
| `0-5` | 0 to 5 |
| `6-10` | 6 to 10 |
| `11+` | 11 or more |

Scoring:
- Exact bucket: 10 points.
- Adjacent bucket: 3 points.
- One prediction per fan per over.

Predictions are scored after the relevant over is completed.

## AI usage

Groq integration is included for AI-related functionality.

- **Commentary:** Generates a short delivery-specific commentary from ball data.
- **Ask the Match:** Uses stored match information as context for match questions.
- **Moderation:** Checks chat messages before accepting them.

AI-generated commentary is asynchronous. Ask the Match is designed to avoid inventing unsupported match information.

The application also includes fallback behaviour when an AI provider is not configured. See the AI integration and configuration notes in the source code for the actual runtime behaviour.

## Testing and verification

The following have been manually tested or built successfully during development:

- Backend TypeScript type checking and production build.
- Frontend production build.
- User registration, login and protected application access.
- Live demo scoring and scorecard updates.
- WebSocket delivery updates.
- Reconnection and missed-ball recovery in a local browser test.
- Match innings transitions and demo-match looping.
- Fan chat.
- Prediction submission and leaderboard points.
- Ask the Match response.

These checks are development verification, not a claim of production load testing or multi-instance deployment testing.

## Security notes

- Passwords are stored as hashes.
- Authentication is enforced by the backend.
- Admin-only operations require server-side role checks.
- Chat messages are rate limited and moderated.
- Environment files and secrets must not be committed.
- Production deployments should use HTTPS and secure cookie settings.

## Current limitations and future improvements

Potential improvements include:

- Redis-backed WebSocket fanout for multiple backend instances.
- More extensive automated integration and end-to-end tests.
- Production monitoring and deployment hardening.
- Push notifications for wickets.
- PWA and offline enhancements.
- Additional cricket formats, including ODI and Test match support.
- Further validation of AI commentary and moderation under production conditions.

## Documentation

- `ARCHITECTURE.md` — architecture, data flow and implementation decisions.
- `progress.md` — development progress and verification notes.

## Project status

Krikbuzz Live has a working local development implementation of its core live match-centre and fan features. Refer to the progress log and testing notes for the development verification status of individual features.