import { Calendar, CalendarClock, Check, Flag, Inbox, Info, List, Plus } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { AppProps } from "../../os/apps";
import { confirm } from "../../os/dialogs";
import { useSystem } from "../../os/system";
import { useCommand } from "../../os/windows";
import { isOverdue, isToday, LIST_COLORS, patchReminder, type Reminder, useReminders } from "./store";

type Smart = "today" | "scheduled" | "all" | "flagged" | "completed";
const SMART: { id: Smart; label: string; color: string; icon: ReactNode; match: (r: Reminder) => boolean }[] = [
  { id: "today", label: "Today", color: "#0a84ff", icon: <Calendar size={14} />, match: (r) => !r.done && isToday(r) },
  {
    id: "scheduled",
    label: "Scheduled",
    color: "#ff3b30",
    icon: <CalendarClock size={14} />,
    match: (r) => !r.done && r.due !== "",
  },
  { id: "all", label: "All", color: "#5b5b60", icon: <Inbox size={14} />, match: (r) => !r.done },
  { id: "flagged", label: "Flagged", color: "#ff9f0a", icon: <Flag size={14} />, match: (r) => !r.done && r.flagged },
  { id: "completed", label: "Completed", color: "#8e8e93", icon: <Check size={14} />, match: (r) => r.done },
];

