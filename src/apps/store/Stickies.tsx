import { Plus, X } from "lucide-react";
import { useRef } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppProps } from "../../os/apps";
import { useSystem } from "../../os/system";
import { useCommand } from "../../os/windows";

/** Stickies: coloured notes you can drag around the board and type into. */

const COLORS: Record<string, [string, string]> = {
  Yellow: ["#fff59d", "#f5e66a"],
  Blue: ["#b3e5fc", "#8fd3f4"],
  Green: ["#c8f7c5", "#a5e8a0"],
  Pink: ["#ffcdd2", "#f7a9b1"],
  Purple: ["#e1bee7", "#cf9fd8"],
  Gray: ["#eeeeee", "#d9d9d9"],
};

interface Sticky {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  text: string;
  z: number;
}

const useStickies = create<{ notes: Sticky[] }>()(
  persist(
    () => ({
      notes: [
        {
          id: "s1",
          x: 24,
          y: 64,
          w: 200,
          h: 170,
          color: "Yellow",
          text: "Welcome to Stickies!\n\nDrag a note by its top bar. Right-click for colours.",
          z: 1,
        },
        {
          id: "s2",
          x: 250,
          y: 90,
          w: 180,
          h: 140,
          color: "Blue",
          text: "Ideas:\n• Try Stage Manager\n• Install Weather",
          z: 2,
        },
      ] as Sticky[],
    }),
    { name: "stickies" },
  ),
);

const patch = (id: string, change: Partial<Sticky>) =>
  useStickies.setState((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...change } : n)) }));
const raise = (id: string) =>
  useStickies.setState((s) => {
    const top = Math.max(0, ...s.notes.map((n) => n.z));
    return { notes: s.notes.map((n) => (n.id === id ? { ...n, z: top + 1 } : n)) };
  });

export default function Stickies({ win }: AppProps) {
  const notes = useStickies((s) => s.notes);
  const openContextMenu = useSystem((s) => s.openContextMenu);
  const drag = useRef<{ id: string; dx: number; dy: number; resize: boolean } | null>(null);

  const add = () => {
    const id = crypto.randomUUID();
    const n = notes.length;
    useStickies.setState((s) => ({
      notes: [
        ...s.notes,
        {
          id,
          x: 30 + (n % 5) * 30,
          y: 70 + (n % 5) * 30,
          w: 200,
          h: 160,
          color: "Yellow",
          text: "",
          z: Math.max(0, ...s.notes.map((x) => x.z)) + 1,
        },
      ],
    }));
  };
  useCommand(win.id, (command) => command === "new" && add());

  return (
    <div
      className="relative h-full overflow-hidden bg-[repeating-linear-gradient(45deg,transparent_0,transparent_10px,rgb(0_0_0/0.02)_10px,rgb(0_0_0/0.02)_20px)] bg-surface"
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (d.resize) {
          const note = notes.find((n) => n.id === d.id);
          if (note)
            patch(d.id, {
              w: Math.max(140, e.clientX - box.left - note.x),
              h: Math.max(90, e.clientY - box.top - note.y),
            });
        } else
          patch(d.id, { x: Math.max(0, e.clientX - box.left - d.dx), y: Math.max(48, e.clientY - box.top - d.dy) });
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
    >
      <div className="titlebar absolute inset-x-0 top-0 flex h-[52px] items-center justify-end px-3">
        <button type="button" aria-label="New Note" className="tool" onClick={add}>
          <Plus />
        </button>
      </div>
      {notes.map((n) => {
        const [bg, bar] = COLORS[n.color] ?? COLORS.Yellow ?? ["#fff59d", "#f5e66a"];
        return (
          <section
            key={n.id}
            aria-label="Sticky note"
            className="absolute flex flex-col shadow-[0_6px_16px_rgb(0_0_0/0.18)]"
            style={{ left: n.x, top: n.y, width: n.w, height: n.h, background: bg, zIndex: n.z }}
            onPointerDown={() => raise(n.id)}
            onContextMenu={(e) =>
              openContextMenu(
                e,
                Object.keys(COLORS).map((color) => ({
                  label: color,
                  checked: n.color === color,
                  onSelect: () => patch(n.id, { color }),
                })),
              )
            }
          >
            <div
              className="group flex h-4 shrink-0 cursor-grab items-center px-1 active:cursor-grabbing"
              style={{ background: bar }}
              onPointerDown={(e) => {
                const r = e.currentTarget.parentElement?.getBoundingClientRect();
                drag.current = {
                  id: n.id,
                  dx: e.clientX - (r?.left ?? 0),
                  dy: e.clientY - (r?.top ?? 0),
                  resize: false,
                };
              }}
            >
              <button
                type="button"
                aria-label="Delete note"
                className="invisible text-black/50 group-hover:visible"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => useStickies.setState((s) => ({ notes: s.notes.filter((x) => x.id !== n.id) }))}
              >
                <X size={11} />
              </button>
            </div>
            <textarea
              aria-label="Note text"
              className="flex-1 resize-none bg-transparent p-2 font-[Noteworthy,Marker_Felt,var(--font-sans)] text-[13px] text-black/85 outline-none"
              value={n.text}
              onChange={(e) => patch(n.id, { text: e.target.value })}
            />
            <span
              aria-hidden="true"
              className="absolute right-0 bottom-0 size-3 cursor-nwse-resize"
              onPointerDown={(e) => {
                e.stopPropagation();
                drag.current = { id: n.id, dx: 0, dy: 0, resize: true };
              }}
            />
          </section>
        );
      })}
    </div>
  );
}
