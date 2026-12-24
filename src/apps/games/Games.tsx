import { ChevronLeft, House, Library, Trophy } from "lucide-react";
import { useState } from "react";
import type { AppProps } from "../../os/apps";
import { LOCALE } from "../../os/locale";
import { useCommand, useWindows } from "../../os/windows";
import { Segmented } from "../../ui/Segmented";
import { MinesGame, SlideGame, SnakeGame } from "./play";
import { ACHIEVEMENTS, type GameId, useGames } from "./store";

const GAMES: Record<GameId, { name: string; genre: string; tagline: string; from: string; to: string }> = {
  slide: {
    name: "Slide",
    genre: "Puzzle",
    tagline: "Push tiles together and double your way up.",
    from: "#a08bff",
    to: "#5b3fd6",
  },
  mines: {
    name: "Mines",
    genre: "Logic",
    tagline: "Read the numbers, flag the danger, clear the meadow.",
    from: "#6fdc8c",
    to: "#1f9d57",
  },
  snake: {
    name: "Snake",
    genre: "Arcade",
    tagline: "Eat, grow, and mind your own tail.",
    from: "#ffc25a",
    to: "#f07c1d",
  },
};
const IDS = Object.keys(GAMES) as GameId[];

/** Cover art drawn from each game's own pieces. */
function Cover({ id }: { id: GameId }) {
  return (
    <svg viewBox="0 0 160 100" className="size-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`cover-${id}`} x2="1" y2="1">
          <stop stopColor={GAMES[id].from} />
          <stop offset="1" stopColor={GAMES[id].to} />
        </linearGradient>
      </defs>
      <rect width="160" height="100" fill={`url(#cover-${id})`} />
      {id === "slide" &&
        [
          [42, 22, 2],
          [84, 22, 4],
          [63, 58, 8],
          [105, 58, 16],
        ].map(([x, y, n]) => (
          <g key={n} transform={`rotate(-8 80 50) translate(${x} ${y})`}>
            <rect width="34" height="30" rx="8" fill="#fff" fillOpacity={0.35 + (n ?? 0) / 30} />
            <text x="17" y="21" textAnchor="middle" fontSize="15" fontWeight="700" fill="#4b35b0">
              {n}
            </text>
          </g>
        ))}
      {id === "mines" && (
        <>
          {[0, 1, 2, 3, 4].map((x) =>
            [0, 1, 2].map((y) => (
              <rect
                key={`${x}${y}`}
                x={22 + x * 24}
                y={16 + y * 24}
                width="21"
                height="21"
                rx="5"
                fill="#fff"
                fillOpacity={(x * 3 + y) % 4 ? 0.28 : 0.75}
              />
            )),
          )}
          <circle cx="104.5" cy="50.5" r="7" fill="#143d25" />
          <path d="M58 45v12M58 45l8 3-8 3" stroke="#ff453a" strokeWidth="2.5" fill="#ff453a" />
        </>
      )}
      {id === "snake" && (
        <>
          <path
            d="M20 74h44a12 12 0 0 0 0-24H54a12 12 0 0 1 0-24h52"
            fill="none"
            stroke="#fff"
            strokeWidth="13"
            strokeLinecap="round"
          />
          <circle cx="107" cy="23.5" r="2" fill="#8a3c00" />
          <circle cx="134" cy="26" r="7" fill="#ff453a" />
        </>
      )}
    </svg>
  );
}

const scoreText = (id: GameId, best: number | undefined) =>
  best === undefined ? "Not played yet" : `Best: ${best}${id === "mines" ? "s" : ""}`;

