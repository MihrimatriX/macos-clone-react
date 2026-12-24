import { expect, test } from "bun:test";
import { freshClips } from "./clipboard";
import { formatLeft, parseMinutes } from "./timer";

test("parseMinutes reads the ways people write durations", () => {
  expect(parseMinutes("5")).toBe(5);
  expect(parseMinutes("1:30")).toBe(1.5);
  expect(parseMinutes("45s")).toBe(0.75);
  expect(parseMinutes("1h 15m")).toBe(75);
  expect(parseMinutes("2 hours")).toBe(120);
  expect(parseMinutes("soon")).toBeNull();
  expect(parseMinutes("0")).toBeNull();
});

test("formatLeft shows hours only when needed", () => {
  expect(formatLeft(65_000)).toBe("1:05");
  expect(formatLeft(3_661_000)).toBe("1:01:01");
  expect(formatLeft(-5)).toBe("0:00");
});

test("freshClips drops items past the retention, and everything when it is off", () => {
  const clip = (at: number) => ({ id: String(at), text: "x", appId: "finder", at });
  const now = 10 * 3_600_000;
  expect(freshClips([clip(now - 1000), clip(0)], 8, now)).toHaveLength(1);
  expect(freshClips([clip(now)], 0, now)).toHaveLength(0);
});
