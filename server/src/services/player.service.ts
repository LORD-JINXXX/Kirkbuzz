import { IInningsDetails } from "../models/Match";
import { Player, PlayerRole, BattingPosition } from "../models/Player";

interface DemoPlayer {
  name: string;
  team: "India" | "Australia";
  role: PlayerRole;
  battingPosition: BattingPosition;
  battingStyle: "right-hand" | "left-hand";
  bowlingStyle: string | null;
}

const demoPlayers: DemoPlayer[] = [
  // India
  { name: "Rohit Sharma", team: "India", role: "batter", battingPosition: "opener", battingStyle: "right-hand", bowlingStyle: null },
  { name: "Shubman Gill", team: "India", role: "batter", battingPosition: "opener", battingStyle: "right-hand", bowlingStyle: null },
  { name: "Virat Kohli", team: "India", role: "batter", battingPosition: "top-order", battingStyle: "right-hand", bowlingStyle: null },
  { name: "Suryakumar Yadav", team: "India", role: "batter", battingPosition: "middle-order", battingStyle: "right-hand", bowlingStyle: null },
  { name: "Rishabh Pant", team: "India", role: "wicket-keeper", battingPosition: "middle-order", battingStyle: "left-hand", bowlingStyle: null },
  { name: "Hardik Pandya", team: "India", role: "all-rounder", battingPosition: "middle-order", battingStyle: "right-hand", bowlingStyle: "right-arm fast-medium" },
  { name: "Ravindra Jadeja", team: "India", role: "all-rounder", battingPosition: "lower-order", battingStyle: "left-hand", bowlingStyle: "left-arm orthodox" },
  { name: "Axar Patel", team: "India", role: "all-rounder", battingPosition: "lower-order", battingStyle: "left-hand", bowlingStyle: "left-arm orthodox" },
  { name: "Jasprit Bumrah", team: "India", role: "bowler", battingPosition: "tailender", battingStyle: "right-hand", bowlingStyle: "right-arm fast" },
  { name: "Mohammed Siraj", team: "India", role: "bowler", battingPosition: "tailender", battingStyle: "right-hand", bowlingStyle: "right-arm fast" },
  { name: "Kuldeep Yadav", team: "India", role: "bowler", battingPosition: "tailender", battingStyle: "left-hand", bowlingStyle: "left-arm wrist spin" },

  // Australia
  { name: "Travis Head", team: "Australia", role: "batter", battingPosition: "opener", battingStyle: "left-hand", bowlingStyle: null },
  { name: "David Warner", team: "Australia", role: "batter", battingPosition: "opener", battingStyle: "left-hand", bowlingStyle: null },
  { name: "Steve Smith", team: "Australia", role: "batter", battingPosition: "top-order", battingStyle: "right-hand", bowlingStyle: "right-arm leg spin" },
  { name: "Marnus Labuschagne", team: "Australia", role: "batter", battingPosition: "top-order", battingStyle: "right-hand", bowlingStyle: null },
  { name: "Glenn Maxwell", team: "Australia", role: "all-rounder", battingPosition: "middle-order", battingStyle: "right-hand", bowlingStyle: "right-arm off spin" },
  { name: "Mitchell Marsh", team: "Australia", role: "all-rounder", battingPosition: "middle-order", battingStyle: "right-hand", bowlingStyle: "right-arm medium" },
  { name: "Alex Carey", team: "Australia", role: "wicket-keeper", battingPosition: "middle-order", battingStyle: "left-hand", bowlingStyle: null },
  { name: "Pat Cummins", team: "Australia", role: "bowler", battingPosition: "lower-order", battingStyle: "right-hand", bowlingStyle: "right-arm fast" },
  { name: "Mitchell Starc", team: "Australia", role: "bowler", battingPosition: "lower-order", battingStyle: "left-hand", bowlingStyle: "left-arm fast" },
  { name: "Josh Hazlewood", team: "Australia", role: "bowler", battingPosition: "tailender", battingStyle: "right-hand", bowlingStyle: "right-arm fast-medium" },
  { name: "Adam Zampa", team: "Australia", role: "bowler", battingPosition: "tailender", battingStyle: "right-hand", bowlingStyle: "right-arm leg spin" },
];

export async function seedDemoPlayers() {
  for (const player of demoPlayers) {
    await Player.updateOne(
      {
        name: player.name,
        team: player.team,
      },
      {
        $set: player,
      },
      {
        upsert: true,
      }
    );
  }

  console.log("Demo player roster is ready.");
}

export async function getTeamPlayers(team: string) {
  return Player.find({ team }).sort({ name: 1 }).lean();
}





export async function createInningsDetails(
  battingTeam: string,
  bowlingTeam: string,
  openingBowlerName: string,
): Promise<IInningsDetails> {
  // Fetch all 11 players from both teams.
  const battingPlayers = await Player.find({
    team: battingTeam,
  }).lean();

  const bowlingPlayers = await Player.find({
    team: bowlingTeam,
  }).lean();

  if (battingPlayers.length !== 11) {
    throw new Error(
      `Expected 11 players for ${battingTeam}, found ${battingPlayers.length}.`,
    );
  }

  if (bowlingPlayers.length !== 11) {
    throw new Error(
      `Expected 11 players for ${bowlingTeam}, found ${bowlingPlayers.length}.`,
    );
  }

  // Arrange the batting team by preferred batting position.
  const battingOrder: Record<string, number> = {
    opener: 1,
    "top-order": 2,
    "middle-order": 3,
    "lower-order": 4,
    tailender: 5,
  };

  battingPlayers.sort((a, b) => {
    return (
      (battingOrder[a.battingPosition] ?? 99) -
        (battingOrder[b.battingPosition] ?? 99) ||
      a.name.localeCompare(b.name)
    );
  });

  // Find eligible bowlers in the bowling team.
  const eligibleBowlers = bowlingPlayers.filter(
    (player) =>
      player.role === "bowler" ||
      player.role === "all-rounder",
  );

  if (eligibleBowlers.length === 0) {
    throw new Error(
      `No eligible bowlers found for ${bowlingTeam}.`,
    );
  }

  const openingBowler = eligibleBowlers.find(
    (player) => player.name === openingBowlerName,
  );

  if (!openingBowler) {
    throw new Error(
      `Opening bowler ${openingBowlerName} not found.`,
    );
  }

  // Convert player documents into the playing XI format.
  const battingPlayingXI = battingPlayers.map((player) => ({
    playerId: player._id,
    name: player.name,
    role: player.role,
    battingPosition: player.battingPosition,
  }));

  const bowlingPlayingXI = bowlingPlayers.map((player) => ({
    playerId: player._id,
    name: player.name,
    role: player.role,
    battingPosition: player.battingPosition,
  }));

  return {
    battingTeam,
    bowlingTeam,

    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,

    playingXI: battingPlayingXI,
    bowlingPlayingXI,

    batters: battingPlayers.map((player) => ({
      playerId: player._id,
      name: player.name,
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      dismissal: null,
    })),

    bowlers: eligibleBowlers.map((player) => ({
      playerId: player._id,
      name: player.name,
      legalBalls: 0,
      runsConceded: 0,
      wickets: 0,
    })),

    striker: battingPlayers[0]._id,
    nonStriker: battingPlayers[1]._id,
    currentBowler: openingBowler._id,
    nextBatterIndex: 2,
  };
}



