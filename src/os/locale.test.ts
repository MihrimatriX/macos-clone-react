import { expect, test } from "bun:test";
import { localeFor, prefers24h, usesFahrenheit } from "./locale";

test("day-first regions get British English and their own clock", () => {
  expect(localeFor("tr-TR")).toBe("en-GB-u-hc-h23");
  expect(localeFor("de-DE")).toBe("en-GB-u-hc-h23");
  expect(localeFor("en-AU")).toBe("en-GB-u-hc-h12");
});

test("month-first regions get American English", () => {
  expect(localeFor("en-US")).toBe("en-US-u-hc-h12");
});

test("prefers24h follows the region", () => {
  expect(prefers24h("tr-TR")).toBe(true);
  expect(prefers24h("en-US")).toBe(false);
});

test("only a few regions use Fahrenheit", () => {
  expect(usesFahrenheit("en-US")).toBe(true);
  expect(usesFahrenheit("en-GB")).toBe(false);
  expect(usesFahrenheit("tr")).toBe(false);
});
