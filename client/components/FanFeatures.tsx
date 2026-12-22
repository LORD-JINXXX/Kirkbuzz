"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Props = {
  matchId: string;
  innings: number;
  legalBalls: number;
  lastSeq: number;
  isLive: boolean;
  currentOverRuns: number;
  currentOverBallCount: number;
};

type ChatMessage = {
  id?: string;
  _id?: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
};

type LeaderboardRow = {
  userId: string;
  name: string;
  points: number;
  predictions: number;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const WS_URL = process.env.NEXT_PUBLIC_WS_URL;

export default function FanFeatures({
  matchId,
  innings,
  legalBalls,
  lastSeq,
  isLive,
  currentOverRuns,
  currentOverBallCount,
}: Props) {
  const [bucket, setBucket] = useState<"0-5" | "6-10" | "11+">("6-10");
  const [predictionMessage, setPredictionMessage] = useState("");
  const [chatText, setChatText] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatError, setChatError] = useState("");

  const currentOver = Math.floor(legalBalls / 6);
  const targetOver = currentOverBallCount > 0 ? currentOver + 1 : currentOver;
  const canPredict = isLive;
  const [myPrediction, setMyPrediction] = useState<{
    bucket: "0-5" | "6-10" | "11+";
    points?: number;
    actualBucket?: "0-5" | "6-10" | "11+" | null;
    scoredAt?: string | null;
  } | null>(null);
  const [predictionOver, setPredictionOver] = useState<number | null>(null);

  async function loadLeaderboard() {
    const response = await fetch(`${API_URL}/api/matches/${matchId}/leaderboard`, {
      credentials: "include",
      cache: "no-store",
    });
    if (response.ok) {
      const data = await response.json();
      setLeaderboard(data.leaderboard ?? []);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [chatResponse, leaderboardResponse, predictionResponse, nextPredictionResponse] = await Promise.all([
          fetch(`${API_URL}/api/matches/${matchId}/chat`, { credentials: "include", cache: "no-store" }),
          fetch(`${API_URL}/api/matches/${matchId}/leaderboard`, { credentials: "include", cache: "no-store" }),
          fetch(`${API_URL}/api/matches/${matchId}/predictions?innings=${innings}&over=${currentOver}`, { credentials: "include", cache: "no-store" }),
          fetch(`${API_URL}/api/matches/${matchId}/predictions?innings=${innings}&over=${currentOver + 1}`, { credentials: "include", cache: "no-store" }),
        ]);
        if (chatResponse.ok) {
          const data = await chatResponse.json();
          if (!cancelled) setChatMessages(data.messages ?? []);
        }
        if (leaderboardResponse.ok) {
          const data = await leaderboardResponse.json();
          if (!cancelled) setLeaderboard(data.leaderboard ?? []);
        }
        const activePredictionResponse = predictionResponse;
        if (activePredictionResponse.ok) {
          const activeData = await activePredictionResponse.json();
          const nextData = nextPredictionResponse.ok
            ? await nextPredictionResponse.json()
            : { prediction: null };
          if (!cancelled) {
            if (activeData.prediction) {
              setMyPrediction(activeData.prediction);
              setPredictionOver(currentOver);
            } else if (nextData.prediction) {
              setMyPrediction(nextData.prediction);
              setPredictionOver(currentOver + 1);
            } else {
              setMyPrediction(null);
              setPredictionOver(null);
            }
          }
        }
      } catch {
        if (!cancelled) setChatError("Unable to load fan interaction data.");
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [matchId, innings, currentOver, currentOverBallCount]);

  useEffect(() => {
    const socket = new WebSocket(
      `${WS_URL}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeq}&fanOnly=1`
    );
    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === "chat_message" && message.message) {
          setChatMessages((previous) => [...previous, message.message].slice(-100));
        }
        if (message.type === "prediction_scored") void loadLeaderboard();
      } catch {
        // Ignore malformed messages; the primary match socket remains independent.
      }
    };
    return () => socket.close();
    // This connection is scoped to the selected match. lastSeq is the replay boundary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  async function submitPrediction(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setPredictionMessage("");
    try {
      const response = await fetch(`${API_URL}/api/matches/${matchId}/predictions`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ innings, over: targetOver, bucket }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Prediction failed.");
      setMyPrediction(data.prediction ?? { bucket });
      setPredictionOver(targetOver);
      setPredictionMessage(`Prediction saved for over ${targetOver + 1}.`);
    } catch (error) {
      setPredictionMessage(error instanceof Error ? error.message : "Prediction failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitChat(event: FormEvent) {
    event.preventDefault();
    if (!chatText.trim()) return;
    setBusy(true);
    setChatError("");
    try {
      const response = await fetch(`${API_URL}/api/matches/${matchId}/chat`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: chatText }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Message could not be sent.");
      setChatMessages((previous) => {
        if (previous.some((item) => item.id === data.message.id || item._id === data.message._id)) return previous;
        return [...previous, data.message].slice(-100);
      });
      setChatText("");
    } catch (error) {
      setChatError(error instanceof Error ? error.message : "Message could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  async function askQuestion(event: FormEvent) {
    event.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    setAnswer("");
    try {
      const response = await fetch(`${API_URL}/api/matches/${matchId}/ask`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to answer.");
      setAnswer(data.answer);
    } catch (error) {
      setAnswer(error instanceof Error ? error.message : "Unable to answer.");
    } finally {
      setBusy(false);
    }
  }

  const visibleMessages = useMemo(() => chatMessages.slice(-30), [chatMessages]);

  return (
    <section className="grid gap-5 md:grid-cols-2">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-5">
        <div>
          <h2 className="text-xl font-semibold">Over prediction</h2>
          <p className="mt-1 text-sm text-slate-400">
            Predict the runs in over {(predictionOver ?? targetOver) + 1}. You can submit during the current over for the next over.
          </p>
        </div>

        {myPrediction ? (
          <div className="rounded-xl border border-green-800 bg-green-950/40 p-4 space-y-2">
            <p className="text-sm text-green-300 font-semibold">Your prediction for over {(predictionOver ?? targetOver) + 1}</p>
            <p className="text-2xl font-bold text-white">{myPrediction.bucket} runs</p>
            {predictionOver === currentOver && currentOverBallCount > 0 ? (
              <>
                <p className="text-sm text-slate-300">
                  Current over score: <strong className="text-green-300">{currentOverRuns} runs</strong>
                  {" "}after {currentOverBallCount} legal ball(s).
                </p>
                <p className="text-xs text-slate-400">
                  {myPrediction.bucket === "0-5"
                    ? currentOverRuns <= 5 ? "Your prediction is currently on track." : "Your prediction has been exceeded."
                    : myPrediction.bucket === "6-10"
                      ? currentOverRuns <= 10 ? "Your prediction is still possible." : "Your prediction has been exceeded."
                      : currentOverRuns < 11 ? "11+ is still possible." : "Your prediction has reached its bucket."}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-400">Waiting for over {(predictionOver ?? targetOver) + 1} to begin.</p>
            )}
            {myPrediction.scoredAt && (
              <p className="text-sm text-green-300">
                Final bucket: {myPrediction.actualBucket} · {myPrediction.points ?? 0} points
              </p>
            )}
          </div>
        ) : canPredict ? (
          <form onSubmit={submitPrediction} className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {(["0-5", "6-10", "11+"] as const).map((option) => (
                <button key={option} type="button" onClick={() => setBucket(option)}
                  className={`rounded-lg border px-2 py-3 font-semibold ${bucket === option ? "border-green-400 bg-green-950 text-green-300" : "border-slate-700 bg-slate-800 text-slate-200"}`}>
                  {option}
                </button>
              ))}
            </div>
            <button disabled={busy} className="w-full rounded-lg bg-green-600 px-4 py-3 font-semibold disabled:opacity-50">
              Predict over {targetOver + 1}
            </button>
          </form>
        ) : (
          <p className="rounded-lg bg-slate-800 p-3 text-sm text-slate-300">
            You can predict over {targetOver + 1}.
          </p>
        )}
        {predictionMessage && <p role="status" className="text-sm text-green-300">{predictionMessage}</p>}
        <div className="border-t border-slate-800 pt-4">
          <h3 className="font-semibold">Leaderboard</h3>
          {leaderboard.length ? (
            <ol className="mt-3 space-y-2">
              {leaderboard.slice(0, 10).map((row, index) => (
                <li key={row.userId} className="flex justify-between gap-3 text-sm">
                  <span className="text-slate-300">{index + 1}. {row.name}</span>
                  <span className="font-semibold text-green-300">{row.points} pts</span>
                </li>
              ))}
            </ol>
          ) : <p className="mt-2 text-sm text-slate-500">No scored predictions yet.</p>}
          <p className="mt-3 text-xs text-slate-500">Correct bucket: 10 points · Adjacent bucket: 3 points.</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-5">
        <div>
          <h2 className="text-xl font-semibold">Fan chat</h2>
          <p className="mt-1 text-sm text-slate-400">Keep it friendly. Maximum 5 messages every 10 seconds.</p>
        </div>
        <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg bg-slate-950 p-3" aria-live="polite">
          {visibleMessages.length ? visibleMessages.map((message, index) => (
            <p key={message.id ?? message._id ?? `${message.createdAt}-${index}`} className="break-words text-sm">
              <span className="font-semibold text-green-300">{message.userName}: </span>
              <span className="text-slate-200">{message.text}</span>
            </p>
          )) : <p className="text-sm text-slate-500">No messages yet. Start the conversation.</p>}
        </div>
        <form onSubmit={submitChat} className="flex gap-2">
          <label className="sr-only" htmlFor="fan-chat-message">Chat message</label>
          <input id="fan-chat-message" value={chatText} onChange={(event) => setChatText(event.target.value)}
            maxLength={500} placeholder="Write a message..." className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm" />
          <button disabled={busy || !chatText.trim()} className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold disabled:opacity-50">Send</button>
        </form>
        {chatError && <p role="alert" className="text-sm text-red-300">{chatError}</p>}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 md:col-span-2">
        <h2 className="text-xl font-semibold">Ask the match</h2>
        <p className="mt-1 text-sm text-slate-400">Ask about facts available in the stored scorecard.</p>
        <form onSubmit={askQuestion} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="match-question">Question</label>
          <input id="match-question" value={question} onChange={(event) => setQuestion(event.target.value)}
            maxLength={300} placeholder="Who is the top scorer?" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-3 text-sm" />
          <button disabled={busy || !question.trim()} className="rounded-lg bg-blue-600 px-5 py-3 font-semibold disabled:opacity-50">Ask</button>
        </form>
        {answer && <p role="status" className="mt-4 rounded-lg bg-slate-800 p-4 text-sm text-slate-200">{answer}</p>}
      </div>
    </section>
  );
}
