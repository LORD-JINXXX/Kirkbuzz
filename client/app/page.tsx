
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

interface Match {
  _id: string;
  teamA: string;
  teamB: string;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  lastSeq: number;
  status: "live" | "completed";
}

interface Ball {
  type: "ball";
  seq: number;
  totalRuns: number;
  wicket: boolean;
  isLegal: boolean;
  over: number;
  ballInOver: number;
  batterRuns: number;
  extras: number;
  extraType: string | null;
}


const API_URL = process.env.NEXT_PUBLIC_API_URL;
const WS_URL = process.env.NEXT_PUBLIC_WS_URL;

export default function Home() {
  const router = useRouter();

  const { user, loading: authLoading, logout } = useAuth();
  const [match, setMatch] = useState<Match | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);


  async function handleLogout() {
    setLoggingOut(true);

    try {
      await logout();
      router.replace("/login");
    } catch {
      setError("Unable to log out. Please try again.");
      setLoggingOut(false);
    }
  }



  useEffect(() => {
    let socket: WebSocket | null = null;
    let cancelled = false;

    async function initialize() {
      // Wait until AuthContext finishes checking the session.
      if (authLoading) return;

      // Redirect users who aren't logged in.
      if (!user) {
        router.replace("/login");
        return;
      }

      try {
        const response = await fetch(`${API_URL}/api/matches`, {
          credentials: "include"
        });

        if (!response.ok) {
          throw new Error("Unable to load match");
        }

        const data = await response.json();

        const demoMatch = data.matches.find(
          (item: Match) => item._id === "demo"
        );

        if (!demoMatch) {
          throw new Error("Demo match not found");
        }

        if (cancelled) return;

        setMatch(demoMatch);

        socket = new WebSocket(
          `${WS_URL}/ws?matchId=demo&since=${demoMatch.lastSeq}`
        );

        socket.onopen = () => {
          setConnected(true);
          setError("");
        };

        socket.onmessage = (event) => {
          const ball: Ball = JSON.parse(event.data);

          if (ball.type !== "ball") return;

          setMatch((previous) => {
            if (!previous || ball.seq <= previous.lastSeq) {
              return previous;
            }

            return {
              ...previous,
              lastSeq: ball.seq,
              totalRuns: previous.totalRuns + ball.totalRuns,
              wickets: previous.wickets + (ball.wicket ? 1 : 0),
              legalBalls:
                previous.legalBalls + (ball.isLegal ? 1 : 0)
            };
          });

          setBalls((previous) => {
            if (previous.some((item) => item.seq === ball.seq)) {
              return previous;
            }

            return [ball, ...previous].slice(0, 20);
          });
        };

        socket.onclose = () => {
          setConnected(false);
        };

        socket.onerror = () => {
          setError("Live connection interrupted.");
        };
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong"
          );
        }
      }
    }

    void initialize();

    return () => {
      cancelled = true;
      socket?.close();
    };
  }, [authLoading, user, router]);

  const overs = match
    ? `${Math.floor(match.legalBalls / 6)}.${match.legalBalls % 6}`
    : "0.0";

  const runRate =
    match && match.legalBalls > 0
      ? (match.totalRuns / (match.legalBalls / 6)).toFixed(2)
      : "0.00";

  if (authLoading) {
    return (
      <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <p className="text-slate-400">Checking your session...</p>
      </main>
    );
  }

  if (!user) return null;

  return (
    <main className="min-h-screen bg-slate-950 text-white p-5 md:p-10">
      <div className="max-w-4xl mx-auto space-y-8">

        <header className="flex justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-green-400">
              Krikbuzz Live
            </h1>
            <p className="text-sm text-slate-400">
              Welcome, {user.name}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`text-sm px-3 py-1 rounded-full ${connected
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
          <p role="alert" className="text-red-400">{error}</p>
        )}

        {!match ? (
          <p role="status">Loading live match...</p>
        ) : (
          <>
            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6 md:p-10">
              <p className="text-slate-400 text-sm mb-4">
                LIVE MATCH · INNINGS 1
              </p>

              <h2 className="text-xl font-semibold">
                {match.teamA} vs {match.teamB}
              </h2>

              <div className="mt-8">
                <div className="text-6xl font-bold">
                  {match.totalRuns}/{match.wickets}
                </div>

                <p className="text-slate-400 mt-2">
                  Overs: {overs}
                </p>

                <p className="text-green-400 mt-1">
                  Run Rate: {runRate}
                </p>
              </div>

              <div className="mt-8 border-t border-slate-700 pt-4">
                <p className="text-slate-400 text-sm">
                  Latest sequence
                </p>

                <p className="text-2xl font-semibold">
                  #{match.lastSeq}
                </p>
              </div>
            </section>

            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-6">
              <h2 className="text-xl font-semibold mb-5">
                Ball-by-ball feed
              </h2>

              {balls.length === 0 ? (
                <p className="text-slate-400">
                  Waiting for new deliveries...
                </p>
              ) : (
                <div className="space-y-3">
                  {balls.map((ball) => (
                    <div
                      key={ball.seq}
                      className="flex justify-between items-center border-b border-slate-800 pb-3"
                    >
                      <div>
                        <p className="font-medium">
                          {ball.over + 1}.{ball.ballInOver}
                        </p>
                        <p className="text-xs text-slate-400">
                          Sequence #{ball.seq}
                        </p>
                      </div>

                      <p className="font-bold text-green-400">
                        {ball.wicket
                          ? "WICKET!"
                          : ball.totalRuns === 4
                            ? "FOUR!"
                            : ball.totalRuns === 6
                              ? "SIX!"
                              : `${ball.totalRuns} run(s)`}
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
