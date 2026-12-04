import { ArrowUp, Pin, Search, SquarePen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppProps } from "../../os/apps";
import { type Contact, fullName, useContacts } from "../../os/contacts";
import { confirm } from "../../os/dialogs";
import { notify } from "../../os/notify";
import { useSystem } from "../../os/system";
import { useCommand, useWindows } from "../../os/windows";
import { ContactAvatar } from "../../ui/ContactAvatar";

interface Bubble {
  id: string;
  mine: boolean;
  text: string;
  at: number;
}
interface Conversation {
  id: string;
  contactId: string;
  bubbles: Bubble[];
  pinned: boolean;
  unread: boolean;
}

const ago = (minutes: number) => Date.now() - minutes * 60_000;
const bubble = (mine: boolean, text: string, minutes: number): Bubble => ({
  id: crypto.randomUUID(),
  mine,
  text,
  at: ago(minutes),
});

const useMessages = create<{ conversations: Conversation[] }>()(
  persist(
    () => ({
      conversations: [
        {
          id: "m-ada",
          contactId: "c-ada",
          pinned: true,
          unread: true,
          bubbles: [
            bubble(false, "Kahve içelim mi bu akşam? ☕️", 190),
            bubble(true, "Olur! Moda'da mı?", 185),
            bubble(false, "Evet, 7 gibi. Yeni macOS'u da göster bana 😄", 12),
          ],
        },
        {
          id: "m-sam",
          contactId: "c-sam",
          pinned: false,
          unread: false,
          bubbles: [bubble(false, "Did you get the slides?", 60 * 26), bubble(true, "Yes, looks great 👍", 60 * 25)],
        },
        {
          id: "m-yuki",
          contactId: "c-yuki",
          pinned: false,
          unread: false,
          bubbles: [bubble(false, "The new icons are ready for review.", 60 * 50)],
        },
      ] as Conversation[],
    }),
    { name: "messages" },
  ),
);

/** Canned replies so conversations feel alive; nothing leaves the browser. */
function replyTo(text: string, contact: Contact) {
  const t = text.toLowerCase();
  if (/\?$/.test(t.trim()))
    return ["Good question, let me check 🤔", "Hmm, I think so!", "Not sure yet, I'll tell you later."];
  if (/(merhaba|selam|hello|hi\b|hey)/.test(t)) return [`Hey! 👋`, `Selam! Nasılsın?`];
  if (/(teşekkür|sağ ol|thanks|thank you)/.test(t)) return ["Rica ederim 😊", "Anytime!"];
  if (/(toplantı|meeting|call)/.test(t)) return ["Takvime ekledim 📅", "Works for me, send an invite."];
  return [`😄`, "Sounds good!", "Tamamdır 👍", `Got it${contact.first ? `, ${contact.first}` : ""}.`, "Haha, aynen."];
}

