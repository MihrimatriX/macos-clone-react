import {
  ArrowDownLeft,
  ArrowUpRight,
  Delete,
  Grip,
  ListFilter,
  MessageCircle,
  Pause,
  PhoneCall,
  Phone as PhoneGlyph,
  Play,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { AppProps } from "../../os/apps";
import { type Contact, fullName, useContacts } from "../../os/contacts";
import { LOCALE, timeOf } from "../../os/locale";
import { useSystem } from "../../os/system";
import { formatLeft } from "../../os/timer";
import { useCommand, useWindows } from "../../os/windows";
import { ContactAvatar } from "../../ui/ContactAvatar";
import type { MenuItem } from "../../ui/Menu";
import { conversationWith } from "../messages/store";
import { type CallRecord, startCall, usePhone, type Voicemail } from "./store";

type Filter = "all" | "missed" | "voicemail" | "unknown";
const FILTERS: Record<Filter, string> = {
  all: "All Calls",
  missed: "Missed",
  voicemail: "Voicemail",
  unknown: "Unknown Callers",
};

const when = (t: number) => {
  const d = new Date(t);
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 0) return timeOf(d);
  if (days === 1) return "Yesterday";
  return days < 7
    ? d.toLocaleDateString(LOCALE, { weekday: "long" })
    : d.toLocaleDateString(LOCALE, { day: "numeric", month: "short" });
};

const KEYS: [string, string][] = [
  ["1", ""],
  ["2", "ABC"],
  ["3", "DEF"],
  ["4", "GHI"],
  ["5", "JKL"],
  ["6", "MNO"],
  ["7", "PQRS"],
  ["8", "TUV"],
  ["9", "WXYZ"],
  ["*", ""],
  ["0", "+"],
  ["#", ""],
];

