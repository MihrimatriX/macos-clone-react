import { Bomb, Flag, RotateCcw } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import {
  type Direction,
  emptyField,
  isBlown,
  isCleared,
  isStuck,
  layMines,
  newGrid,
  newSnake,
  reveal,
  slide,
  spawn,
  stepSnake,
} from "./logic";
import { earn, recordPlay, recordScore, useGames } from "./store";

const ARROWS: Record<string, Direction> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  a: "left",
  d: "right",
  w: "up",
  s: "down",
};

/** Score line, the board, and a "play again" veil when the game ends. */
function Table({
  stats,
  over,
  hint,
  onRestart,
  onKeyDown,
  children,
}: {
  stats: [string, string | number][];
  over: string | null;
  hint: string;
  onRestart: () => void;
  onKeyDown?: (e: KeyboardEvent) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div
      ref={ref}
      role="application"
      aria-label="Game board"
      tabIndex={-1}
      className="flex h-full flex-col items-center justify-center gap-4 pb-6 outline-none"
      onKeyDown={onKeyDown}
    >
      <div className="flex items-center gap-2">
        {stats.map(([label, value]) => (
          <span key={label} className="group-box min-w-20 px-3 py-1.5 text-center">
            <span className="block text-[10px] text-muted uppercase tracking-wide">{label}</span>
            <b className="text-[17px] tabular-nums">{value}</b>
          </span>
        ))}
        <button type="button" aria-label="New game" className="tool" onClick={onRestart}>
          <RotateCcw />
        </button>
      </div>
      <div className="relative">
        {children}
        {over && (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 rounded-[20px] bg-black/45 text-white backdrop-blur-sm">
            <b className="text-[22px]">{over}</b>
            <button type="button" className="btn-primary" onClick={onRestart}>
              Play Again
            </button>
          </div>
        )}
      </div>
      <p className="text-muted text-xs">{hint}</p>
    </div>
  );
}

const TILE_COLORS = [
  "#e8e4ff",
  "#cfc6ff",
  "#b3a5ff",
  "#9684ff",
  "#7d6bff",
  "#6a4ff0",
  "#b04fe0",
  "#e0509f",
  "#ff6b6b",
  "#ff9f0a",
  "#ffc600",
];

export function SlideGame() {
  const [grid, setGrid] = useState(newGrid);
  const [score, setScore] = useState(0);
  const best = useGames((s) => s.best.slide ?? 0);
  useEffect(() => {
    recordPlay("slide");
  }, []);

  const move = (direction: Direction) => {
    const turn = slide(grid, direction);
    if (!turn.moved) return;
    const total = score + turn.gained;
    const top = Math.max(...turn.grid);
    for (const goal of [256, 1024, 2048]) if (top >= goal) earn(`slide-${goal}`);
    setGrid(spawn(turn.grid));
    setScore(total);
    recordScore("slide", total);
  };
  return (
    <Table
      stats={[
        ["Score", score],
        ["Best", Math.max(best, score)],
      ]}
      over={isStuck(grid) ? "No moves left" : null}
      hint="Arrow keys slide the tiles. Equal tiles merge."
      onRestart={() => {
        setGrid(newGrid());
        setScore(0);
      }}
      onKeyDown={(e) => {
        const direction = ARROWS[e.key];
        if (!direction) return;
        e.preventDefault();
        move(direction);
      }}
    >
      <div className="grid grid-cols-4 gap-2 rounded-[20px] bg-[#7d6bff]/20 p-2.5">
        {grid.map((value, i) => {
          const level = value ? Math.log2(value) - 1 : 0;
          return (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: a board cell is its position
              key={i}
              className="grid size-[72px] place-items-center rounded-[14px] font-bold text-[24px] transition-colors duration-100"
              style={{
                background: value ? TILE_COLORS[Math.min(level, TILE_COLORS.length - 1)] : "rgb(127 127 127 / 0.14)",
                color: level > 2 ? "#fff" : "#3b2f80",
              }}
            >
              {value || ""}
            </span>
          );
        })}
      </div>
    </Table>
  );
}

const NEAR_COLORS = ["", "#0a84ff", "#28a745", "#ff453a", "#7d4ce6", "#c25b12", "#0fa3a3", "#444", "#888"];

