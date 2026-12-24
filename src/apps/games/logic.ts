/** Rules of the bundled games, kept free of React so they can be tested. */

// ---------- Slide: a 4×4 merging puzzle ----------

export type Grid = number[];
export type Direction = "left" | "right" | "up" | "down";
const N = 4;

/** The cell indexes of each line, in the order tiles travel for a direction. */
function lines(direction: Direction): number[][] {
  return Array.from({ length: N }, (_, line) =>
    Array.from({ length: N }, (_, i) => {
      const along = direction === "right" || direction === "down" ? N - 1 - i : i;
      return direction === "left" || direction === "right" ? line * N + along : along * N + line;
    }),
  );
}

/** Slides every tile and merges equal neighbours once. `moved` is false when nothing could move. */
export function slide(grid: Grid, direction: Direction) {
  const next = [...grid];
  let gained = 0;
  for (const cells of lines(direction)) {
    const tiles = cells.map((c) => grid[c] ?? 0).filter(Boolean);
    const merged: number[] = [];
    for (let i = 0; i < tiles.length; i++) {
      const value = tiles[i] ?? 0;
      if (value === tiles[i + 1]) {
        merged.push(value * 2);
        gained += value * 2;
        i++;
      } else merged.push(value);
    }
    cells.forEach((c, i) => {
      next[c] = merged[i] ?? 0;
    });
  }
  return { grid: next, gained, moved: next.some((v, i) => v !== grid[i]) };
}

export function spawn(grid: Grid, random = Math.random): Grid {
  const empty = grid.flatMap((v, i) => (v ? [] : [i]));
  const at = empty[Math.floor(random() * empty.length)];
  if (at === undefined) return grid;
  const next = [...grid];
  next[at] = random() < 0.9 ? 2 : 4;
  return next;
}

export const newGrid = (random = Math.random) => spawn(spawn(Array(N * N).fill(0), random), random);
export const isStuck = (grid: Grid) => (["left", "right", "up", "down"] as const).every((d) => !slide(grid, d).moved);

// ---------- Mines ----------

export interface Cell {
  mine: boolean;
  open: boolean;
  flag: boolean;
  near: number;
}
export interface Field {
  w: number;
  h: number;
  mines: number;
  cells: Cell[];
}

export const neighbours = (f: Pick<Field, "w" | "h">, i: number) => {
  const x = i % f.w;
  const y = Math.floor(i / f.w);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const [nx, ny] = [x + dx, y + dy];
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < f.w && ny < f.h) out.push(ny * f.w + nx);
    }
  return out;
};

export const emptyField = (w: number, h: number, mines: number): Field => ({
  w,
  h,
  mines,
  cells: Array.from({ length: w * h }, () => ({ mine: false, open: false, flag: false, near: 0 })),
});

/** Lays the mines after the first click, so it and its neighbours are always safe. */
export function layMines(field: Field, first: number, random = Math.random): Field {
  const safe = new Set([first, ...neighbours(field, first)]);
  const spots = field.cells.map((_, i) => i).filter((i) => !safe.has(i));
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [spots[i], spots[j]] = [spots[j] ?? 0, spots[i] ?? 0];
  }
  const mined = new Set(spots.slice(0, field.mines));
  return {
    ...field,
    cells: field.cells.map((c, i) => ({
      ...c,
      mine: mined.has(i),
      near: neighbours(field, i).filter((n) => mined.has(n)).length,
    })),
  };
}

/** Opens a cell; an empty one opens everything around it, as far as it reaches. */
export function reveal(field: Field, at: number): Field {
  const cells = field.cells.map((c) => ({ ...c }));
  const queue = [at];
  while (queue.length) {
    const i = queue.pop() ?? 0;
    const cell = cells[i];
    if (!cell || cell.open || cell.flag) continue;
    cell.open = true;
    if (!cell.mine && cell.near === 0) queue.push(...neighbours(field, i));
  }
  return { ...field, cells };
}

export const isCleared = (f: Field) => f.cells.every((c) => c.mine || c.open);
export const isBlown = (f: Field) => f.cells.some((c) => c.mine && c.open);

// ---------- Snake ----------

export interface SnakeState {
  size: number;
  body: [number, number][];
  heading: Direction;
  food: [number, number];
  over: boolean;
}

const STEP: Record<Direction, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const OPPOSITE: Record<Direction, Direction> = { left: "right", right: "left", up: "down", down: "up" };

function placeFood(size: number, body: [number, number][], random: () => number): [number, number] {
  const free: [number, number][] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) if (!body.some(([bx, by]) => bx === x && by === y)) free.push([x, y]);
  return free[Math.floor(random() * free.length)] ?? [0, 0];
}

export function newSnake(size = 17, random = Math.random): SnakeState {
  const mid = Math.floor(size / 2);
  const body: [number, number][] = [
    [mid, mid],
    [mid - 1, mid],
    [mid - 2, mid],
  ];
  return { size, body, heading: "right", food: placeFood(size, body, random), over: false };
}

/** One step forward. Turning straight back is ignored. */
export function stepSnake(s: SnakeState, turn: Direction | null, random = Math.random): SnakeState {
  if (s.over) return s;
  const heading = turn && turn !== OPPOSITE[s.heading] ? turn : s.heading;
  const [dx, dy] = STEP[heading];
  const [hx, hy] = s.body[0] ?? [0, 0];
  const head: [number, number] = [hx + dx, hy + dy];
  const ate = head[0] === s.food[0] && head[1] === s.food[1];
  // The tail moves out of the way unless the snake grows.
  const rest = ate ? s.body : s.body.slice(0, -1);
  const hit =
    head[0] < 0 ||
    head[1] < 0 ||
    head[0] >= s.size ||
    head[1] >= s.size ||
    rest.some(([x, y]) => x === head[0] && y === head[1]);
  if (hit) return { ...s, heading, over: true };
  const body: [number, number][] = [head, ...rest];
  return { ...s, heading, body, food: ate ? placeFood(s.size, body, random) : s.food };
}
