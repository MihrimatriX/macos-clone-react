import { confirm } from "./dialogs";
import { children, type FsNode, TRASH, uniqueName, useFs } from "./fs";
import { notify } from "./notify";
import { actionName, record } from "./undo";

/*
 * Undoable Finder operations shared by Finder windows, the Desktop and drag and drop. Each one performs the
 * change, reports failures as a notification, and pushes a single undo entry for the whole batch.
 */

const fs = () => useFs.getState();

/** Runs a file operation, reporting failures (name clashes, invalid moves) as a notification. */
export function attempt<T>(action: () => T): T | undefined {
  try {
    return action();
  } catch (err) {
    notify("finder", "The operation can’t be completed", (err as Error).message);
    return undefined;
  }
}

/** attempt() for operations that return nothing: true when the change went through. */
export function succeeded(action: () => void) {
  try {
    action();
    return true;
  } catch (err) {
    notify("finder", "The operation can’t be completed", (err as Error).message);
    return false;
  }
}

interface Placement {
  id: string;
  parentId: string;
  name: string;
}

const placementOf = (node: FsNode): Placement => ({ id: node.id, parentId: node.parentId ?? "", name: node.name });

function place(p: Placement) {
  const node = fs().nodes[p.id];
  if (!node) return;
  const name =
    node.parentId === p.parentId && node.name === p.name ? p.name : uniqueName(fs().nodes, p.parentId, p.name);
  succeeded(() => fs().move(p.id, p.parentId, name));
}

/** Moves nodes into a folder. Moving to the Trash goes through trashNodes so Put Back keeps working. */
export function moveNodes(ids: string[], parentId: string) {
  if (parentId === TRASH) return trashNodes(ids);
  const before = ids.map((id) => fs().nodes[id]).filter((n): n is FsNode => !!n && n.parentId !== parentId);
  const moved = before.filter((n) => succeeded(() => fs().move(n.id, parentId)));
  if (!moved.length) return;
  const after = moved
    .map((n) => fs().nodes[n.id])
    .filter((n): n is FsNode => !!n)
    .map(placementOf);
  record({
    label: actionName(
      "Move",
      moved.map((n) => n.name),
    ),
    undo: () =>
      moved.forEach((n) => {
        place(placementOf(n));
      }),
    redo: () => after.forEach(place),
  });
}

export function trashNodes(ids: string[]) {
  const before = ids.map((id) => fs().nodes[id]).filter((n): n is FsNode => !!n && n.parentId !== TRASH);
  const trashed = before.filter((n) => succeeded(() => fs().trash(n.id)));
  if (!trashed.length) return;
  record({
    label: actionName(
      "Move",
      trashed.map((n) => n.name),
    ),
    undo: () =>
      trashed.forEach((n) => {
        place(placementOf(n));
        const node = fs().nodes[n.id];
        if (node) useFs.setState((s) => ({ nodes: { ...s.nodes, [n.id]: { ...node, origin: undefined } } }));
      }),
    redo: () =>
      trashed.forEach((n) => {
        succeeded(() => fs().trash(n.id));
      }),
  });
}

/** Empties the Trash after asking, as a sheet on `winId` or over the whole screen. */
export async function confirmEmptyTrash(winId: string | null) {
  const count = children(fs().nodes, TRASH).length;
  if (!count) return;
  const sure = await confirm(
    winId,
    `Are you sure you want to permanently erase the ${count === 1 ? "item" : `${count} items`} in the Trash?`,
    "You can’t undo this action.",
    "Empty Trash",
    true,
  );
  if (sure) fs().emptyTrash();
}

export function renameNode(id: string, name: string) {
  const old = fs().nodes[id]?.name;
  if (!old || old === name) return;
  if (!succeeded(() => fs().rename(id, name))) return;
  record({
    label: "Rename",
    undo: () => succeeded(() => fs().rename(id, old)),
    redo: () => succeeded(() => fs().rename(id, name)),
  });
}

/** Copies nodes into a folder, picking "name 2"-style names on clashes. Returns the new ids. */
export function copyNodes(ids: string[], parentId: string, verb = "Copy") {
  const sources = ids.map((id) => fs().nodes[id]).filter((n): n is FsNode => !!n);
  let created = sources
    .map((n) => attempt(() => fs().copy(n.id, parentId, uniqueName(fs().nodes, parentId, n.name))))
    .filter((id): id is string => !!id);
  if (!created.length) return [];
  record({
    label: actionName(
      verb,
      sources.map((n) => n.name),
    ),
    undo: () =>
      created.forEach((id) => {
        succeeded(() => fs().remove(id));
      }),
    redo: () => {
      created = sources
        .map((n) => attempt(() => fs().copy(n.id, parentId, uniqueName(fs().nodes, parentId, n.name))))
        .filter((id): id is string => !!id);
    },
  });
  return created;
}

export function duplicateNodes(ids: string[]) {
  const parent = ids[0] ? fs().nodes[ids[0]]?.parentId : null;
  return parent ? copyNodes(ids, parent, "Duplicate") : [];
}

export function newFolder(parentId: string, name = "untitled folder") {
  const id = attempt(() => fs().create(parentId, uniqueName(fs().nodes, parentId, name), "dir"));
  if (!id) return undefined;
  let current = id;
  record({
    label: "New Folder",
    undo: () => succeeded(() => fs().remove(current)),
    redo: () => {
      current = fs().create(parentId, uniqueName(fs().nodes, parentId, name), "dir");
    },
  });
  return id;
}

/** Places copies of the clipboard here (⌘V), or moves the originals (⌥⌘V). */
export function pasteInto(parentId: string, move: boolean) {
  const { ids } = useClipboard.get();
  const live = ids.filter((id) => fs().nodes[id]);
  if (!live.length) return [];
  if (move) {
    moveNodes(live, parentId);
    useClipboard.set([]);
    return live;
  }
  return copyNodes(live, parentId);
}

/** The Finder pasteboard: which nodes ⌘C last copied. Text copying uses the system clipboard instead. */
export const useClipboard = (() => {
  let ids: string[] = [];
  const listeners = new Set<() => void>();
  return {
    get: () => ({ ids }),
    set: (next: string[]) => {
      ids = next;
      for (const l of listeners) l();
      // Mirror the names to the system clipboard so pasting into a text field gives the file names.
      const names = next
        .map((id) => fs().nodes[id]?.name)
        .filter(Boolean)
        .join("\n");
      if (names) navigator.clipboard?.writeText(names).catch(() => undefined);
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
})();
