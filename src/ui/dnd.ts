import type { DragEvent } from "react";
import { copyNodes, moveNodes } from "../os/fileops";
import { TRASH, useFs } from "../os/fs";

/** File drag and drop shared by Finder, the Desktop and the Dock's Trash. */
const DRAG_TYPE = "application/x-vfs";

interface DragPayload {
  ids: string[];
  x: number;
  y: number;
}

export function startDrag(e: DragEvent, ids: string[]) {
  e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ ids, x: e.clientX, y: e.clientY }));
  e.dataTransfer.effectAllowed = "copyMove";
}

export const readDrag = (e: DragEvent): DragPayload | null => {
  const raw = e.dataTransfer.getData(DRAG_TYPE);
  return raw ? (JSON.parse(raw) as DragPayload) : null;
};

export function allowDrop(e: DragEvent) {
  if (e.dataTransfer.types.includes(DRAG_TYPE) || e.dataTransfer.types.includes("Files")) e.preventDefault();
}

export { attempt } from "../os/fileops";

/**
 * Moves dragged VFS nodes into a folder (or the Trash), or imports files dropped from the host OS.
 * Holding Option copies instead of moving, as in Finder. Either way the change is undoable.
 */
export async function dropInto(e: DragEvent, folderId: string): Promise<string[]> {
  e.preventDefault();
  e.stopPropagation();
  const fs = useFs.getState();
  const payload = readDrag(e);
  if (!payload) return Promise.all([...e.dataTransfer.files].map((file) => fs.importFile(folderId, file)));
  const outside = payload.ids.filter((id) => fs.nodes[id]?.parentId !== folderId);
  if (e.altKey && folderId !== TRASH) return copyNodes(payload.ids, folderId);
  moveNodes(outside, folderId);
  return payload.ids;
}
