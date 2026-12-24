import { ChevronLeft, ChevronRight, PanelLeft, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AppProps } from "../../os/apps";
import { LOCALE } from "../../os/locale";
import { useCommand } from "../../os/windows";
import { Segmented } from "../../ui/Segmented";
import { EventSheet } from "./EventSheet";
import { CALENDARS, type CalEvent, type CalendarId, colorOf, durationOf, isoDate, useCalendar } from "./store";

type View = "day" | "week" | "month" | "year";

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Weeks start on Monday. */
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const HOUR_PX = 48;
const minutesOf = (time: string) => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
};
const monthGrid = (year: number, month: number) => {
  const first = mondayOf(new Date(year, month, 1));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
};

function EventChip({ event, onOpen }: { event: CalEvent; onOpen: (e: CalEvent) => void }) {
  return (
    <button
      type="button"
      className="flex w-full items-center gap-1 truncate rounded-[4px] px-1.5 py-px text-left text-[11px]"
      style={{ background: `color-mix(in srgb, ${colorOf(event)} ${event.allDay ? 70 : 16}%, transparent)` }}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(event);
      }}
    >
      {!event.allDay && <span className="h-2.5 w-[3px] shrink-0 rounded-full" style={{ background: colorOf(event) }} />}
      <span className={`truncate font-medium ${event.allDay ? "text-white" : ""}`}>{event.title}</span>
      {!event.allDay && <span className="ml-auto shrink-0 text-muted">{event.time}</span>}
    </button>
  );
}

/** A timed event as a block in the day or week grid, its height matching its length. */
function EventBlock({ event, onOpen }: { event: CalEvent; onOpen: (e: CalEvent) => void }) {
  const color = colorOf(event);
  return (
    <button
      type="button"
      className="absolute inset-x-0.5 overflow-hidden rounded-[5px] border-l-[3px] px-1.5 py-0.5 text-left text-[11px] leading-tight"
      style={{
        top: (minutesOf(event.time) / 60) * HOUR_PX,
        height: Math.max(18, (durationOf(event) / 60) * HOUR_PX - 2),
        borderColor: color,
        background: `color-mix(in srgb, ${color} 18%, var(--surface))`,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(event);
      }}
    >
      <b className="block truncate">{event.title}</b>
      <span className="block truncate text-muted">
        {event.time}
        {event.location ? ` · ${event.location}` : ""}
      </span>
    </button>
  );
}

