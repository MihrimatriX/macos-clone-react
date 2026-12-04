import { beforeEach, expect, test } from "bun:test";
import { copyNodes, moveNodes, newFolder, pasteInto, renameNode, trashNodes, useClipboard } from "./fileops";
import { children, DESKTOP, findChild, HOME, mimeOf, TRASH, useFs } from "./fs";
import { seedNodes } from "./seed";
import { useUndo } from "./undo";

beforeEach(() => {
  useFs.setState({ nodes: seedNodes(mimeOf) });
  useUndo.setState({ past: [], future: [] });
  useClipboard.set([]);
});
const fs = () => useFs.getState();
const undo = () => useUndo.getState().undo();
const redo = () => useUndo.getState().redo();
const docs = () => findChild(fs().nodes, HOME, "Documents")?.id ?? "";
const haiku = () => findChild(fs().nodes, docs(), "Haiku.txt")?.id ?? "";

test("a move can be undone and redone", () => {
  const id = haiku();
  moveNodes([id], DESKTOP);
  expect(fs().nodes[id]?.parentId).toBe(DESKTOP);
  expect(useUndo.getState().past.at(-1)?.label).toBe("Move of “Haiku.txt”");
  undo();
  expect(fs().nodes[id]?.parentId).toBe(docs());
  redo();
  expect(fs().nodes[id]?.parentId).toBe(DESKTOP);
});

test("undoing Move to Trash puts the item back under its old name", () => {
  const id = haiku();
  trashNodes([id]);
  expect(fs().nodes[id]?.parentId).toBe(TRASH);
  undo();
  expect(fs().nodes[id]).toMatchObject({ parentId: docs(), name: "Haiku.txt", origin: undefined });
});

test("rename and new folder are undoable", () => {
  const id = haiku();
  renameNode(id, "Poem.txt");
  expect(fs().nodes[id]?.name).toBe("Poem.txt");
  undo();
  expect(fs().nodes[id]?.name).toBe("Haiku.txt");

  const folder = newFolder(DESKTOP) ?? "";
  expect(fs().nodes[folder]?.name).toBe("untitled folder");
  undo();
  expect(fs().nodes[folder]).toBeUndefined();
  redo();
  expect(findChild(fs().nodes, DESKTOP, "untitled folder")).toBeDefined();
});

test("copies avoid name clashes and undo removes them", () => {
  const [copy] = copyNodes([haiku()], docs());
  expect(fs().nodes[copy ?? ""]?.name).toBe("Haiku 2.txt");
  undo();
  expect(fs().nodes[copy ?? ""]).toBeUndefined();
});

test("paste copies, and Move Item Here moves the clipboard", () => {
  const id = haiku();
  useClipboard.set([id]);
  const [pasted] = pasteInto(DESKTOP, false);
  expect(fs().nodes[pasted ?? ""]?.parentId).toBe(DESKTOP);
  expect(fs().nodes[id]?.parentId).toBe(docs());

  pasteInto(HOME, true);
  expect(fs().nodes[id]?.parentId).toBe(HOME);
  expect(useClipboard.get().ids).toEqual([]);
});

test("a failed move is reported and leaves nothing to undo", () => {
  const projects = findChild(fs().nodes, docs(), "Projects")?.id ?? "";
  const before = children(fs().nodes, projects).length;
  moveNodes([docs()], projects);
  expect(fs().nodes[docs()]?.parentId).toBe(HOME);
  expect(children(fs().nodes, projects)).toHaveLength(before);
  expect(useUndo.getState().past).toHaveLength(0);
});
