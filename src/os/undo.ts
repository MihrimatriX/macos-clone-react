import { create } from "zustand";

/**
 * Finder's undo stack. Like NSUndoManager each entry knows how to undo and redo itself and carries the
 * action name the Edit menu shows ("Undo Move of 2 Items"). Text fields keep the browser's own undo.
 */
export interface UndoEntry {
  label: string;
  undo: () => void;
  redo: () => void;
}

interface UndoState {
  past: UndoEntry[];
  future: UndoEntry[];
  record: (entry: UndoEntry) => void;
  undo: () => void;
  redo: () => void;
}

const LIMIT = 50;

export const useUndo = create<UndoState>()((set, get) => ({
  past: [],
  future: [],
  record: (entry) => set((s) => ({ past: [...s.past.slice(-(LIMIT - 1)), entry], future: [] })),
  undo: () => {
    const entry = get().past.at(-1);
    if (!entry) return;
    set((s) => ({ past: s.past.slice(0, -1), future: [...s.future, entry] }));
    entry.undo();
  },
  redo: () => {
    const entry = get().future.at(-1);
    if (!entry) return;
    set((s) => ({ future: s.future.slice(0, -1), past: [...s.past, entry] }));
    entry.redo();
  },
}));

export const record = (entry: UndoEntry) => useUndo.getState().record(entry);

/** "Move of “Notes.txt”" for one item, "Move of 3 Items" for several. */
export const actionName = (verb: string, names: string[]) =>
  names.length === 1 ? `${verb} of “${names[0]}”` : `${verb} of ${names.length} Items`;