export function MinesGame() {
  const fresh = () => emptyField(12, 10, 16);
  const [field, setField] = useState(fresh);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const best = useGames((s) => s.best.mines);
  const blown = isBlown(field);
  const cleared = startedAt !== null && !blown && isCleared(field);
  const running = startedAt !== null && !blown && !cleared;
  useEffect(() => {
    recordPlay("mines");
  }, []);
  useEffect(() => {
    if (!running || startedAt === null) return;
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250);
    return () => clearInterval(timer);
  }, [running, startedAt]);

  const open = (i: number) => {
    if (blown || cleared || field.cells[i]?.flag) return;
    const next = reveal(startedAt === null ? layMines(field, i) : field, i);
    const began = startedAt ?? Date.now();
    if (startedAt === null) setStartedAt(began);
    setField(next);
    if (!isBlown(next) && isCleared(next)) {
      const time = Math.max(1, Math.round((Date.now() - began) / 1000));
      setSeconds(time);
      recordScore("mines", time, true);
      earn("mines-win");
      if (time < 60) earn("mines-fast");
    }
  };
  const flag = (i: number) => {
    if (blown || cleared) return;
    setField((f) => ({ ...f, cells: f.cells.map((c, k) => (k === i && !c.open ? { ...c, flag: !c.flag } : c)) }));
  };
  return (
    <Table
      stats={[
        ["Mines", field.mines - field.cells.filter((c) => c.flag).length],
        ["Time", seconds],
        ["Best", best === undefined ? "–" : `${best}s`],
      ]}
      over={blown ? "Boom!" : cleared ? `Cleared in ${seconds}s` : null}
      hint="Click to open, right-click to flag. Numbers count the mines around a cell."
      onRestart={() => {
        setField(fresh());
        setStartedAt(null);
        setSeconds(0);
      }}
    >
      <div className="grid grid-cols-12 gap-[3px] rounded-[20px] bg-[#34c759]/15 p-2.5">
        {field.cells.map((cell, i) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a board cell is its position
            key={i}
            type="button"
            aria-label={`Row ${Math.floor(i / field.w) + 1}, column ${(i % field.w) + 1}`}
            className={`grid size-[30px] place-items-center rounded-[8px] font-bold text-[14px] ${
              cell.open
                ? cell.mine
                  ? "bg-[#ff453a] text-white"
                  : "bg-surface"
                : "bg-[#34c759]/45 hover:bg-[#34c759]/60"
            }`}
            style={{ color: cell.open && !cell.mine ? NEAR_COLORS[cell.near] : undefined }}
            onClick={() => open(i)}
            onContextMenu={(e) => {
              e.preventDefault();
              flag(i);
            }}
          >
            {(cell.open || blown) && cell.mine ? (
              <Bomb size={15} />
            ) : cell.flag ? (
              <Flag size={14} fill="#ff9f0a" className="text-[#ff9f0a]" />
            ) : cell.open && cell.near ? (
              cell.near
            ) : null}
          </button>
        ))}
      </div>
    </Table>
  );
}

export function SnakeGame({ paused }: { paused: boolean }) {
  const [state, setState] = useState(() => newSnake());
  const [started, setStarted] = useState(false);
  // Turns wait here until the next step, so two quick presses both count.
  const turns = useRef<Direction[]>([]);
  const best = useGames((s) => s.best.snake ?? 0);
  const eaten = state.body.length - 3;
  useEffect(() => {
    recordPlay("snake");
  }, []);
  useEffect(() => {
    if (!started || paused || state.over) return;
    const timer = setInterval(
      () => setState((s) => stepSnake(s, turns.current.shift() ?? null)),
      Math.max(70, 150 - eaten * 3),
    );
    return () => clearInterval(timer);
  }, [started, paused, state.over, eaten]);
  useEffect(() => {
    if (!eaten) return;
    recordScore("snake", eaten);
    if (eaten >= 10) earn("snake-10");
    if (eaten >= 30) earn("snake-30");
  }, [eaten]);
  const cell = 100 / state.size;
  return (
    <Table
      stats={[
        ["Apples", eaten],
        ["Best", Math.max(best, eaten)],
      ]}
      over={state.over ? "Game over" : null}
      hint={started ? "Arrow keys steer." : "Press an arrow key to start."}
      onRestart={() => {
        turns.current = [];
        setState(newSnake());
        setStarted(false);
      }}
      onKeyDown={(e) => {
        const direction = ARROWS[e.key];
        if (!direction) return;
        e.preventDefault();
        if (turns.current.length < 2) turns.current.push(direction);
        setStarted(true);
      }}
    >
      <svg viewBox="0 0 100 100" className="size-[340px] rounded-[20px] bg-[#ff9f0a]/15" role="img" aria-label="Snake">
        {state.body.map(([x, y], i) => (
          <rect
            key={`${x}-${y}`}
            x={x * cell + 0.35}
            y={y * cell + 0.35}
            width={cell - 0.7}
            height={cell - 0.7}
            rx={cell * 0.32}
            fill={i === 0 ? "#e07b00" : "#ff9f0a"}
          />
        ))}
        <circle cx={(state.food[0] + 0.5) * cell} cy={(state.food[1] + 0.5) * cell} r={cell * 0.38} fill="#ff453a" />
      </svg>
    </Table>
  );
}
