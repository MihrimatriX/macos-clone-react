import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { notify } from "../../os/notify";
import { useSettings } from "../../os/settings";

export interface Alarm {
  id: string;
  time: string;
  label: string;
  on: boolean;
  /** The date it last rang, so it rings once a day. */
  rang?: string;
}

export const useClockApp = create<{ cities: string[]; alarms: Alarm[] }>()(
  persist(
    () => ({
      cities: ["Istanbul", "London", "New York", "Tokyo"],
      alarms: [{ id: "a1", time: "07:30", label: "Wake up", on: false }] as Alarm[],
    }),
    { name: "clock" },
  ),
);

function checkAlarms() {
  // A deleted Clock app rings no alarms.
  if (!useSettings.getState().installed.includes("clock")) return;
  const now = new Date();
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const day = now.toDateString();
  for (const a of useClockApp.getState().alarms) {
    if (!a.on || a.time !== hm || a.rang === day) continue;
    useClockApp.setState((s) => ({ alarms: s.alarms.map((x) => (x.id === a.id ? { ...x, rang: day } : x)) }));
    notify("clock", "Alarm", `${a.label || "Alarm"} · ${a.time}`);
  }
}

/** Shell hook: alarms ring while the Mac is on, whether or not Clock is open. */
export function useAlarms() {
  useEffect(() => {
    const timer = setInterval(checkAlarms, 10_000);
    return () => clearInterval(timer);
  }, []);
}
