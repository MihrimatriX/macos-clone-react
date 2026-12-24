import { ChevronLeft, Minus, Plus, Search } from "lucide-react";
import { motion } from "motion/react";
import { type DragEvent, type MouseEvent, useState } from "react";
import { type ControlSize, type ControlSlot, DEFAULT_CONTROLS, useSettings } from "../os/settings";
import { useSystem } from "../os/system";
import type { MenuItem } from "../ui/Menu";
import { CONTROL_CATEGORIES, CONTROLS, type ControlDef, getControl, statusHook, toggleExtra } from "./controls";

const SPAN: Record<ControlSize, string> = {
  "1x1": "col-span-1 rounded-full",
  "2x1": "col-span-2 rounded-full",
  "2x2": "col-span-2 row-span-2 rounded-[30px]",
  "4x1": "col-span-4 rounded-[30px]",
};
const SIZE_NAMES: Record<ControlSize, string> = {
  "1x1": "Small",
  "2x1": "Medium",
  "2x2": "Large",
  "4x1": "Wide",
};
const DRAG_TYPE = "application/x-control";

const setSlots = (controls: ControlSlot[]) => useSettings.getState().set({ controls });
const removeSlot = (id: string) => setSlots(useSettings.getState().controls.filter((c) => c.id !== id));

/** Puts a control before another one (or last), adding it first if it is new. */
function placeControl(id: string, before: string | null) {
  if (id === before) return;
  const { controls } = useSettings.getState();
  const control = getControl(id);
  const slot = controls.find((c) => c.id === id) ?? { id, size: control?.sizes[0] ?? "1x1" };
  const rest = controls.filter((c) => c.id !== id);
  const at = before ? rest.findIndex((c) => c.id === before) : -1;
  setSlots(at < 0 ? [...rest, slot] : [...rest.slice(0, at), slot, ...rest.slice(at)]);
}

