import { create } from "zustand";
import { persist } from "zustand/middleware";
import { notify } from "../../os/notify";

export type GameId = "slide" | "mines" | "snake";

export interface Achievement {
  id: string;
  game: GameId;
  name: string;
  detail: string;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "slide-256", game: "slide", name: "Warming Up", detail: "Make a 256 tile" },
  { id: "slide-1024", game: "slide", name: "Four Digits", detail: "Make a 1024 tile" },
  { id: "slide-2048", game: "slide", name: "All the Way", detail: "Make a 2048 tile" },
  { id: "mines-win", game: "mines", name: "Clean Sweep", detail: "Clear a field" },
  { id: "mines-fast", game: "mines", name: "Light Feet", detail: "Clear a field in under a minute" },
  { id: "snake-10", game: "snake", name: "Hungry", detail: "Eat 10 apples in one run" },
  { id: "snake-30", game: "snake", name: "Endless Noodle", detail: "Eat 30 apples in one run" },
];

interface GamesState {
  /** Best results: points for Slide and Snake, seconds for Mines (lower is better). */
  best: Partial<Record<GameId, number>>;
  plays: Partial<Record<GameId, number>>;
  lastPlayed: GameId | null;
  /** Achievement ids with the time they were earned. */
  earned: Record<string, number>;
}

export const useGames = create<GamesState>()(
  persist(() => ({ best: {}, plays: {}, lastPlayed: null, earned: {} }) as GamesState, { name: "games" }),
);

export const recordPlay = (game: GameId) =>
  useGames.setState((s) => ({ lastPlayed: game, plays: { ...s.plays, [game]: (s.plays[game] ?? 0) + 1 } }));

export function recordScore(game: GameId, score: number, lowerWins = false) {
  const best = useGames.getState().best[game];
  if (best !== undefined && (lowerWins ? best <= score : best >= score)) return;
  useGames.setState((s) => ({ best: { ...s.best, [game]: score } }));
}

export function earn(id: string) {
  const achievement = ACHIEVEMENTS.find((a) => a.id === id);
  if (!achievement || useGames.getState().earned[id]) return;
  useGames.setState((s) => ({ earned: { ...s.earned, [id]: Date.now() } }));
  notify("games", `Achievement: ${achievement.name}`, achievement.detail);
}
