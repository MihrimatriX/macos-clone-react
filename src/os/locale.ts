/*
 * The interface is English, so dates are written in English too, but in the order and clock the visitor's
 * region uses: "Thu 24 Dec 03:53" in Turkey, "Thu, Dec 24 3:53 AM" in the US.
 */

/** Whether a language's region reads times on a 24-hour clock. */
export const prefers24h = (language: string) =>
  new Intl.DateTimeFormat(language, { hour: "numeric" }).resolvedOptions().hour12 === false;

export function localeFor(language: string) {
  const parts = new Intl.DateTimeFormat(language, { day: "numeric", month: "numeric" }).formatToParts(new Date());
  const monthFirst = parts.find((p) => p.type === "day" || p.type === "month")?.type === "month";
  return `${monthFirst ? "en-US" : "en-GB"}-u-hc-${prefers24h(language) ? "h23" : "h12"}`;
}

/** Whether a language's region measures temperature in Fahrenheit. */
export const usesFahrenheit = (language: string) =>
  ["US", "BS", "BZ", "KY", "LR", "PW"].includes(new Intl.Locale(language).maximize().region ?? "");

/** The system's locale: unlike navigator.language it follows the region of the machine, not just the UI language. */
const language = new Intl.DateTimeFormat().resolvedOptions().locale;

export const LOCALE = localeFor(language);
export const DEFAULT_24H = prefers24h(language);
export const FAHRENHEIT = usesFahrenheit(language);

/** Hours read "04:12" on a 24-hour clock but "4:12 AM" on a 12-hour one. */
export const hourStyle = (h24: boolean) => (h24 ? "2-digit" : "numeric");

/** The time of day, as lists and notifications show it. */
export const timeOf = (when: Date | number) =>
  new Date(when).toLocaleTimeString(LOCALE, { hour: hourStyle(DEFAULT_24H), minute: "2-digit" });
