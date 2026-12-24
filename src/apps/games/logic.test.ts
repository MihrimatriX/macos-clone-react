import { expect, test } from "bun:test";
import { emptyField, isBlown, isCleared, isStuck, layMines, newSnake, reveal, slide, stepSnake } from "./logic";

test("slide merges each pair once, towards the edge", () => {
  const row = [2, 2, 2, 2, ...Array(12).fill(0)];
  expect(slide(row, "left").grid.slice(0, 4)).toEqual([4, 4, 0, 0]);
  expect(slide([2, 2, 4, 0, ...Array(12).fill(0)], "right").grid.slice(0, 4)).toEqual([0, 0, 4, 4]);
  expect(slide(row, "left").gained).toBe(8);
  expect(slide([4, 0, 0, 0, 4, ...Array(11).fill(0)], "up").grid[0]).toBe(8);
});

test("isStuck only when no direction moves", () => {
  expect(isStuck([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2])).toBe(true);
  expect(isStuck([2, 2, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2])).toBe(false);
});

test("the first cell opened in Mines is never a mine and opens an area", () => {
  for (let i = 0; i < 20; i++) {
    const field = reveal(layMines(emptyField(9, 9, 10), 40), 40);
    expect(isBlown(field)).toBe(false);
    expect(field.cells.filter((c) => c.mine)).toHaveLength(10);
    expect(field.cells.filter((c) => c.open).length).toBeGreaterThan(8);
  }
});

test("Mines is cleared once only mines are left", () => {
  const field = layMines(emptyField(9, 9, 10), 0);
  const all = { ...field, cells: field.cells.map((c) => ({ ...c, open: !c.mine })) };
  expect(isCleared(all)).toBe(true);
  expect(isCleared(field)).toBe(false);
});

test("the snake grows when it eats, ignores U-turns and dies at the wall", () => {
  const start = { ...newSnake(9), food: [5, 4] as [number, number] };
  const fed = stepSnake(start, null);
  expect(fed.body).toHaveLength(4);
  expect(stepSnake(start, "left").heading).toBe("right");
  let s = { ...start, food: [0, 0] as [number, number] };
  for (let i = 0; i < 10; i++) s = stepSnake(s, null);
  expect(s.over).toBe(true);
});