const dueLabel = (due: string) => {
  if (!due) return "";
  const date = new Date(due.includes("T") ? due : `${due}T00:00`);
  const day = date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return due.includes("T")
    ? `${day}, ${date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
    : day;
};

function Row({ item, color, focus }: { item: Reminder; color: string; focus: boolean }) {
  const [details, setDetails] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const lists = useReminders((s) => s.lists);
  useEffect(() => {
    if (focus) field.current?.focus();
  }, [focus]);
  const overdue = !item.done && isOverdue(item);
  return (
    <li className="group flex gap-3 border-line border-b py-2 pr-2">
      {/* biome-ignore lint/a11y/useSemanticElements: Reminders' round completion button acts as a checkbox */}
      <button
        type="button"
        role="checkbox"
        aria-checked={item.done}
        aria-label={`Complete ${item.title || "reminder"}`}
        className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px]"
        style={{ borderColor: item.done ? color : "var(--muted)", background: item.done ? color : undefined }}
        // Completing waits a beat before the row leaves the list, as in Reminders.
        onClick={() => patchReminder(item.id, { done: !item.done })}
      >
        {item.done && <span className="size-2 rounded-full bg-white" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          {item.priority > 0 && (
            <span className="font-bold" style={{ color }}>
              {"!".repeat(item.priority)}
            </span>
          )}
          <input
            ref={field}
            aria-label="Title"
            className={`min-w-0 flex-1 bg-transparent text-[13px] outline-none ${item.done ? "text-muted" : ""}`}
            value={item.title}
            placeholder="New Reminder"
            onChange={(e) => patchReminder(item.id, { title: e.target.value })}
            onBlur={() => {
              if (!item.title.trim() && !item.notes)
                useReminders.setState((s) => ({ items: s.items.filter((r) => r.id !== item.id) }));
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          {item.flagged && <Flag size={13} className="shrink-0 fill-[#ff9f0a] text-[#ff9f0a]" />}
          <button
            type="button"
            aria-label="Show details"
            className="invisible shrink-0 text-accent group-hover:visible"
            onClick={() => setDetails(!details)}
          >
            <Info size={15} />
          </button>
        </div>
        {item.notes && !details && <p className="truncate text-[12px] text-muted">{item.notes}</p>}
        {item.due && !details && (
          <p className={`text-[12px] ${overdue ? "text-red-500" : "text-muted"}`}>{dueLabel(item.due)}</p>
        )}
        {details && (
          <div className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 rounded-[10px] bg-hover p-3 text-[12px]">
            <span className="text-muted">Notes</span>
            <input
              aria-label="Notes"
              className="field h-6"
              value={item.notes}
              onChange={(e) => patchReminder(item.id, { notes: e.target.value })}
            />
            <span className="text-muted">Date</span>
            <input
              type="datetime-local"
              aria-label="Due"
              className="field h-6"
              value={item.due.includes("T") ? item.due : item.due ? `${item.due}T09:00` : ""}
              onChange={(e) => patchReminder(item.id, { due: e.target.value, alerted: false })}
            />
            <span className="text-muted">Priority</span>
            <select
              aria-label="Priority"
              className="popup"
              value={item.priority}
              onChange={(e) => patchReminder(item.id, { priority: Number(e.target.value) as Reminder["priority"] })}
            >
              {["None", "Low", "Medium", "High"].map((p, i) => (
                <option key={p} value={i}>
                  {p}
                </option>
              ))}
            </select>
            <span className="text-muted">List</span>
            <select
              aria-label="List"
              className="popup"
              value={item.listId}
              onChange={(e) => patchReminder(item.id, { listId: e.target.value })}
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <span className="text-muted">Flag</span>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="switch"
                checked={item.flagged}
                onChange={(e) => patchReminder(item.id, { flagged: e.target.checked })}
              />
            </label>
          </div>
        )}
      </div>
    </li>
  );
}

export default function Reminders({ win }: AppProps) {
  const { lists, items } = useReminders();
  const [view, setView] = useState<string>("today");
  const [showCompleted, setShowCompleted] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const openContextMenu = useSystem((s) => s.openContextMenu);

  const smart = SMART.find((s) => s.id === view);
  const list = lists.find((l) => l.id === view);
  const colorOf = (r: Reminder) => lists.find((l) => l.id === r.listId)?.color ?? "#0a84ff";
  const shown = items
    .filter((r) => (smart ? smart.match(r) : r.listId === view && (showCompleted || !r.done || r.id === focusId)))
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) || (a.due || "~").localeCompare(b.due || "~") || a.createdAt - b.createdAt,
    );
  const doneCount = list ? items.filter((r) => r.listId === list.id && r.done).length : 0;
  const color = smart?.color ?? list?.color ?? "#0a84ff";

  const add = () => {
    const listId = list?.id ?? lists[0]?.id ?? "reminders";
    const id = crypto.randomUUID();
    const day = new Date().toISOString().slice(0, 10);
    const reminder: Reminder = {
      id,
      title: "",
      notes: "",
      listId,
      done: false,
      flagged: view === "flagged",
      due: view === "today" || view === "scheduled" ? day : "",
      priority: 0,
      createdAt: Date.now(),
    };
    useReminders.setState((s) => ({ items: [...s.items, reminder] }));
    setFocusId(id);
  };
  const addList = () => {
    const id = crypto.randomUUID();
    useReminders.setState((s) => ({
      lists: [
        ...s.lists,
        { id, name: "New List", color: LIST_COLORS[s.lists.length % LIST_COLORS.length] ?? "#0a84ff" },
      ],
    }));
    setView(id);
    setRenaming(id);
  };
  const deleteList = async (id: string) => {
    const target = lists.find((l) => l.id === id);
    if (!target || lists.length < 2) return;
    const count = items.filter((r) => r.listId === id).length;
    if (
      !(await confirm(
        win.id,
        `Delete “${target.name}”?`,
        `This deletes ${count} reminders in this list.`,
        "Delete",
        true,
      ))
    )
      return;
    useReminders.setState((s) => ({
      lists: s.lists.filter((l) => l.id !== id),
      items: s.items.filter((r) => r.listId !== id),
    }));
    setView("today");
  };

  useCommand(win.id, (command) => {
    if (command === "new") add();
    if (command === "new-list") addList();
    if (command === "show-completed") setShowCompleted((v) => !v);
  });

  return (
    <div className="flex h-full bg-surface">
      <nav className="titlebar sidebar m-2 flex w-[230px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-[42px] pb-2">
          <div className="grid grid-cols-2 gap-1.5">
            {SMART.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={view === s.id}
                className={`flex flex-col gap-1 rounded-[10px] p-2 text-left shadow-[0_0_0_0.5px_var(--line)] ${view === s.id ? "bg-accent text-white" : "bg-surface/70"}`}
                onClick={() => setView(s.id)}
              >
                <span className="flex items-center justify-between">
                  <span
                    className="grid size-6 place-items-center rounded-full text-white"
                    style={{ background: view === s.id ? "rgb(255 255 255 / 0.3)" : s.color }}
                  >
                    {s.icon}
                  </span>
                  <b className="text-[17px]">{items.filter(s.match).length}</b>
                </span>
                <span className={`text-[12px] font-semibold ${view === s.id ? "" : "text-muted"}`}>{s.label}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-px">
            <h3 className="px-2 pb-0.5 font-semibold text-[11px] text-muted">My Lists</h3>
            {lists.map((l) =>
              renaming === l.id ? (
                <input
                  key={l.id}
                  // biome-ignore lint/a11y/noAutofocus: a new list starts in its name field
                  autoFocus
                  aria-label="List name"
                  className="field h-7"
                  defaultValue={l.name}
                  onFocus={(e) => e.target.select()}
                  onBlur={(e) => {
                    const name = e.target.value.trim() || l.name;
                    useReminders.setState((s) => ({ lists: s.lists.map((x) => (x.id === l.id ? { ...x, name } : x)) }));
                    setRenaming(null);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                />
              ) : (
                <button
                  key={l.id}
                  type="button"
                  className={`flex h-7 items-center gap-2 rounded-[9px] px-2 text-left ${view === l.id ? "bg-selected" : ""}`}
                  onClick={() => setView(l.id)}
                  onDoubleClick={() => setRenaming(l.id)}
                  onContextMenu={(e) =>
                    openContextMenu(e, [
                      { label: "Rename", onSelect: () => setRenaming(l.id) },
                      {
                        label: "Colour",
                        items: LIST_COLORS.map((c) => ({
                          label: c,
                          checked: l.color === c,
                          onSelect: () =>
                            useReminders.setState((s) => ({
                              lists: s.lists.map((x) => (x.id === l.id ? { ...x, color: c } : x)),
                            })),
                        })),
                      },
                      "sep",
                      { label: "Delete", disabled: lists.length < 2, onSelect: () => deleteList(l.id) },
                    ])
                  }
                >
                  <span
                    className="grid size-5 place-items-center rounded-full text-white"
                    style={{ background: l.color }}
                  >
                    <List size={11} />
                  </span>
                  <span className="flex-1 truncate">{l.name}</span>
                  <span className="text-muted text-xs">{items.filter((r) => r.listId === l.id && !r.done).length}</span>
                </button>
              ),
            )}
          </div>
          <button
            type="button"
            className="mt-auto flex items-center gap-1.5 px-2 text-[12px] text-muted hover:text-fg"
            onClick={addList}
          >
            <Plus size={14} /> Add List
          </button>
        </div>
      </nav>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="titlebar toolbar justify-end">
          <button type="button" aria-label="New Reminder" className="tool" onClick={add}>
            <Plus />
          </button>
        </div>
        <div className="flex items-baseline justify-between px-6">
          <h1 className="font-bold text-[28px]" style={{ color }}>
            {smart?.label ?? list?.name}
          </h1>
          <span className="font-bold text-[28px]" style={{ color }}>
            {shown.filter((r) => !r.done).length}
          </span>
        </div>
        {list && doneCount > 0 && (
          <p className="flex justify-between px-6 text-[12px] text-muted">
            {doneCount} Completed
            <button type="button" className="text-accent" onClick={() => setShowCompleted(!showCompleted)}>
              {showCompleted ? "Hide" : "Show"}
            </button>
          </p>
        )}
        <ul
          className="min-h-0 flex-1 overflow-y-auto pl-6"
          onDoubleClick={(e) => e.target === e.currentTarget && add()}
        >
          {shown.map((r) => (
            <Row key={r.id} item={r} color={colorOf(r)} focus={r.id === focusId} />
          ))}
          {shown.length === 0 && (
            <p className="mt-16 pr-6 text-center text-muted">
              {view === "completed" ? "No Completed Reminders" : "No Reminders"}
            </p>
          )}
        </ul>
      </main>
    </div>
  );
}
