
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import FanFeatures from "@/components/FanFeatures";

interface InningsScore {
  totalRuns: number;
  wickets: number;
  legalBalls: number;
}

interface Batter {
  playerId: string;
  name: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissal: string | null;
}

interface Bowler {
  playerId: string;
  name: string;
  legalBalls: number;
  runsConceded: number;
  wickets: number;
}

interface PlayingXIPlayer {
  playerId: string;
  name: string;
  role: string;
  battingPosition: string;
}

interface InningsDetails {
  battingTeam: string;
  bowlingTeam: string;
  playingXI: PlayingXIPlayer[];
  bowlingPlayingXI: PlayingXIPlayer[];
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  batters: Batter[];
  bowlers: Bowler[];
  striker: string;
  nonStriker: string;
  currentBowler: string;
  nextBatterIndex: number;
}

interface Match {
  _id: string;
  matchNumber: number;
  teamA: string;
  teamB: string;
  format: "T20" | "ODI" | "TEST";
  oversPerInnings: number;
  status: "upcoming" | "live" | "innings_break" | "completed";
  innings: number;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  innings1: InningsScore;
  innings2: InningsScore;
  tossWinner: string | null;
  tossDecision: "bat" | "bowl" | null;
  battingFirst: string | null;
  bowlingFirst: string | null;
  target: number | null;
  result: string | null;
  lastSeq: number;
  innings1Details: InningsDetails | null;
  innings2Details: InningsDetails | null;
}

interface Ball {
  type: "ball";
  matchId?: string;
  innings: number;
  seq: number;
  totalRuns: number;
  wicket: boolean;
  isLegal: boolean;
  over: number;
  ballInOver: number;
  batterRuns: number;
  extras: number;
  extraType: string | null;
  noBallType: "front-foot" | "waist-high" | null;
  wicketType: string | null;
  isFreeHit: boolean;
  commentary: string;
}

interface MatchStateEvent {
  type: "match_state";
  matchId: string;
  status: Match["status"];
  innings: number;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  target: number | null;
  result: string | null;
  innings1?: InningsScore;
  innings2?: InningsScore;
  innings1Details?: InningsDetails | null;
  innings2Details?: InningsDetails | null;
}

function getMatchNumber(match: Match): number {
  if (typeof match.matchNumber === "number") {
    return match.matchNumber;
  }

  if (match._id === "demo") {
    return 1;
  }

  const matchIdNumber = match._id.match(/^match-(\d+)$/);

  return matchIdNumber ? Number(matchIdNumber[1]) : 0;
}