/** The round button inside a module, and the whole module at the small size. */
function Glyph({ control, on, big }: { control: ControlDef; on: boolean; big: boolean }) {
  const { icon } = statusHook(control)();
  const Icon = icon ?? control.icon;
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full transition-colors ${big ? "size-full" : "size-[38px]"} ${
        on ? "text-white" : big ? "" : "bg-black/[0.08] dark:bg-white/[0.12]"
      }`}
      style={on ? { background: control.tint ?? "var(--accent)" } : undefined}
    >
      <Icon size={big ? 23 : 18} strokeWidth={2} />
    </span>
  );
}

function Module({ slot, editing, onDetail }: { slot: ControlSlot; editing: boolean; onDetail: (id: string) => void }) {
  const control = getControl(slot.id) as ControlDef;
  const { on, detail } = statusHook(control)();
  const extras = useSettings((s) => s.menuExtras);
  const { openContextMenu, closeOverlay } = useSystem.getState();

  const press = () => {
    if (!control.run) return control.Detail && onDetail(control.id);
    // Close first: some controls open another overlay in its place.
    if (control.opens) closeOverlay();
    control.run();
  };
  const menu = (e: MouseEvent) => {
    const items: MenuItem[] = [
      ...(control.sizes.length > 1
        ? [
            ...control.sizes.map((size) => ({
              label: SIZE_NAMES[size],
              checked: slot.size === size,
              icon: null,
              onSelect: () =>
                setSlots(useSettings.getState().controls.map((c) => (c.id === slot.id ? { ...c, size } : c))),
            })),
            "sep" as const,
          ]
        : []),
      {
        label: extras.includes(control.id) ? "Remove from Menu Bar" : "Add to Menu Bar",
        onSelect: () => toggleExtra(control.id),
      },
      { label: "Remove Control", onSelect: () => removeSlot(control.id) },
    ];
    openContextMenu(e, items);
  };
  const drag = {
    draggable: editing,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(DRAG_TYPE, control.id);
      e.dataTransfer.effectAllowed = "move";
    },
    // Dropped outside Control Center: taken out.
    onDragEnd: (e: DragEvent) => e.dataTransfer.dropEffect === "none" && removeSlot(control.id),
    onDragOver: (e: DragEvent) => e.dataTransfer.types.includes(DRAG_TYPE) && e.preventDefault(),
    onDrop: (e: DragEvent) => {
      e.stopPropagation();
      e.preventDefault();
      placeControl(e.dataTransfer.getData(DRAG_TYPE), control.id);
    },
  };

  return (
    <motion.div
      layout
      transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
      className={`relative ${SPAN[slot.size]}`}
      onContextMenu={menu}
    >
      <div {...drag} className="control-module size-full overflow-hidden rounded-[inherit]">
        <div className="size-full" inert={editing}>
          {control.Body ? (
            <control.Body size={slot.size} />
          ) : slot.size === "1x1" ? (
            <button
              type="button"
              aria-label={control.name}
              aria-pressed={on}
              title={control.name}
              className="size-full"
              onClick={press}
            >
              <Glyph control={control} on={on} big />
            </button>
          ) : (
            <div className="flex size-full items-center gap-2.5 pr-3 pl-[13px]">
              <button type="button" aria-label={control.name} aria-pressed={on} onClick={press}>
                <Glyph control={control} on={on} big={false} />
              </button>
              <button
                type="button"
                aria-label={control.Detail ? `${control.name} options` : control.name}
                className="min-w-0 flex-1 text-left leading-tight"
                onClick={() => (control.Detail ? onDetail(control.id) : press())}
              >
                <b className="block truncate font-semibold text-xs">{control.name}</b>
                <span className="block truncate text-[11px] text-muted">{detail ?? (on ? "On" : "Off")}</span>
              </button>
            </div>
          )}
        </div>
      </div>
      {editing && (
        <button
          type="button"
          aria-label={`Remove ${control.name}`}
          className="absolute -top-1 -left-1 z-10 grid size-5 place-items-center rounded-full bg-zinc-200 text-black shadow"
          onClick={() => removeSlot(control.id)}
        >
          <Minus size={12} strokeWidth={3} />
        </button>
      )}
    </motion.div>
  );
}

/** The controls gallery beside Control Center while it is being edited. */
function Gallery({ onDone }: { onDone: () => void }) {
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const used = useSettings((s) => s.controls);
  const shown = CONTROLS.filter(
    (c) => (!category || c.category === category) && c.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <motion.section
      aria-label="Controls gallery"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
      className="glass-thick fixed top-10 right-[332px] z-[2001] flex h-[470px] w-[480px] overflow-hidden rounded-[28px]"
    >
      <nav className="flex w-[160px] shrink-0 flex-col gap-0.5 p-3">
        <label className="search-field mb-2">
          <Search size={13} className="shrink-0" />
          <input
            aria-label="Search controls"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {[null, ...CONTROL_CATEGORIES].map((c) => (
          <button
            key={c ?? "all"}
            type="button"
            aria-pressed={category === c}
            className={`rounded-[9px] px-2 py-1 text-left ${category === c ? "bg-selected font-medium" : "hover:bg-hover"}`}
            onClick={() => setCategory(c)}
          >
            {c ?? "All Controls"}
          </button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col border-line border-l">
        <div className="grid min-h-0 flex-1 grid-cols-3 content-start gap-3 overflow-y-auto p-4">
          {shown.map((c) => {
            const added = used.some((u) => u.id === c.id);
            return (
              <button
                key={c.id}
                type="button"
                draggable={!added}
                disabled={added}
                className="group flex flex-col items-center gap-1.5 text-center text-[11px] leading-tight disabled:opacity-40"
                onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, c.id)}
                onClick={() => placeControl(c.id, null)}
              >
                <span className="relative grid size-[58px] place-items-center rounded-full bg-black/[0.07] dark:bg-white/[0.12]">
                  <c.icon size={22} />
                  {!added && (
                    <span className="absolute -top-0.5 -left-0.5 grid size-[18px] place-items-center rounded-full bg-[#30c552] text-white opacity-0 group-hover:opacity-100">
                      <Plus size={11} strokeWidth={3} />
                    </span>
                  )}
                </span>
                {c.name}
              </button>
            );
          })}
        </div>
        <footer className="flex justify-end gap-2 border-line border-t p-3">
          <button type="button" className="btn" onClick={() => setSlots(DEFAULT_CONTROLS)}>
            Reset
          </button>
          <button type="button" className="btn-primary" onClick={onDone}>
            Done
          </button>
        </footer>
      </div>
    </motion.section>
  );
}

function Center() {
  const slots = useSettings((s) => s.controls);
  const [editing, setEditing] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const Detail = detail ? getControl(detail)?.Detail : undefined;

  if (Detail)
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="glass-thick fixed top-10 right-3 z-[2001] w-[300px] origin-top-right rounded-[24px] p-2"
      >
        <button
          type="button"
          className="flex items-center gap-0.5 rounded-full px-1 py-0.5 text-muted text-xs hover:text-fg"
          onClick={() => setDetail(null)}
        >
          <ChevronLeft size={14} /> Control Center
        </button>
        <Detail />
      </motion.div>
    );

  return (
    <>
      {editing && <Gallery onDone={() => setEditing(false)} />}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
        className="fixed top-10 right-3 z-[2001] flex w-[304px] origin-top-right flex-col items-center gap-3"
        onDragOver={(e) => e.dataTransfer.types.includes(DRAG_TYPE) && e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          placeControl(e.dataTransfer.getData(DRAG_TYPE), null);
        }}
      >
        <div className="grid w-full auto-rows-[67px] grid-cols-4 gap-3 [grid-auto-flow:dense]">
          {slots
            .filter((slot) => getControl(slot.id))
            .map((slot) => (
              <Module key={slot.id} slot={slot} editing={editing} onDetail={setDetail} />
            ))}
        </div>
        {!editing && (
          <button
            type="button"
            className="control-module rounded-full px-4 py-1.5 font-medium text-xs"
            onClick={() => setEditing(true)}
          >
            Edit Controls
          </button>
        )}
      </motion.div>
    </>
  );
}

/** Tahoe's Control Center: modules of glass floating straight over the desktop, with no panel behind them. */
export function ControlCenter() {
  const open = useSystem((s) => s.overlay === "control");
  const close = useSystem((s) => s.closeOverlay);
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-x-0 top-8 bottom-0 z-[2000]" onMouseDown={close} />
      <Center />
    </>
  );
}