/** Small month used by the sidebar and the year view. */
function MiniMonth({
  year,
  month,
  selected,
  marks,
  onPick,
  title = true,
}: {
  year: number;
  month: number;
  selected?: string;
  marks: Set<string>;
  onPick: (d: Date) => void;
  title?: boolean;
}) {
  const today = isoDate(new Date());
  return (
    <div className="text-[10px]">
      {title && (
        <p className="mb-1 px-1 font-semibold text-[12px] text-red-500">
          {new Date(year, month).toLocaleDateString(LOCALE, { month: "long" })}
        </p>
      )}
      <div className="grid grid-cols-7 text-center">
        {monthGrid(year, month)
          .slice(0, 7)
          .map((d) => (
            <span key={d.toISOString()} className="text-muted">
              {d.toLocaleDateString(LOCALE, { weekday: "narrow" })}
            </span>
          ))}
        {monthGrid(year, month).map((d) => {
          const iso = isoDate(d);
          const inMonth = d.getMonth() === month;
          return (
            <button
              key={iso}
              type="button"
              aria-label={d.toDateString()}
              className={`relative mx-auto grid size-5 place-items-center rounded-full tabular-nums ${
                iso === today
                  ? "bg-red-500 font-semibold text-white"
                  : iso === selected
                    ? "bg-selected font-semibold"
                    : inMonth
                      ? "hover:bg-hover"
                      : "text-muted/50"
              }`}
              onClick={() => onPick(d)}
            >
              {d.getDate()}
              {inMonth && marks.has(iso) && iso !== today && (
                <span className="absolute bottom-0 size-[3px] rounded-full bg-muted" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Calendar({ win }: AppProps) {
  const allEvents = useCalendar((s) => s.events);
  const hidden = useCalendar((s) => s.hidden);
  const [view, setView] = useState<View>("month");
  const [cursor, setCursor] = useState(() => new Date());
  const [editing, setEditing] = useState<CalEvent | null>(null);
  const [sidebar, setSidebar] = useState(true);
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(() => new Date());
  const timeline = useRef<HTMLDivElement>(null);
  const today = isoDate(now);
  const events = allEvents.filter((e) => !hidden.includes(e.calendar ?? "home"));
  const marks = new Set(events.map((e) => e.date));

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  // Day and week open scrolled to the working day, as in Calendar.
  // biome-ignore lint/correctness/useExhaustiveDependencies: on switching view only
  useEffect(() => {
    timeline.current?.scrollTo({ top: HOUR_PX * 7.5 });
  }, [view]);

  const days =
    view === "month"
      ? monthGrid(cursor.getFullYear(), cursor.getMonth())
      : view === "week"
        ? Array.from({ length: 7 }, (_, i) => addDays(mondayOf(cursor), i))
        : [cursor];
  const onDay = (date: Date) =>
    events.filter((e) => e.date === isoDate(date)).sort((a, b) => a.time.localeCompare(b.time));

  const step = (direction: number) =>
    setCursor(
      view === "year"
        ? new Date(cursor.getFullYear() + direction, cursor.getMonth(), 1)
        : view === "month"
          ? new Date(cursor.getFullYear(), cursor.getMonth() + direction, 1)
          : addDays(cursor, (view === "week" ? 7 : 1) * direction),
    );
  const newEvent = (date: string, time = "09:00") =>
    setEditing({ id: crypto.randomUUID(), title: "", date, time, remind: 15, notified: false, duration: 60 });
  const openDay = (d: Date) => {
    setCursor(d);
    setView("day");
  };

  useCommand(win.id, (command) => {
    if (command === "new-event") newEvent(isoDate(cursor));
    if (command.startsWith("view-")) setView(command.slice(5) as View);
    if (command === "today") setCursor(new Date());
    if (command === "previous") step(-1);
    if (command === "next") step(1);
    if (command === "sidebar") setSidebar((v) => !v);
  });

  const heading =
    view === "year" ? (
      <b>{cursor.getFullYear()}</b>
    ) : view === "day" ? (
      <>
        <b>{cursor.toLocaleDateString(LOCALE, { day: "numeric", month: "long" })}</b> {cursor.getFullYear()}
        <span className="ml-2 text-[15px] text-muted">{cursor.toLocaleDateString(LOCALE, { weekday: "long" })}</span>
      </>
    ) : (
      <>
        <b>{cursor.toLocaleDateString(LOCALE, { month: "long" })}</b> {cursor.getFullYear()}
      </>
    );

  const results = query
    ? allEvents
        .filter((e) => `${e.title} ${e.location ?? ""}`.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
    : [];

  return (
    <div className={`flex h-full ${sidebar ? "" : "bg-surface"}`}>
      {sidebar && (
        <aside className="titlebar sidebar m-2 flex w-[208px] shrink-0 flex-col rounded-[18px]">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pt-[42px] pb-3">
            <div>
              <p className="mb-1 px-1 font-semibold text-[11px] text-muted">Calendars</p>
              {(Object.entries(CALENDARS) as [CalendarId, (typeof CALENDARS)[CalendarId]][]).map(([id, cal]) => (
                <label key={id} className="flex h-6 items-center gap-2 rounded-[5px] px-1 text-[13px] hover:bg-hover">
                  <input
                    type="checkbox"
                    className="size-3.5 rounded"
                    style={{ accentColor: cal.color }}
                    checked={!hidden.includes(id)}
                    onChange={(e) =>
                      useCalendar.setState({
                        hidden: e.target.checked ? hidden.filter((h) => h !== id) : [...hidden, id],
                      })
                    }
                  />
                  {cal.name}
                </label>
              ))}
            </div>
            <div className="mt-auto">
              <MiniMonth
                year={cursor.getFullYear()}
                month={cursor.getMonth()}
                selected={isoDate(cursor)}
                marks={marks}
                onPick={openDay}
              />
            </div>
          </div>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        <div className={`titlebar toolbar ${sidebar ? "pl-3" : "pl-[84px]"}`}>
          <button
            type="button"
            aria-label="Show Calendar List"
            className="tool"
            aria-pressed={sidebar}
            onClick={() => setSidebar(!sidebar)}
          >
            <PanelLeft />
          </button>
          <button type="button" aria-label="New event" className="tool" onClick={() => newEvent(isoDate(cursor))}>
            <Plus />
          </button>
          <div className="flex flex-1 justify-center">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: "day", label: "Day" },
                { value: "week", label: "Week" },
                { value: "month", label: "Month" },
                { value: "year", label: "Year" },
              ]}
            />
          </div>
          <label className="search-field w-36">
            <Search size={14} className="shrink-0" />
            <input
              type="search"
              aria-label="Search events"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        <div className="flex items-center px-5 pb-2">
          <h2 className="flex-1 text-[26px]">{heading}</h2>
          <button type="button" aria-label="Previous" className="tool" onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          <button type="button" className="btn" onClick={() => setCursor(new Date())}>
            Today
          </button>
          <button type="button" aria-label="Next" className="tool" onClick={() => step(1)}>
            <ChevronRight />
          </button>
        </div>
        {query ? (
          <ul className="min-h-0 flex-1 overflow-y-auto border-line border-t px-5 py-2 text-[13px]">
            {results.length === 0 && <p className="mt-10 text-center text-muted">No Results</p>}
            {results.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-[6px] px-2 py-1.5 text-left hover:bg-hover"
                  onClick={() => {
                    setQuery("");
                    openDay(new Date(`${e.date}T00:00`));
                    setEditing(e);
                  }}
                >
                  <span className="size-2.5 rounded-full" style={{ background: colorOf(e) }} />
                  <span className="flex-1 font-medium">{e.title}</span>
                  <span className="text-muted tabular-nums">
                    {new Date(`${e.date}T${e.time}`).toLocaleDateString(LOCALE, { dateStyle: "medium" })} {e.time}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : view === "year" ? (
          <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-x-6 gap-y-5 overflow-y-auto border-line border-t px-5 py-4">
            {Array.from({ length: 12 }, (_, month) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the twelve months
              <MiniMonth key={month} year={cursor.getFullYear()} month={month} marks={marks} onPick={openDay} />
            ))}
          </div>
        ) : view === "month" ? (
          <>
            <div className="grid grid-cols-7 border-line border-b text-[11px] text-muted">
              {days.slice(0, 7).map((d) => (
                <span key={d.toISOString()} className="px-2 py-1 text-right">
                  {d.toLocaleDateString(LOCALE, { weekday: "short" })}
                </span>
              ))}
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6">
              {days.map((d) => {
                const iso = isoDate(d);
                const weekend = d.getDay() === 0 || d.getDay() === 6;
                return (
                  <div
                    key={iso}
                    className={`flex min-h-0 flex-col gap-0.5 overflow-hidden border-line border-r border-b p-1 ${weekend ? "bg-black/[0.02] dark:bg-white/[0.02]" : ""} ${
                      d.getMonth() === cursor.getMonth() ? "" : "text-muted opacity-50"
                    }`}
                    onDoubleClick={() => newEvent(iso)}
                  >
                    <button type="button" className="flex justify-end" onClick={() => openDay(d)}>
                      <span
                        className={`grid size-[22px] place-items-center rounded-full text-xs ${iso === today ? "bg-red-500 font-semibold text-white" : ""}`}
                      >
                        {d.getDate()}
                      </span>
                    </button>
                    {onDay(d).map((event) => (
                      <EventChip key={event.id} event={event} onOpen={setEditing} />
                    ))}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div
              className="grid border-line border-b text-[11px] text-muted"
              style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, 1fr)` }}
            >
              <span className="self-end whitespace-nowrap pr-2 pb-1 text-right text-[9px]">all-day</span>
              {days.map((d) => (
                <div key={d.toISOString()} className="flex flex-col gap-0.5 border-line border-l px-1 pb-1">
                  <span className="flex items-center justify-end gap-1 py-1">
                    {d.toLocaleDateString(LOCALE, { weekday: "short" })}
                    <span
                      className={`grid size-[22px] place-items-center rounded-full text-xs ${isoDate(d) === today ? "bg-red-500 font-semibold text-white" : "text-fg"}`}
                    >
                      {d.getDate()}
                    </span>
                  </span>
                  {onDay(d)
                    .filter((e) => e.allDay)
                    .map((event) => (
                      <EventChip key={event.id} event={event} onOpen={setEditing} />
                    ))}
                </div>
              ))}
            </div>
            <div ref={timeline} className="min-h-0 flex-1 overflow-y-auto">
              <div
                className="relative grid"
                style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, 1fr)`, height: HOUR_PX * 24 }}
              >
                <div className="relative">
                  {HOURS.slice(1).map((h) => (
                    <span
                      key={h}
                      className="absolute right-2 -translate-y-1/2 text-[10px] text-muted tabular-nums"
                      style={{ top: h * HOUR_PX }}
                    >
                      {`${String(h).padStart(2, "0")}:00`}
                    </span>
                  ))}
                </div>
                {days.map((d) => {
                  const iso = isoDate(d);
                  return (
                    <div
                      key={iso}
                      className="relative border-line border-l bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_47px,var(--line)_47px,var(--line)_48px)]"
                      onDoubleClick={(e) => {
                        const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
                        const hour = Math.min(23, Math.floor(y / HOUR_PX));
                        newEvent(iso, `${String(hour).padStart(2, "0")}:00`);
                      }}
                    >
                      {onDay(d)
                        .filter((e) => !e.allDay)
                        .map((event) => (
                          <EventBlock key={event.id} event={event} onOpen={setEditing} />
                        ))}
                      {iso === today && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-red-500 before:absolute before:-top-[3px] before:-left-1 before:size-2 before:rounded-full before:bg-red-500"
                          style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
      {editing && <EventSheet event={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