function Keypad({ onCall }: { onCall: (number: string) => void }) {
  const [number, setNumber] = useState("");
  return (
    <form
      className="menu-panel absolute top-[46px] right-3 z-30 flex w-[232px] flex-col items-center gap-2 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (number.trim()) onCall(number.trim());
      }}
    >
      <div className="flex h-9 w-full items-center">
        <input
          // biome-ignore lint/a11y/noAutofocus: the keypad opens to type a number
          autoFocus
          aria-label="Phone number"
          inputMode="tel"
          className="w-full bg-transparent text-center text-[22px] outline-none"
          value={number}
          onChange={(e) => setNumber(e.target.value.replace(/[^\d+*#\s()-]/g, ""))}
        />
        {number && (
          <button type="button" aria-label="Delete digit" onClick={() => setNumber(number.slice(0, -1))}>
            <Delete size={17} className="text-muted" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {KEYS.map(([digit, letters]) => (
          <button
            key={digit}
            type="button"
            aria-label={digit}
            className="grid size-[54px] place-content-center rounded-full bg-hover text-center active:bg-selected"
            onClick={() => setNumber((n) => n + digit)}
          >
            <span className="block text-[21px] leading-none">{digit}</span>
            <span className="block h-2.5 text-[8px] text-muted tracking-widest">{letters}</span>
          </button>
        ))}
      </div>
      <button
        type="submit"
        aria-label="Call"
        disabled={!number.trim()}
        className="grid size-[54px] place-items-center rounded-full bg-[#30c552] text-white disabled:opacity-40"
      >
        <PhoneGlyph size={22} fill="currentColor" />
      </button>
    </form>
  );
}

/** A voicemail with its transcript. There is no recording, so the browser's own voice reads it out. */
function VoicemailRow({ item, name }: { item: Voicemail; name: string }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  const toggle = () => {
    const synth = window.speechSynthesis;
    if (playing || !synth) {
      synth?.cancel();
      return setPlaying(false);
    }
    const utterance = new SpeechSynthesisUtterance(item.text);
    utterance.lang = "en";
    utterance.onend = () => setPlaying(false);
    synth.speak(utterance);
    setPlaying(true);
    usePhone.setState((s) => ({ voicemail: s.voicemail.map((v) => (v.id === item.id ? { ...v, heard: true } : v)) }));
  };
  return (
    <article className="group-box mx-6 flex gap-3 p-3">
      <button
        type="button"
        aria-label={playing ? "Stop" : "Play voicemail"}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-white"
        onClick={toggle}
      >
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="flex justify-between">
          <b className="font-semibold">{name}</b>
          <span className="text-muted text-xs">
            {when(item.at)} · {formatLeft(item.length * 1000)}
          </span>
        </p>
        <p className="mt-1 select-text">{item.text}</p>
      </div>
      <button
        type="button"
        aria-label="Delete voicemail"
        className="tool"
        onClick={() => usePhone.setState((s) => ({ voicemail: s.voicemail.filter((v) => v.id !== item.id) }))}
      >
        <Trash2 />
      </button>
    </article>
  );
}

const outcome = (c: CallRecord) => {
  if (c.missed) return "Missed call";
  if (!c.length) return "Canceled call";
  return `${c.direction === "in" ? "Incoming" : "Outgoing"} call, ${formatLeft(c.length * 1000)}`;
};

export default function Phone({ win }: AppProps) {
  const { calls, voicemail, favorites } = usePhone();
  const contacts = useContacts((s) => s.contacts);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [keypad, setKeypad] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const openContextMenu = useSystem((s) => s.openContextMenu);

  const person = (c: { contactId?: string }) => contacts.find((x) => x.id === c.contactId);
  const nameOf = (c: { contactId?: string; number: string }) => {
    const contact = person(c);
    return contact ? fullName(contact) : c.number;
  };
  const shown = calls.filter(
    (c) =>
      nameOf(c).toLowerCase().includes(query.toLowerCase()) &&
      (filter === "missed" ? c.missed : filter === "unknown" ? !person(c) : true),
  );
  const current = calls.find((c) => c.id === selected) ?? shown[0];
  const contact: Contact | undefined = current && person(current);
  const history = current ? calls.filter((c) => c.number === current.number) : [];

  const filterMenu: MenuItem[] = (Object.keys(FILTERS) as Filter[]).map((f) => ({
    label: FILTERS[f],
    checked: filter === f,
    onSelect: () => setFilter(f),
  }));
  const toggleFavorite = (id: string) =>
    usePhone.setState((s) => ({
      favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id],
    }));
  const message = (id: string) => {
    conversationWith(id);
    useWindows.getState().open("messages", { contactId: id });
  };
  const removeCall = (id: string) => usePhone.setState((s) => ({ calls: s.calls.filter((c) => c.id !== id) }));

  useCommand(win.id, (command) => {
    if (command === "keypad") setKeypad((v) => !v);
    if (command === "call" && current) startCall(current.number, current.contactId);
    if (command.startsWith("filter:")) setFilter(command.slice(7) as Filter);
    if (command === "clear") usePhone.setState({ calls: [] });
  });

  return (
    <div className="flex h-full">
      <nav className="titlebar sidebar m-2 flex w-[290px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col px-2 pt-[42px] pb-2">
          <div className="mb-3 flex items-center gap-1.5">
            <label className="search-field flex-1">
              <Search size={14} className="shrink-0" />
              <input
                aria-label="Search calls"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button
              type="button"
              aria-label="Filter calls"
              className={`tool ${filter === "all" ? "" : "text-accent"}`}
              onClick={(e) => openContextMenu(e, filterMenu)}
            >
              <ListFilter />
            </button>
          </div>
          {!query && (
            <div className="mb-3 flex gap-3 overflow-x-auto px-2">
              {favorites.map((id) => {
                const c = contacts.find((x) => x.id === id);
                if (!c) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    className="flex w-14 shrink-0 flex-col items-center gap-1 text-[11px]"
                    onClick={() => startCall(c.phone, c.id)}
                    onContextMenu={(e) =>
                      openContextMenu(e, [{ label: "Remove from Favorites", onSelect: () => toggleFavorite(id) }])
                    }
                  >
                    <ContactAvatar contact={c} size={46} />
                    <span className="max-w-full truncate">{c.first || c.last}</span>
                  </button>
                );
              })}
            </div>
          )}
          <h3 className="px-2 pb-1 font-semibold text-[11px] text-muted">{FILTERS[filter]}</h3>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {filter !== "voicemail" &&
              shown.map((c) => {
                const who = person(c);
                const active = c.id === current?.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`flex w-full items-center gap-2.5 rounded-[12px] px-2 py-1.5 text-left ${active ? "bg-selected" : ""}`}
                    onClick={() => setSelected(c.id)}
                    onDoubleClick={() => startCall(c.number, c.contactId)}
                    onContextMenu={(e) =>
                      openContextMenu(e, [
                        { label: "Call", onSelect: () => startCall(c.number, c.contactId) },
                        ...(who ? [{ label: "Send Message", onSelect: () => message(who.id) }] : []),
                        "sep",
                        { label: "Delete", onSelect: () => removeCall(c.id) },
                      ])
                    }
                  >
                    <ContactAvatar contact={who ?? { id: c.number, first: "#", last: "" }} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate font-medium ${c.missed ? "text-[#ff3b30]" : ""}`}>
                        {nameOf(c)}
                      </span>
                      <span className="flex items-center gap-1 text-muted text-xs">
                        {c.direction === "in" ? <ArrowDownLeft size={11} /> : <ArrowUpRight size={11} />}
                        {c.missed ? "Missed" : "mobile"}
                      </span>
                    </span>
                    <span className="text-muted text-xs">{when(c.at)}</span>
                  </button>
                );
              })}
            {filter !== "voicemail" && !shown.length && <p className="p-6 text-center text-muted">No Calls</p>}
            {filter === "voicemail" && (
              <p className="p-6 text-center text-muted">
                {voicemail.length ? `${voicemail.filter((v) => !v.heard).length} new` : "No Voicemail"}
              </p>
            )}
          </div>
        </div>
      </nav>
      <main className="relative flex min-w-0 flex-1 flex-col bg-surface">
        <div className="titlebar toolbar justify-end">
          <button
            type="button"
            aria-label="Keypad"
            aria-pressed={keypad}
            className="tool"
            onClick={() => setKeypad((v) => !v)}
          >
            <Grip />
          </button>
        </div>
        {keypad && (
          <Keypad
            onCall={(number) => {
              setKeypad(false);
              startCall(number, contacts.find((c) => c.phone.replace(/\D/g, "") === number.replace(/\D/g, ""))?.id);
            }}
          />
        )}
        {filter === "voicemail" ? (
          <div className="flex flex-col gap-3 overflow-y-auto py-2">
            {voicemail.map((v) => (
              <VoicemailRow key={v.id} item={v} name={nameOf(v)} />
            ))}
          </div>
        ) : current ? (
          <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-6">
            <div className="flex flex-col items-center gap-2 pt-2 pb-5">
              <ContactAvatar contact={contact ?? { id: current.number, first: "#", last: "" }} size={96} />
              <h1 className="font-semibold text-[24px]">{nameOf(current)}</h1>
              {contact?.company && <p className="-mt-1.5 text-muted">{contact.company}</p>}
              <div className="mt-2 flex gap-2.5">
                <RoundAction
                  label="Call"
                  icon={<PhoneCall size={18} />}
                  onClick={() => startCall(current.number, current.contactId)}
                />
                {contact && (
                  <>
                    <RoundAction
                      label="Message"
                      icon={<MessageCircle size={18} />}
                      onClick={() => message(contact.id)}
                    />
                    <RoundAction
                      label="Favorite"
                      icon={<Star size={18} fill={favorites.includes(contact.id) ? "currentColor" : "none"} />}
                      onClick={() => toggleFavorite(contact.id)}
                    />
                  </>
                )}
              </div>
            </div>
            <div className="group-box">
              <div className="group-row">
                <span className="text-muted">mobile</span>
                <span className="select-text">{current.number}</span>
              </div>
              {contact?.email && (
                <div className="group-row">
                  <span className="text-muted">email</span>
                  <span className="select-text">{contact.email}</span>
                </div>
              )}
            </div>
            <h2 className="px-1 pt-5 pb-1.5 font-semibold">Call History</h2>
            <div className="group-box">
              {history.map((c) => (
                <div key={c.id} className="group-row">
                  <span className={c.missed ? "text-[#ff3b30]" : ""}>{outcome(c)}</span>
                  <span className="text-muted">
                    {new Date(c.at).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                </div>
              ))}
            </div>
            <p className="px-1 pt-3 text-muted text-xs">Calls are simulated. Nothing is dialled from this page.</p>
          </div>
        ) : (
          <p className="grid flex-1 place-items-center text-muted">Select a call</p>
        )}
      </main>
    </div>
  );
}

function RoundAction({ label, icon, onClick }: { label: string; icon: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="flex w-16 flex-col items-center gap-1 text-accent text-xs" onClick={onClick}>
      <span className="grid size-10 place-items-center rounded-full bg-hover active:bg-selected">{icon}</span>
      {label}
    </button>
  );
}
