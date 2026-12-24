import { expect, test } from "bun:test";
import { parseWhen } from "./when";

// Thursday
const now = new Date(2026, 11, 24, 14, 0);
const at = (input: string) => {
  const when = parseWhen(input, now);
  return when && [when.date.getDate(), when.date.getHours(), when.date.getMinutes(), when.timed];
};

test("parseWhen reads days and times", () => {
  expect(at("tomorrow 5pm")).toEqual([25, 17, 0, true]);
  expect(at("friday 09:30")).toEqual([25, 9, 30, true]);
  expect(at("today")).toEqual([24, 0, 0, false]);
  expect(at("in 20 minutes")).toEqual([24, 14, 20, true]);
});

test("a time that has passed means tomorrow", () => {
  expect(at("09:00")).toEqual([25, 9, 0, true]);
  expect(at("18:30")).toEqual([24, 18, 30, true]);
});

test("parseWhen rejects what it cannot read", () => {
  expect(parseWhen("whenever", now)).toBeNull();
  expect(parseWhen("5", now)).toBeNull();
  expect(parseWhen("", now)).toBeNull();
});