function getBallCommentary(ball: Ball): string {
  if (ball.commentary?.trim()) return ball.commentary;

  if (ball.extraType === "no-ball") {
    return ball.noBallType === "front-foot"
      ? "No ball! The bowler overstepped the front crease."
      : "No ball! Dangerous waist-high delivery. One extra run.";
  }

  if (ball.extraType === "wide") {
    return "Wide ball! One extra run awarded.";
  }

  if (ball.wicket) {
    return ball.wicketType === "run-out"
      ? "Run out! The batter is dismissed while attempting a run."
      : "WICKET! The batter is bowled.";
  }

  if (ball.isFreeHit) {
    if (ball.totalRuns === 6) {
      return "Free hit! SIX! The batter clears the boundary.";
    }

    if (ball.totalRuns === 4) {
      return "Free hit! FOUR! The batter finds the boundary.";
    }

    if (ball.totalRuns === 0) {
      return "Free hit! No runs scored.";
    }

    return `Free hit! The batter takes ${ball.totalRuns} run(s).`;
  }

  if (ball.totalRuns === 6) {
    return "SIX! The batter sends it over the boundary.";
  }

  if (ball.totalRuns === 4) {
    return "FOUR! The batter finds the boundary.";
  }

  if (ball.totalRuns === 0) {
    return "Dot ball! No runs scored.";
  }

  return `The batter takes ${ball.totalRuns} run(s).`;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const WS_URL = process.env.NEXT_PUBLIC_WS_URL;

export default function Home() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();

  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState("");
  const [match, setMatch] = useState<Match | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");

  const [loggingOut, setLoggingOut] = useState(false);
  const [creatingMatch, setCreatingMatch] = useState(false);
  const [startingMatch, setStartingMatch] = useState(false);



  const loadMatches = useCallback(async () => {
    const response = await fetch(`${API_URL}/api/matches`, {
      credentials: "include",
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("Unable to load matches.");
    }

    const data = await response.json();

    const loadedMatches = (data.matches as Match[]).sort(
      (a, b) => getMatchNumber(a) - getMatchNumber(b)
    );

    setMatches(loadedMatches);

    return loadedMatches;
  }, []);

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await logout();
      router.replace("/login");
    } catch {
      setError("Unable to log out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  async function handleCreateMatch() {
    if (user?.role !== "admin" || creatingMatch) return;

    const confirmed = window.confirm(
      "Create a new India vs Australia T20 match?"
    );

    if (!confirmed) return;

    setCreatingMatch(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/api/matches`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to create match.");
      }

      const newMatches = await loadMatches();

      const createdMatch = newMatches.find(
        (item) => item._id === data.match._id
      );

      if (!createdMatch) {
        throw new Error("Match created, but could not be loaded.");
      }

      setSelectedMatchId(createdMatch._id);
      setMatch(createdMatch);
      setBalls([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create match."
      );
    } finally {
      setCreatingMatch(false);
    }
  }

  async function handleStartMatch() {
    if (!match || user?.role !== "admin" || startingMatch) return;

    const confirmed = window.confirm(
      `Start Match ${getMatchNumber(match)} now?`
    );

    if (!confirmed) return;

    setStartingMatch(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/api/matches/${match._id}/start`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to start match.");
      }

      const updatedMatches = await loadMatches();

      const updatedMatch = updatedMatches.find(
        (item) => item._id === match._id
      );

      if (!updatedMatch) {
        throw new Error("Match started, but could not be reloaded.");
      }

      setMatch(updatedMatch);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to start match."
      );
    } finally {
      setStartingMatch(false);
    }
  }


  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      if (authLoading) return;

      if (!user) {
        router.replace("/login");
        return;
      }

      try {
        const loadedMatches = await loadMatches();

        if (cancelled) return;

        if (loadedMatches.length === 0) {
          setError("No matches are available.");
          return;
        }

        const initialMatch =
          loadedMatches.find((item) => item._id === "demo") ??
          loadedMatches[0];

        setSelectedMatchId(initialMatch._id);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load matches."
          );
        }
      }
    }

    void initialize();

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, loadMatches]);

  useEffect(() => {
    if (!selectedMatchId || !user) return;

    let cancelled = false;
    let socket: WebSocket | null = null;

    async function connectToMatch() {
      setConnected(false);
      setBalls([]);
      setMatch(null);
      setError("");

      try {
        let selectedMatch = matches.find(
          (item) => item._id === selectedMatchId
        );

        if (!selectedMatch) {
          const response = await fetch(`${API_URL}/api/matches`, {
            credentials: "include",
            cache: "no-store",
          });

          if (!response.ok) {
            throw new Error("Unable to load selected match.");
          }

          const data = await response.json();

          selectedMatch = (data.matches as Match[]).find(
            (item) => item._id === selectedMatchId
          );
        }

        if (!selectedMatch) {
          throw new Error("Selected match not found.");
        }

        // Upcoming matches do not need a live WebSocket connection.
        if (selectedMatch.status === "upcoming") {
          if (cancelled) return;

          setMatch(selectedMatch);
          setBalls([]);
          return;
        }

        const ballsResponse = await fetch(
          `${API_URL}/api/matches/${selectedMatchId}/balls?since=0`,
          { credentials: "include" }
        );

        if (!ballsResponse.ok) {
          throw new Error("Unable to load ball history.");
        }

        const ballsData = await ballsResponse.json();

        if (cancelled) return;

        setMatch(selectedMatch);

        setBalls(
          (ballsData.balls as Ball[])
            .sort((a, b) => b.seq - a.seq)
            .slice(0, 20)
        );

        socket = new WebSocket(
          `${WS_URL}/ws?matchId=${encodeURIComponent(
            selectedMatchId
          )}&since=${selectedMatch.lastSeq}`
        );

        socket.onopen = () => {
          if (!cancelled) {
            setConnected(true);
            setError("");
          }
        };

        socket.onmessage = (event) => {
          if (cancelled) return;

          const message = JSON.parse(event.data);

          if (message.type === "ball") {
            const ball = message as Ball;

            setMatch((previous) => {
              if (!previous || ball.seq <= previous.lastSeq) {
                return previous;
              }

              return {
                ...previous,
                lastSeq: ball.seq,
                totalRuns: previous.totalRuns + ball.totalRuns,
                wickets:
                  previous.wickets + (ball.wicket ? 1 : 0),
                legalBalls:
                  previous.legalBalls + (ball.isLegal ? 1 : 0),
              };
            });

            setBalls((previous) => {
              if (previous.some((item) => item.seq === ball.seq)) {
                return previous;
              }

              return [ball, ...previous].slice(0, 20);
            });

          }

          if (message.type === "ball_commentary") {
            setBalls((previous) =>
              previous.map((item) =>
                item.seq === message.seq && item.innings === message.innings
                  ? { ...item, commentary: String(message.commentary ?? item.commentary) }
                  : item
              )
            );
          }

          if (message.type === "match_state") {
            const state = message as MatchStateEvent;

            if (state.matchId !== selectedMatchId) return;

            setMatch((previous) => {
              if (!previous) return previous;

              return {
                ...previous,
                status: state.status,
                innings: state.innings,
                totalRuns: state.totalRuns,
                wickets: state.wickets,
                legalBalls: state.legalBalls,
                target: state.target,
                result: state.result,
                innings1: state.innings1 ?? previous.innings1,
                innings2: state.innings2 ?? previous.innings2,
                innings1Details:
                  state.innings1Details !== undefined
                    ? state.innings1Details
                    : previous.innings1Details,
                innings2Details:
                  state.innings2Details !== undefined
                    ? state.innings2Details
                    : previous.innings2Details,
              };
            });
          }
        };

        socket.onclose = () => {
          if (!cancelled) setConnected(false);
        };

        socket.onerror = () => {
          if (!cancelled) {
            setError("Live connection interrupted.");
          }
        };
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to connect to match."
          );
        }
      }
    }

    void connectToMatch();

    return () => {
      cancelled = true;
      socket?.close();
    };
  }, [selectedMatchId, user, matches]);

  const overs = match
    ? `${Math.floor(match.legalBalls / 6)}.${match.legalBalls % 6}`
    : "0.0";

  const runRate =
    match && match.legalBalls > 0
      ? (match.totalRuns / (match.legalBalls / 6)).toFixed(2)
      : "0.00";

  const ballsRemaining = match
    ? Math.max(
        0,
        match.oversPerInnings * 6 - match.legalBalls
      )
    : 0;

  const runsRequired =
    match?.target !== null && match?.target !== undefined
      ? Math.max(0, match.target - match.totalRuns)
      : 0;

  const requiredRunRate =
    match &&
    match.status === "live" &&
    match.innings === 2 &&
    ballsRemaining > 0
      ? (runsRequired / (ballsRemaining / 6)).toFixed(2)
      : "0.00";

  const latestBall = balls.length > 0 ? balls[0] : null;
  const inningsDetails = match
    ? match.innings === 1
      ? match.innings1Details
      : match.innings2Details
    : null;

  if (authLoading) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <p className="text-slate-400">
          Checking your session...
        </p>
      </main>
    );
  }

  if (!user) return null;

  return (
    <main className="min-h-screen bg-slate-950 text-white p-5 md:p-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-green-400">
              Krikbuzz Live
            </h1>

            <p className="text-sm text-slate-400">
              Welcome, {user.name}
              {user.role === "admin" && (
                <span className="ml-2 text-amber-400">
                  · ADMIN
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`text-sm px-3 py-1 rounded-full ${
                connected
                  ? "bg-green-900 text-green-300"
                  : "bg-red-900 text-red-300"
              }`}
            >
              {connected ? "● LIVE" : "● DISCONNECTED"}
            </span>

            <button
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700 disabled:opacity-50"
            >
              {loggingOut ? "Logging out..." : "Logout"}
            </button>
          </div>
        </header>

        {error && (
          <p role="alert" className="text-red-400">
            {error}
          </p>
        )}

        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="flex-1 min-w-48">
              <label
                htmlFor="match-selector"
                className="block text-sm text-slate-400 mb-2"
              >
                Select Match
              </label>

              <select
                id="match-selector"
                value={selectedMatchId}
                onChange={(event) =>
                  setSelectedMatchId(event.target.value)
                }
                className="w-full rounded-lg bg-slate-800 border border-slate-700 p-3 text-white"
              >
                {matches.map((item) => (
                  <option key={item._id} value={item._id}>
                    Match {getMatchNumber(item)} · {item.teamA} vs{" "}
                    {item.teamB} · {item.status.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            {user.role === "admin" && (
              <button
                onClick={handleCreateMatch}
                disabled={creatingMatch}
                className="rounded-lg bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-500 disabled:opacity-50"
              >
                {creatingMatch
                  ? "Creating..."
                  : "+ Start Next Match"}
              </button>
            )}
          </div>
        </section>

        {!match ? (
          <p role="status">Loading selected match...</p>
        ) : match.status === "upcoming" ? (
          <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6 md:p-10">
            <div className="flex justify-between items-center gap-3">
              <p className="text-sm text-slate-400">
                {match.format} MATCH · MATCH {getMatchNumber(match)}
              </p>

              <span className="rounded-full bg-amber-900 px-3 py-1 text-sm text-amber-300">
                UPCOMING
              </span>
            </div>

            <h2 className="text-2xl font-bold mt-4">
              {match.teamA} vs {match.teamB}
            </h2>

            <p className="text-slate-400 mt-2">
              {match.oversPerInnings} overs per innings
            </p>

            <div className="mt-8 rounded-xl bg-slate-800 p-5">
              <h3 className="text-lg font-semibold text-green-400">
                Toss Result
              </h3>

              {match.tossWinner && match.tossDecision ? (
                <>
                  <p className="mt-3 text-lg">
                    {match.tossWinner} won the toss and elected to{" "}
                    {match.tossDecision}.
                  </p>

                  <p className="text-slate-300 mt-2">
                    {match.battingFirst} will bat first.
                  </p>

                  <p className="text-slate-300 mt-1">
                    {match.bowlingFirst} will bowl first.
                  </p>
                </>
              ) : (
                <p className="text-slate-400 mt-3">
                  Toss information is not available.
                </p>
              )}
            </div>

            <div className="mt-8 grid md:grid-cols-2 gap-5">
              <div className="rounded-xl bg-slate-800 p-5">
                <h3 className="text-lg font-semibold text-green-400">
                  {match.battingFirst ?? "Batting Team"}
                </h3>

                <p className="text-xs text-slate-400 mt-1">
                  Playing XI · Batting
                </p>

                <div className="mt-4 space-y-3">
                  {match.innings1Details?.playingXI?.length ? (
                    match.innings1Details.playingXI.map(
                      (player, index) => (
                        <div
                          key={player.playerId}
                          className="flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-slate-500 w-5">
                              {index + 1}.
                            </span>

                            <span>{player.name}</span>
                          </div>

                          <span className="text-xs text-slate-400 capitalize">
                            {player.battingPosition}
                          </span>
                        </div>
                      )
                    )
                  ) : (
                    <p className="text-slate-400 text-sm">
                      Batting XI not available.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-slate-800 p-5">
                <h3 className="text-lg font-semibold text-green-400">
                  {match.bowlingFirst ?? "Bowling Team"}
                </h3>

                <p className="text-xs text-slate-400 mt-1">
                  Playing XI · Bowling
                </p>

                <div className="mt-4 space-y-3">
                  {match.innings1Details?.bowlingPlayingXI?.length ? (
                    match.innings1Details.bowlingPlayingXI.map(
                      (player, index) => (
                        <div
                          key={player.playerId}
                          className="flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-slate-500 w-5">
                              {index + 1}.
                            </span>

                            <span>{player.name}</span>
                          </div>

                          <span className="text-xs text-slate-400 capitalize">
                            {player.role}
                          </span>
                        </div>
                      )
                    )
                  ) : (
                    <p className="text-slate-400 text-sm">
                      Bowling XI not available.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {user.role === "admin" && (
              <div className="mt-8 border-t border-slate-700 pt-6">
                <p className="text-sm text-amber-300 mb-4">
                  Review the toss and playing XI before starting
                  the match.
                </p>

                <button
                  onClick={handleStartMatch}
                  disabled={startingMatch}
                  className="w-full rounded-xl bg-green-600 px-6 py-4 font-bold text-white hover:bg-green-500 disabled:opacity-50"
                >
                  {startingMatch
                    ? "Starting Match..."
                    : "Start Match"}
                </button>
              </div>
            )}

            {user.role !== "admin" && (
              <p className="mt-8 text-sm text-slate-400">
                The match is waiting for the admin to start it.
              </p>
            )}
          </section>
        ) : (
          <>
            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6 md:p-10">
              <div className="flex justify-between items-center mb-4">
                <p className="text-slate-400 text-sm">
                  {match.format} MATCH · INNINGS {match.innings}
                </p>

                <span className="text-green-400 text-sm font-semibold">
                  {match.status === "live"
                    ? "LIVE"
                    : match.status === "innings_break"
                      ? "INNINGS BREAK"
                      : "COMPLETED"}
                </span>
              </div>

              <h2 className="text-xl font-semibold">
                {match.teamA} vs {match.teamB}
              </h2>

              <div className="mt-8">
                <div className="text-6xl font-bold">
                  {match.totalRuns}/{match.wickets}
                </div>

                <p className="text-slate-400 mt-2">
                  Overs: {overs} / {match.oversPerInnings}
                </p>

                <p className="text-green-400 mt-1">
                  Run Rate: {runRate}
                </p>
              </div>

              {inningsDetails && (
                <section className="mt-8 grid gap-5 lg:grid-cols-2">
                  <div className="rounded-xl bg-slate-800 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold text-green-400">
                        Batting · {inningsDetails.battingTeam}
                      </h3>
                      <span className="text-xs text-slate-400">
                        * Striker
                      </span>
                    </div>

                    <div className="mt-4 w-full">
                      <table className="w-full table-fixed text-xs sm:text-sm text-left">
                        <colgroup>
                          <col className="w-[40%]" />
                          <col className="w-[12%]" />
                          <col className="w-[12%]" />
                          <col className="w-[12%]" />
                          <col className="w-[12%]" />
                          <col className="w-[12%]" />
                        </colgroup>
                        <thead className="text-slate-400 border-b border-slate-700">
                          <tr>
                            <th className="py-2 pr-1 font-medium">Batter</th>
                            <th className="px-1 py-2 text-right font-medium">R</th>
                            <th className="px-1 py-2 text-right font-medium">B</th>
                            <th className="px-1 py-2 text-right font-medium">4s</th>
                            <th className="px-1 py-2 text-right font-medium">6s</th>
                            <th className="pl-1 py-2 text-right font-medium">SR</th>
                          </tr>
                        </thead>
                        <tbody>
                          {inningsDetails.batters.map((batter) => {
                            const isStriker =
                              String(inningsDetails.striker) === String(batter.playerId);
                            const isNonStriker =
                              String(inningsDetails.nonStriker) === String(batter.playerId);
                            const strikeRate = batter.ballsFaced > 0
                              ? ((batter.runs / batter.ballsFaced) * 100).toFixed(1)
                              : "0.0";

                            return (
                              <tr key={batter.playerId} className="border-b border-slate-700/70 last:border-0">
                                <td className="py-3 pr-1 align-top">
                                  <span className={`block break-words leading-tight ${isStriker || isNonStriker ? "font-semibold text-white" : "text-slate-300"}`}>
                                    {batter.name}{isStriker ? " *" : ""}
                                  </span>
                                  {batter.isOut && (
                                    <span className="block text-xs text-red-400">
                                      {batter.dismissal || "Out"}
                                    </span>
                                  )}
                                  {!batter.isOut && isNonStriker && (
                                    <span className="block text-xs text-slate-400">Not out</span>
                                  )}
                                  {!batter.isOut && isStriker && (
                                    <span className="block text-xs text-green-400">On strike</span>
                                  )}
                                </td>
                                <td className="px-1 py-3 text-right font-semibold tabular-nums">{batter.runs}</td>
                                <td className="px-1 py-3 text-right tabular-nums">{batter.ballsFaced}</td>
                                <td className="px-1 py-3 text-right tabular-nums">{batter.fours}</td>
                                <td className="px-1 py-3 text-right tabular-nums">{batter.sixes}</td>
                                <td className="pl-1 py-3 text-right tabular-nums">{strikeRate}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-800 p-5">
                    <h3 className="text-lg font-semibold text-green-400">
                      Bowling · {inningsDetails.bowlingTeam}
                    </h3>

                    <div className="mt-4 w-full">
                      <table className="w-full table-fixed text-xs sm:text-sm text-left">
                        <colgroup>
                          <col className="w-[40%]" />
                          <col className="w-[15%]" />
                          <col className="w-[12%]" />
                          <col className="w-[10%]" />
                          <col className="w-[23%]" />
                        </colgroup>
                        <thead className="text-slate-400 border-b border-slate-700">
                          <tr>
                            <th className="py-2 pr-1 font-medium">Bowler</th>
                            <th className="px-1 py-2 text-right font-medium">O</th>
                            <th className="px-1 py-2 text-right font-medium">R</th>
                            <th className="px-1 py-2 text-right font-medium">W</th>
                            <th className="pl-1 py-2 text-right font-medium">Econ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {inningsDetails.bowlers.map((bowler) => {
                            const isCurrentBowler =
                              String(inningsDetails.currentBowler) === String(bowler.playerId);
                            const bowlerOvers = `${Math.floor(bowler.legalBalls / 6)}.${bowler.legalBalls % 6}`;
                            const economy = bowler.legalBalls > 0
                              ? (bowler.runsConceded / (bowler.legalBalls / 6)).toFixed(2)
                              : "0.00";

                            return (
                              <tr key={bowler.playerId} className="border-b border-slate-700/70 last:border-0">
                                <td className="py-3 pr-1 align-top">
                                  <span className={`block break-words leading-tight ${isCurrentBowler ? "font-semibold text-white" : "text-slate-300"}`}>
                                    {bowler.name}
                                  </span>
                                  {isCurrentBowler && (
                                    <span className="block text-xs text-green-400">Current bowler</span>
                                  )}
                                </td>
                                <td className="px-1 py-3 text-right tabular-nums">{bowlerOvers}</td>
                                <td className="px-1 py-3 text-right tabular-nums">{bowler.runsConceded}</td>
                                <td className="px-1 py-3 text-right font-semibold tabular-nums">{bowler.wickets}</td>
                                <td className="pl-1 py-3 text-right tabular-nums">{economy}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              )}

              {match.innings === 2 && match.target !== null && (
                <div className="mt-8 rounded-xl bg-slate-800 p-5">
                  <h3 className="text-lg font-semibold text-green-400">
                    Chase Information
                  </h3>

                  <div className="grid grid-cols-2 gap-4 mt-4">
                    <div>
                      <p className="text-sm text-slate-400">
                        Target
                      </p>
                      <p className="text-2xl font-bold">
                        {match.target}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-400">
                        Runs Required
                      </p>
                      <p className="text-2xl font-bold">
                        {runsRequired}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-400">
                        Balls Remaining
                      </p>
                      <p className="text-2xl font-bold">
                        {ballsRemaining}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-400">
                        Required Run Rate
                      </p>
                      <p className="text-2xl font-bold">
                        {requiredRunRate}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {match.status === "innings_break" && (
                <div className="mt-8 rounded-xl bg-amber-950 border border-amber-800 p-5">
                  <h3 className="text-xl font-semibold text-amber-300">
                    Innings Break
                  </h3>

                  <p className="text-amber-200 mt-2">
                    {match.innings1Details?.battingTeam ??
                      match.teamA} finished their innings with{" "}
                    {match.innings1.totalRuns}/
                    {match.innings1.wickets}.
                  </p>

                  <p className="text-amber-200 mt-1">
                    {match.innings2Details?.battingTeam ??
                      match.teamB} will need{" "}
                    {match.innings1.totalRuns + 1} runs to win.
                  </p>
                </div>
              )}

              {match.innings >= 2 && (
                <div className="mt-8 border-t border-slate-700 pt-5">
                  <h3 className="font-semibold mb-3">
                    Innings Summary
                  </h3>

                  <p className="text-slate-300">
                    {match.innings1Details?.battingTeam ??
                      match.teamA}: {match.innings1.totalRuns}/
                    {match.innings1.wickets} (
                    {Math.floor(match.innings1.legalBalls / 6)}.
                    {match.innings1.legalBalls % 6} overs)
                  </p>

                  <p className="text-slate-300 mt-2">
                    {match.innings2Details?.battingTeam ??
                      match.teamB}: {match.innings2.totalRuns}/
                    {match.innings2.wickets} (
                    {Math.floor(match.innings2.legalBalls / 6)}.
                    {match.innings2.legalBalls % 6} overs)
                  </p>
                </div>
              )}

              {match.status === "completed" && match.result && (
                <div className="mt-8 rounded-xl bg-green-950 border border-green-800 p-5">
                  <h3 className="text-xl font-bold text-green-300">
                    Match Finished
                  </h3>

                  <p className="text-green-200 mt-2">
                    {match.result}
                  </p>
                </div>
              )}

              <div className="mt-8 border-t border-slate-700 pt-4">
                <p className="text-slate-400 text-sm">
                  Latest Delivery
                </p>

                <p className="text-lg font-semibold mt-2 text-green-400">
                  {latestBall
                    ? getBallCommentary(latestBall)
                    : "No deliveries recorded yet."}
                </p>
              </div>
            </section>

            <FanFeatures
              matchId={match._id}
              innings={match.innings}
              legalBalls={match.legalBalls}
              lastSeq={match.lastSeq}
              isLive={match.status === "live"}
              currentOverRuns={balls
                .filter((ball) =>
                  ball.innings === match.innings &&
                  ball.over === Math.floor(match.legalBalls / 6)
                )
                .reduce((sum, ball) => sum + ball.totalRuns, 0)}
              currentOverBallCount={balls.filter((ball) =>
                ball.innings === match.innings &&
                ball.over === Math.floor(match.legalBalls / 6)
              ).length}
            />

            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6">
              <h2 className="text-xl font-semibold mb-5">
                Ball-by-ball feed
              </h2>

              {balls.length === 0 ? (
                <p className="text-slate-400">
                  No deliveries recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {balls.map((ball) => (
                    <div
                      key={`${ball.innings}-${ball.seq}`}
                      className="flex justify-between items-center gap-4 border-b border-slate-800 pb-3"
                    >
                      <div>
                        <p className="font-medium">
                          Innings {ball.innings} · {ball.over + 1}.
                          {ball.ballInOver}
                        </p>

                        <p className="text-sm text-slate-300 mt-1">
                          {getBallCommentary(ball)}
                        </p>
                      </div>

                      <p className="font-bold text-green-400 shrink-0">
                        {ball.wicket
                          ? "WICKET!"
                          : ball.extraType === "no-ball"
                            ? "NO BALL"
                            : ball.extraType === "wide"
                              ? "WIDE"
                              : ball.totalRuns === 4
                                ? "FOUR!"
                                : ball.totalRuns === 6
                                  ? "SIX!"
                                  : `${ball.totalRuns} RUN${
                                      ball.totalRuns === 1 ? "" : "S"
                                    }`}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
