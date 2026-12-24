import { expect, test } from "bun:test";
import { streak, wordCount } from "./store";

const now = new Date(2026, 11, 24, 12).getTime();
const daysAgo = (n: number) => new Date(2026, 11, 24 - n, 9).getTime();

test("streak counts consecutive days back from today", () => {
  expect(streak([daysAgo(0), daysAgo(1), daysAgo(2), daysAgo(4)], now)).toBe(3);
});

test("streak survives until the end of a day without an entry", () => {
  expect(streak([daysAgo(1), daysAgo(2)], now)).toBe(2);
  expect(streak([daysAgo(2)], now)).toBe(0);
});

test("wordCount covers titles and bodies", () => {
  expect(wordCount([{ title: "Two words", body: "and three more" }])).toBe(5);
});