const time = (t: number) => {
  const d = new Date(t);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

export default function Messages({ win }: AppProps) {
  const conversations = useMessages((s) => s.conversations);
  const contacts = useContacts((s) => s.contacts);
  const [activeId, setActiveId] = useState<string | null>(conversations[0]?.id ?? null);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [typing, setTyping] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const openContextMenu = useSystem((s) => s.openContextMenu);

  const contactOf = (c: Conversation) =>
    contacts.find((x) => x.id === c.contactId) ?? {
      id: c.contactId,
      first: "Unknown",
      last: "",
      company: "",
      phone: "",
      email: "",
      address: "",
      birthday: "",
      notes: "",
    };
  const sorted = [...conversations]
    .filter((c) => fullName(contactOf(c)).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.bubbles.at(-1)?.at ?? 0) - (a.bubbles.at(-1)?.at ?? 0));
  const active = conversations.find((c) => c.id === activeId);

  const patch = (id: string, change: Partial<Conversation> | ((c: Conversation) => Partial<Conversation>)) =>
    useMessages.setState((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, ...(typeof change === "function" ? change(c) : change) } : c,
      ),
    }));

  // Opening a conversation marks it read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: patch is a plain helper
  useEffect(() => {
    if (active?.unread) patch(active.id, { unread: false });
  }, [active?.id, active?.unread]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow new bubbles
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [active?.bubbles.length, typing]);

  const send = () => {
    const text = draft.trim();
    if (!text || !active) return;
    const id = active.id;
    const contact = contactOf(active);
    patch(id, (c) => ({ bubbles: [...c.bubbles, { id: crypto.randomUUID(), mine: true, text, at: Date.now() }] }));
    setDraft("");
    setTimeout(() => setTyping(id), 700);
    setTimeout(
      () => {
        const options = replyTo(text, contact);
        const reply = options[Math.floor(Math.random() * options.length)] ?? "👍";
        setTyping((t) => (t === id ? null : t));
        const focused = useWindows.getState().focusedId === win.id && useMessages.getState().conversations.length > 0;
        patch(id, (c) => ({
          bubbles: [...c.bubbles, { id: crypto.randomUUID(), mine: false, text: reply, at: Date.now() }],
          unread: !focused,
        }));
        if (!focused) notify("messages", fullName(contact), reply);
      },
      1800 + Math.random() * 1500,
    );
  };

  const startWith = (contactId: string) => {
    const existing = conversations.find((c) => c.contactId === contactId);
    if (existing) setActiveId(existing.id);
    else {
      const id = crypto.randomUUID();
      useMessages.setState((s) => ({
        conversations: [{ id, contactId, bubbles: [], pinned: false, unread: false }, ...s.conversations],
      }));
      setActiveId(id);
    }
    setPicking(false);
  };
  const remove = async (id: string) => {
    if (!(await confirm(win.id, "Delete this conversation?", "This cannot be undone.", "Delete", true))) return;
    useMessages.setState((s) => ({ conversations: s.conversations.filter((c) => c.id !== id) }));
    setActiveId(null);
  };

  useCommand(win.id, (command) => {
    if (command === "new") setPicking(true);
    if (command === "pin" && active) patch(active.id, { pinned: !active.pinned });
    if (command === "read" && active) patch(active.id, { unread: false });
    if (command === "delete" && active) remove(active.id);
  });

  const contact = active ? contactOf(active) : null;
  return (
    <div className="flex h-full bg-surface">
      <nav className="titlebar sidebar m-2 flex w-[260px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col px-2 pt-[42px] pb-2">
          <div className="mb-2 flex items-center gap-1.5">
            <label className="search-field flex-1">
              <Search size={14} className="shrink-0" />
              <input
                aria-label="Search"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button type="button" aria-label="Compose" className="tool" onClick={() => setPicking(true)}>
              <SquarePen />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {sorted.map((c) => {
              const person = contactOf(c);
              const last = c.bubbles.at(-1);
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`flex w-full items-center gap-2.5 rounded-[10px] p-2 text-left ${c.id === activeId ? "bg-accent text-white" : ""}`}
                  onClick={() => setActiveId(c.id)}
                  onContextMenu={(e) =>
                    openContextMenu(e, [
                      { label: c.pinned ? "Unpin" : "Pin", onSelect: () => patch(c.id, { pinned: !c.pinned }) },
                      {
                        label: c.unread ? "Mark as Read" : "Mark as Unread",
                        onSelect: () => patch(c.id, { unread: !c.unread }),
                      },
                      "sep",
                      { label: "Delete…", onSelect: () => remove(c.id) },
                    ])
                  }
                >
                  <span className="relative">
                    {c.unread && (
                      <span className="absolute top-1/2 -left-2 size-2 -translate-y-1/2 rounded-full bg-accent" />
                    )}
                    <ContactAvatar contact={person} size={38} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1">
                      <b className="flex-1 truncate text-[13px]">{fullName(person)}</b>
                      {c.pinned && <Pin size={10} className="shrink-0 opacity-60" />}
                      <span className={`shrink-0 text-[11px] ${c.id === activeId ? "text-white/80" : "text-muted"}`}>
                        {last ? time(last.at) : ""}
                      </span>
                    </span>
                    <span
                      className={`line-clamp-2 text-[12px] leading-tight ${c.id === activeId ? "text-white/85" : "text-muted"}`}
                    >
                      {typing === c.id ? "typing…" : (last?.text ?? "")}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="titlebar toolbar justify-center">
          {picking ? (
            <label className="flex items-center gap-2 text-[13px]">
              <span className="text-muted">To:</span>
              <select
                // biome-ignore lint/a11y/noAutofocus: choosing the recipient is the first step
                autoFocus
                aria-label="Recipient"
                className="popup"
                defaultValue=""
                onChange={(e) => e.target.value && startWith(e.target.value)}
                onBlur={() => setPicking(false)}
              >
                <option value="" disabled>
                  Choose a contact
                </option>
                {contacts
                  .filter((c) => c.phone)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {fullName(c)}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            contact && (
              <span className="flex flex-col items-center">
                <ContactAvatar contact={contact} size={26} />
                <span className="text-[11px]">{fullName(contact)}</span>
              </span>
            )
          )}
        </div>
        <div ref={scroller} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-5 py-3">
          {active?.bubbles.map((b, i) => {
            const prev = active.bubbles[i - 1];
            const gap = !prev || b.at - prev.at > 30 * 60_000;
            return (
              <div key={b.id} className="contents">
                {gap && (
                  <p className="my-2 text-center text-[11px] text-muted">
                    {new Date(b.at).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" })}
                  </p>
                )}
                <p
                  className={`max-w-[70%] whitespace-pre-wrap break-words rounded-[18px] px-3 py-1.5 text-[13px] ${
                    b.mine
                      ? "self-end bg-[#0a84ff] text-white"
                      : "self-start bg-[#e9e9eb] text-black dark:bg-[#3a3a3c] dark:text-white"
                  }`}
                >
                  {b.text}
                </p>
              </div>
            );
          })}
          {active?.bubbles.at(-1)?.mine && typing !== active.id && (
            <p className="self-end text-[10px] text-muted">Delivered</p>
          )}
          {typing === active?.id && (
            <p
              role="status"
              aria-label="Typing"
              className="flex gap-1 self-start rounded-[18px] bg-[#e9e9eb] px-3 py-2.5 dark:bg-[#3a3a3c]"
            >
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="size-1.5 animate-bounce rounded-full bg-muted"
                  style={{ animationDelay: `${i * 0.15}s` }}
                />
              ))}
            </p>
          )}
          {!active && <p className="m-auto text-muted">No Conversation Selected</p>}
        </div>
        {active && (
          <form
            className="flex items-center gap-2 px-4 pb-4"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              aria-label="Message"
              placeholder="iMessage"
              className="h-8 flex-1 rounded-full border border-line bg-surface px-3.5 text-[13px] outline-none focus:border-accent"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={!draft.trim()}
              className="grid size-7 place-items-center rounded-full bg-[#0a84ff] text-white disabled:opacity-30"
            >
              <ArrowUp size={16} strokeWidth={3} />
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
