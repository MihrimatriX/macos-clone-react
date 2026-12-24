import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { notify } from "./notify";

/** A countdown started from Spotlight or Control Center; it shows as a Live Activity in the menu bar. */
export interface Countdown {
  endsAt: number;
  total: number;
  label: string;
}

export const useCountdown = create<{ current: Countdown | null }>()(
  persist(() => ({ current: null as Countdown | null }), { name: "countdown" }),
);

export function startCountdown(minutes: number, label = "Timer") {
  const total = minutes * 60_000;
  useCountdown.setState({ current: { endsAt: Date.now() + total, total, label } });
}

export const stopCountdown = () => useCountdown.setState({ current: null });

/** "90", "1:30", "2h", "45s", "1h 15m" → minutes; null when it is not a duration. */
export function parseMinutes(input: string): number | null {
  const text = input.trim().toLowerCase();
  if (/^\d+([.,]\d+)?$/.test(text)) return Number(text.replace(",", ".")) || null;
  const clock = /^(\d+):([0-5]\d)$/.exec(text);
  if (clock) return Number(clock[1]) + Number(clock[2]) / 60 || null;
  if (!/^(\d+\s*(h|hours?|m|min|minutes?|s|sec|seconds?)\s*)+$/.test(text)) return null;
  let minutes = 0;
  for (const [, n, unit = ""] of text.matchAll(/(\d+)\s*([a-z]+)/g))
    minutes += Number(n) * (unit[0] === "h" ? 60 : unit[0] === "s" ? 1 / 60 : 1);
  return minutes || null;
}

export function formatLeft(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  const m = Math.floor((seconds % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(seconds % 60)}` : `${m}:${pad(seconds % 60)}`;
}

/** The time, refreshed on an interval while `active`. */
export function useNow(active: boolean, every = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [active, every]);
  return now;
}

/** Shell hook: notifies when the countdown ends, whatever is open. */
export function useCountdownAlert() {
  const current = useCountdown((s) => s.current);
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(
      () => {
        stopCountdown();
        notify("clock", current.label, "Your timer is done.");
      },
      Math.max(0, current.endsAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [current]);
}
