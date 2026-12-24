/** Reads due dates the way people type them: "tomorrow 5pm", "friday 09:30", "in 20 minutes". */

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_MS = 86_400_000;

export interface When {
  date: Date;
  /** False when only a day was given. */
  timed: boolean;
}

export function parseWhen(input: string, now = new Date()): When | null {
  let text = input.trim().toLowerCase();
  if (!text) return null;

  const relative = /^in\s+(\d+)\s*(minutes?|mins?|m|hours?|h|days?|d)$/.exec(text);
  if (relative) {
    const n = Number(relative[1]);
    const unit = relative[2]?.[0];
    if (unit === "d") return { date: new Date(now.getTime() + n * DAY_MS), timed: false };
    return { date: new Date(now.getTime() + n * (unit === "h" ? 3_600_000 : 60_000)), timed: true };
  }

  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let dayGiven = true;
  const weekday = DAYS.findIndex((d) => new RegExp(`\\b(${d}|${d.slice(0, 3)})\\b`).test(text));
  if (/\btomorrow\b/.test(text)) date.setDate(date.getDate() + 1);
  else if (weekday >= 0) date.setDate(date.getDate() + ((weekday - now.getDay() + 7) % 7 || 7));
  else dayGiven = /\b(today|tonight)\b/.test(text);

  const tonight = /\btonight\b/.test(text);
  text = text
    .replace(/\b(today|tonight|tomorrow|at|on|next)\b/g, " ")
    .replace(new RegExp(`\\b(${DAYS.map((d) => `${d}|${d.slice(0, 3)}`).join("|")})\\b`, "g"), " ")
    .trim();

  const clock = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(text);
  if (text && !clock) return null;
  if (!clock) {
    if (!dayGiven) return null;
    if (tonight) date.setHours(20);
    return { date, timed: tonight };
  }
  let hour = Number(clock[1]);
  const minute = Number(clock[2] ?? 0);
  if (clock[3] === "pm" && hour < 12) hour += 12;
  if (clock[3] === "am" && hour === 12) hour = 0;
  // A bare number with no day ("5") is too vague to be a time.
  if (hour > 23 || minute > 59 || (!dayGiven && !clock[2] && !clock[3])) return null;
  date.setHours(hour, minute);
  if (!dayGiven && date <= now) date.setDate(date.getDate() + 1);
  return { date, timed: true };
}