export default function Games({ win }: AppProps) {
  const [tab, setTab] = useState<"home" | "library" | "achievements">("home");
  const [playing, setPlaying] = useState<GameId | null>(null);
  const { best, plays, lastPlayed, earned } = useGames();
  const focused = useWindows((s) => s.focusedId === win.id);

  useCommand(win.id, (command) => {
    if (command === "home" || command === "library" || command === "achievements") {
      setPlaying(null);
      setTab(command);
    }
  });

  const hero = lastPlayed ?? "slide";
  const row = (id: GameId) => (
    <div key={id} className="group-row">
      <button type="button" className="flex items-center gap-3 text-left" onClick={() => setPlaying(id)}>
        <span className="h-12 w-[76px] overflow-hidden rounded-[10px]">
          <Cover id={id} />
        </span>
        <span>
          <b className="block font-semibold">{GAMES[id].name}</b>
          <span className="text-muted text-xs">
            {GAMES[id].genre} · {scoreText(id, best[id])}
          </span>
        </span>
      </button>
      <button type="button" className="btn font-semibold text-accent" onClick={() => setPlaying(id)}>
        Play
      </button>
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="titlebar toolbar justify-center pl-[84px]">
        {playing ? (
          <>
            <button type="button" aria-label="Back to Games" className="tool" onClick={() => setPlaying(null)}>
              <ChevronLeft />
            </button>
            <h1 className="flex-1 font-bold text-[15px]">{GAMES[playing].name}</h1>
          </>
        ) : (
          <>
            <span className="flex-1" />
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: "home", label: <House />, title: "Home" },
                { value: "library", label: <Library />, title: "Library" },
                { value: "achievements", label: <Trophy />, title: "Achievements" },
              ]}
            />
            <span className="flex-1 pr-[72px]" />
          </>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {playing === "slide" && <SlideGame />}
        {playing === "mines" && <MinesGame />}
        {playing === "snake" && <SnakeGame paused={!focused} />}
        {!playing && tab === "home" && (
          <div className="mx-auto flex max-w-[720px] flex-col gap-6 px-8 pb-8">
            <button
              type="button"
              className="relative h-56 overflow-hidden rounded-[26px] text-left text-white shadow-lg"
              onClick={() => setPlaying(hero)}
            >
              <span className="absolute inset-0">
                <Cover id={hero} />
              </span>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-5 pt-14">
                <span className="block text-xs opacity-85">{lastPlayed ? "Continue Playing" : "Start Here"}</span>
                <b className="block text-[26px] leading-tight">{GAMES[hero].name}</b>
                <span className="opacity-90">{GAMES[hero].tagline}</span>
              </span>
            </button>
            <section>
              <h2 className="pb-2 font-bold text-[17px]">On This Mac</h2>
              <div className="group-box">{IDS.map(row)}</div>
            </section>
          </div>
        )}
        {!playing && tab === "library" && (
          <div className="mx-auto grid max-w-[720px] grid-cols-3 gap-4 px-8 pb-8">
            {IDS.map((id) => (
              <button key={id} type="button" className="text-left" onClick={() => setPlaying(id)}>
                <span className="block aspect-[4/3] overflow-hidden rounded-[18px] shadow">
                  <Cover id={id} />
                </span>
                <b className="mt-2 block font-semibold">{GAMES[id].name}</b>
                <span className="text-muted text-xs">Played {plays[id] ?? 0} times</span>
              </button>
            ))}
          </div>
        )}
        {!playing && tab === "achievements" && (
          <div className="mx-auto max-w-[720px] px-8 pb-8">
            <p className="pb-3 text-muted">
              {Object.keys(earned).length} of {ACHIEVEMENTS.length} earned
            </p>
            <div className="group-box">
              {ACHIEVEMENTS.map((a) => (
                <div key={a.id} className={`group-row ${earned[a.id] ? "" : "opacity-50"}`}>
                  <span className="flex items-center gap-3">
                    <span
                      className="grid size-9 place-items-center rounded-full text-white"
                      style={{ background: earned[a.id] ? GAMES[a.game].to : "#8e8e93" }}
                    >
                      <Trophy size={16} />
                    </span>
                    <span>
                      <b className="block font-semibold">{a.name}</b>
                      <span className="text-muted text-xs">
                        {GAMES[a.game].name} · {a.detail}
                      </span>
                    </span>
                  </span>
                  {earned[a.id] && (
                    <span className="text-muted text-xs">
                      {new Date(earned[a.id] ?? 0).toLocaleDateString(LOCALE, { day: "numeric", month: "short" })}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
