import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Mood = "great" | "good" | "okay" | "low" | "rough";

export interface Entry {
  id: string;
  journal: string;
  title: string;
  body: string;
  mood: Mood | null;
  /** Ids of pictures in the file system. */
  photos: string[];
  bookmarked: boolean;
  at: number;
}

export interface JournalBook {
  id: string;
  name: string;
  color: string;
}

interface JournalState {
  journals: JournalBook[];
  entries: Entry[];
  add: (entry: Partial<Entry>) => string;
  patch: (id: string, change: Partial<Entry>) => void;
  remove: (id: string) => void;
}

export const BOOK_COLORS = ["#7d6bff", "#ff6b8b", "#ff9f0a", "#34c759", "#0a84ff", "#a2845e"];

export const useJournal = create<JournalState>()(
  persist(
    (set) => ({
      journals: [
        { id: "journal", name: "Journal", color: "#7d6bff" },
        { id: "travel", name: "Travel", color: "#0a84ff" },
      ],
      entries: [
        {
          id: "first",
          journal: "journal",
          title: "A place for small things",
          body: "Write a line or two about today. Add a photo from your Pictures folder and how you felt, and it all stays in this browser.",
          mood: "good",
          photos: [],
          bookmarked: false,
          at: Date.now() - 86_400_000,
        },
      ] as Entry[],
      add: (entry) => {
        const id = crypto.randomUUID();
        set((s) => ({
          entries: [
            {
              journal: s.journals[0]?.id ?? "journal",
              title: "",
              body: "",
              mood: null,
              photos: [],
              bookmarked: false,
              at: Date.now(),
              ...entry,
              id,
            },
            ...s.entries,
          ],
        }));
        return id;
      },
      patch: (id, change) => set((s) => ({ entries: s.entries.map((e) => (e.id === id ? { ...e, ...change } : e)) })),
      remove: (id) => set((s) => ({ entries: s.entries.filter((e) => e.id !== id) })),
    }),
    { name: "journal" },
  ),
);

const dayKey = (t: number) => new Date(t).toDateString();

/** Days in a row with an entry, counting back from today (or from yesterday if today has none yet). */
export function streak(times: number[], now = Date.now()) {
  const days = new Set(times.map(dayKey));
  const cursor = new Date(now);
  if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days.has(cursor.toDateString())) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

export const wordCount = (entries: Pick<Entry, "title" | "body">[]) =>
  entries.reduce((sum, e) => sum + (`${e.title} ${e.body}`.match(/\S+/g)?.length ?? 0), 0);
