import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { notify } from "../../os/notify";

export interface Reminder {
  id: string;
  title: string;
  notes: string;
  listId: string;
  done: boolean;
  flagged: boolean;
  /** Local "YYYY-MM-DDTHH:mm", or "" for none. */
  due: string;
  priority: 0 | 1 | 2 | 3;
  createdAt: number;
  /** The due notification has been shown. */
  alerted?: boolean;
}

export interface ReminderList {
  id: string;
  name: string;
  color: string;
}

export const LIST_COLORS = ["#0a84ff", "#ff3b30", "#ff9f0a", "#ffd60a", "#34c759", "#bf5af2", "#a2845e"];

interface State {
  lists: ReminderList[];
  items: Reminder[];
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const useReminders = create<State>()(
  persist(
    () => ({
      lists: [
        { id: "reminders", name: "Reminders", color: "#0a84ff" },
        { id: "groceries", name: "Groceries", color: "#34c759" },
      ],
      items: [
        {
          id: crypto.randomUUID(),
          title: "Try the App Store",
          notes: "Install Clock or Weather",
          listId: "reminders",
          done: false,
          flagged: true,
          due: `${today()}T18:00`,
          priority: 0,
          createdAt: Date.now(),
        },
        {
          id: crypto.randomUUID(),
          title: "Oat milk",
          notes: "",
          listId: "groceries",
          done: false,
          flagged: false,
          due: "",
          priority: 0,
          createdAt: Date.now(),
        },
      ] as Reminder[],
    }),
    { name: "reminders" },
  ),
);

export const patchReminder = (id: string, patch: Partial<Reminder>) =>
  useReminders.setState((s) => ({ items: s.items.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

export const isToday = (r: Reminder) => r.due !== "" && r.due.slice(0, 10) <= today();
export const isOverdue = (r: Reminder) => r.due !== "" && new Date(r.due).getTime() < Date.now();

/** Shell hook: alerts when a reminder with a time falls due, even with Reminders closed. */
export function useReminderAlerts() {
  useEffect(() => {
    const check = () => {
      for (const r of useReminders.getState().items) {
        if (r.done || r.alerted || !r.due.includes("T") || !isOverdue(r)) continue;
        patchReminder(r.id, { alerted: true });
        notify("reminders", r.title, r.notes || "Reminder");
      }
    };
    check();
    const timer = setInterval(check, 15_000);
    return () => clearInterval(timer);
  }, []);
}
