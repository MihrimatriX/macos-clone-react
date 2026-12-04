import {
  Archive,
  Flag,
  Forward,
  Inbox,
  Mail as MailGlyph,
  OctagonAlert,
  Pencil,
  Reply,
  ReplyAll,
  RotateCw,
  Search,
  Send,
  SquarePen,
  Trash2,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppProps } from "../../os/apps";
import { useContacts } from "../../os/contacts";
import { confirm } from "../../os/dialogs";
import { notify } from "../../os/notify";
import { useSettings } from "../../os/settings";
import { useSystem } from "../../os/system";
import { useCommand } from "../../os/windows";
import { ContactAvatar } from "../../ui/ContactAvatar";

type Box = "inbox" | "flagged" | "drafts" | "sent" | "junk" | "trash" | "archive";
interface Message {
  id: string;
  box: Exclude<Box, "flagged">;
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  body: string;
  at: number;
  read: boolean;
  flagged: boolean;
}

const ME = "me@macosweb.example";
const hoursAgo = (h: number) => Date.now() - h * 3_600_000;
const mail = (
  fromName: string,
  fromEmail: string,
  subject: string,
  body: string,
  h: number,
  extra: Partial<Message> = {},
): Message => ({
  id: crypto.randomUUID(),
  box: "inbox",
  fromName,
  fromEmail,
  to: ME,
  subject,
  body,
  at: hoursAgo(h),
  read: false,
  flagged: false,
  ...extra,
});

const useMail = create<{ messages: Message[] }>()(
  persist(
    () => ({
      messages: [
        mail(
          "Team Updates",
          "hello@macosweb.example",
          "Welcome to Mail",
          "Hi!\n\nThis mailbox lives entirely in your browser. Try writing a message to one of your contacts — they tend to answer quickly.\n\nShortcuts: ⌘N new message, ⌘R reply, ⇧⌘F forward, ⇧⌘L flag.\n\n— The macOS Web team",
          0.3,
        ),
        mail(
          "Ada Yılmaz",
          "ada@northwind.example",
          "Cuma toplantısı",
          "Selam,\n\nCuma 14:00'te ürün demosunu konuşalım mı? Takvimine ekleyebilirsen süper olur.\n\nAda",
          3,
          { flagged: true },
        ),
        mail(
          "Lena Fischer",
          "lena.fischer@bergwerk.example",
          "Invoice #2041",
          "Hello,\n\nPlease find the details for invoice #2041 below.\n\nAmount: €1,250.00\nDue: end of month\n\nBest regards,\nLena",
          26,
          { read: true },
        ),
        mail(
          "Yuki Tanaka",
          "yuki@kumo.example",
          "Icon set v3",
          "Hi there,\n\nThe third round of icons is ready. I softened the gradients and tightened the glyph weights to match Tahoe.\n\nLet me know what you think!\n\nYuki",
          50,
          { read: true },
        ),
        mail(
          "Prize Center",
          "winner@totally-legit.example",
          "You WON a free yacht!!!",
          "Click here to claim your yacht.",
          70,
          {
            box: "junk",
          },
        ),
        mail("Me", ME, "Notes to self", "Remember to try Stage Manager and Mission Control.", 80, {
          box: "sent",
          to: "me@macosweb.example",
          read: true,
        }),
      ] as Message[],
    }),
    { name: "mail" },
  ),
);

const patch = (id: string, change: Partial<Message>) =>
  useMail.setState((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...change } : m)) }));

const BOXES: { id: Box; label: string; icon: ReactNode }[] = [
  { id: "inbox", label: "Inbox", icon: <Inbox /> },
  { id: "flagged", label: "Flagged", icon: <Flag /> },
  { id: "drafts", label: "Drafts", icon: <Pencil /> },
  { id: "sent", label: "Sent", icon: <Send /> },
  { id: "junk", label: "Junk", icon: <OctagonAlert /> },
  { id: "trash", label: "Trash", icon: <Trash2 /> },
  { id: "archive", label: "Archive", icon: <Archive /> },
];

const stamp = (t: number) => {
  const d = new Date(t);
  return new Date().toDateString() === d.toDateString()
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "2-digit" });
};

interface Draft {
  to: string;
  subject: string;
  body: string;
}

function Composer({ draft, onClose, winId }: { draft: Draft; onClose: () => void; winId: string }) {
  const [value, setValue] = useState(draft);
  const userName = useSettings((s) => s.userName);
  const contacts = useContacts((s) => s.contacts);
  const send = () => {
    const sent: Message = {
      id: crypto.randomUUID(),
      box: "sent",
      fromName: userName,
      fromEmail: ME,
      to: value.to,
      subject: value.subject || "(No Subject)",
      body: value.body,
      at: Date.now(),
      read: true,
      flagged: false,
    };
    useMail.setState((s) => ({ messages: [sent, ...s.messages] }));
    onClose();
    // Known contacts write back after a little while.
    const contact = contacts.find((c) => c.email && value.to.includes(c.email));
    if (contact) {
      setTimeout(() => {
        const reply = mail(
          `${contact.first} ${contact.last}`.trim(),
          contact.email,
          `Re: ${sent.subject}`,
          `Hi ${userName},\n\nThanks for your message — got it! I'll get back to you with details soon.\n\n${contact.first}\n\n> ${value.body.split("\n").join("\n> ")}`,
          0,
        );
        useMail.setState((s) => ({ messages: [reply, ...s.messages] }));
        notify("mail", reply.fromName, reply.subject);
      }, 5000);
    }
  };
  const saveDraft = () => {
    if (value.body.trim() || value.subject.trim()) {
      useMail.setState((s) => ({
        messages: [
          {
            id: crypto.randomUUID(),
            box: "drafts",
            fromName: userName,
            fromEmail: ME,
            to: value.to,
            subject: value.subject || "(No Subject)",
            body: value.body,
            at: Date.now(),
            read: true,
            flagged: false,
          },
          ...s.messages,
        ],
      }));
    }
    onClose();
  };
  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-black/10 p-6">
      <form
        className="flex h-full max-h-[460px] w-full max-w-[560px] flex-col overflow-hidden rounded-[14px] bg-surface shadow-[0_20px_60px_rgb(0_0_0/0.35),0_0_0_0.5px_var(--line)]"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="flex items-center gap-2 border-line border-b px-3 py-2">
          <b className="flex-1 text-[13px]">{value.subject || "New Message"}</b>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              if (value.body.trim() && !(await confirm(winId, "Save this message as a draft?", undefined, "Save")))
                return onClose();
              saveDraft();
            }}
          >
            Close
          </button>
          <button type="submit" aria-label="Send" className="btn-primary" disabled={!value.to.trim()}>
            <Send size={13} className="mr-1 inline" /> Send
          </button>
        </div>
        <label className="flex items-center gap-2 border-line border-b px-3 py-1.5 text-[13px]">
          <span className="w-14 text-muted">To:</span>
          <input
            // biome-ignore lint/a11y/noAutofocus: a new message starts at its recipient
            autoFocus={!value.to}
            list="mail-contacts"
            aria-label="To"
            className="flex-1 bg-transparent outline-none"
            value={value.to}
            onChange={(e) => setValue({ ...value, to: e.target.value })}
          />
          <datalist id="mail-contacts">
            {contacts
              .filter((c) => c.email)
              .map((c) => (
                <option key={c.id} value={c.email}>{`${c.first} ${c.last}`}</option>
              ))}
          </datalist>
        </label>
        <label className="flex items-center gap-2 border-line border-b px-3 py-1.5 text-[13px]">
          <span className="w-14 text-muted">Subject:</span>
          <input
            aria-label="Subject"
            className="flex-1 bg-transparent outline-none"
            value={value.subject}
            onChange={(e) => setValue({ ...value, subject: e.target.value })}
          />
        </label>
        <textarea
          // biome-ignore lint/a11y/noAutofocus: replies start in the body
          autoFocus={!!value.to}
          aria-label="Message body"
          className="flex-1 resize-none bg-transparent p-3 text-[13px] leading-relaxed outline-none"
          value={value.body}
          onChange={(e) => setValue({ ...value, body: e.target.value })}
        />
      </form>
    </div>
  );
}

export default function Mail({ win }: AppProps) {
  const messages = useMail((s) => s.messages);
  const contacts = useContacts((s) => s.contacts);
  const [box, setBox] = useState<Box>("inbox");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [compose, setCompose] = useState<Draft | null>(null);
  const [fetching, setFetching] = useState(false);
  const openContextMenu = useSystem((s) => s.openContextMenu);

  const inBox = (m: Message, b: Box) => (b === "flagged" ? m.flagged && m.box !== "trash" : m.box === b);
  const listed = messages
    .filter((m) => inBox(m, box))
    .filter((m) => `${m.fromName} ${m.subject} ${m.body}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.at - a.at);
  const selected = messages.find((m) => m.id === selectedId) ?? undefined;
  const unread = (b: Box) => messages.filter((m) => inBox(m, b) && !m.read).length;

  const open = (m: Message) => {
    setSelectedId(m.id);
    if (!m.read) patch(m.id, { read: true });
    if (m.box === "drafts") setCompose({ to: m.to, subject: m.subject, body: m.body });
  };
  const remove = (m: Message) => {
    if (m.box === "trash") useMail.setState((s) => ({ messages: s.messages.filter((x) => x.id !== m.id) }));
    else patch(m.id, { box: "trash" });
    const next = listed[listed.indexOf(m) + 1] ?? listed[listed.indexOf(m) - 1];
    setSelectedId(next?.id ?? null);
  };
  const quote = (m: Message) =>
    `\n\nOn ${new Date(m.at).toLocaleString()}, ${m.fromName} wrote:\n> ${m.body.split("\n").join("\n> ")}`;
  const reply = (m: Message, all = false) =>
    setCompose({
      to: all && m.to !== ME ? `${m.fromEmail}, ${m.to}` : m.fromEmail,
      subject: m.subject.startsWith("Re:") ? m.subject : `Re: ${m.subject}`,
      body: quote(m),
    });
  const forward = (m: Message) =>
    setCompose({
      to: "",
      subject: `Fwd: ${m.subject}`,
      body: `\n\n---------- Forwarded message ----------\nFrom: ${m.fromName} <${m.fromEmail}>\nSubject: ${m.subject}\n\n${m.body}`,
    });
  const fetchMail = () => {
    setFetching(true);
    setTimeout(() => setFetching(false), 1200);
  };

  useCommand(win.id, async (command) => {
    if (command === "compose") setCompose({ to: "", subject: "", body: "" });
    if (command === "fetch") fetchMail();
    if (
      command === "empty-trash" &&
      (await confirm(win.id, "Erase deleted messages?", "Messages in Trash are erased permanently.", "Erase", true))
    )
      useMail.setState((s) => ({ messages: s.messages.filter((m) => m.box !== "trash") }));
    if (!selected) return;
    if (command === "reply") reply(selected);
    if (command === "reply-all") reply(selected, true);
    if (command === "forward") forward(selected);
    if (command === "toggle-read") patch(selected.id, { read: !selected.read });
    if (command === "flag") patch(selected.id, { flagged: !selected.flagged });
    if (command === "delete") remove(selected);
  });

  const sender = selected ? contacts.find((c) => c.email === selected.fromEmail) : undefined;
  return (
    <div className="relative flex h-full bg-surface">
      <nav className="titlebar sidebar m-2 flex w-[200px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto px-2 pt-[42px] pb-2">
          <h3 className="px-2 pb-0.5 font-semibold text-[11px] text-muted">Mailboxes</h3>
          {BOXES.map((b) => (
            <button
              key={b.id}
              type="button"
              className={`flex h-7 items-center gap-2 rounded-[9px] px-2 text-left [&>svg]:size-4 [&>svg]:text-accent ${box === b.id ? "bg-selected" : ""}`}
              onClick={() => {
                setBox(b.id);
                setSelectedId(null);
              }}
              onDragOver={(e) => b.id !== "flagged" && e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData("text/x-mail");
                if (id && b.id !== "flagged") patch(id, { box: b.id });
              }}
            >
              {b.icon}
              <span className="flex-1">{b.label}</span>
              {unread(b.id) > 0 && <span className="text-muted text-xs">{unread(b.id)}</span>}
            </button>
          ))}
        </div>
      </nav>
      <section className="flex w-[300px] shrink-0 flex-col border-line border-r">
        <div className="titlebar toolbar gap-1">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-bold text-[14px]">{BOXES.find((b) => b.id === box)?.label}</h1>
            <p className="text-[11px] text-muted">
              {fetching
                ? "Checking for mail…"
                : `${listed.length} messages${unread(box) ? `, ${unread(box)} unread` : ""}`}
            </p>
          </div>
          <button type="button" aria-label="Get Mail" className="tool" onClick={fetchMail}>
            <RotateCw className={fetching ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            aria-label="New Message"
            className="tool"
            onClick={() => setCompose({ to: "", subject: "", body: "" })}
          >
            <SquarePen />
          </button>
        </div>
        <label className="search-field mx-3 mb-2">
          <Search size={14} className="shrink-0" />
          <input
            aria-label="Search mail"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2">
          {listed.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/x-mail", m.id)}
                className={`flex w-full gap-2 rounded-[8px] px-2 py-2 text-left ${m.id === selectedId ? "bg-accent text-white" : "hover:bg-hover"}`}
                onClick={() => open(m)}
                onContextMenu={(e) =>
                  openContextMenu(e, [
                    { label: "Reply", onSelect: () => reply(m) },
                    { label: "Forward", onSelect: () => forward(m) },
                    "sep",
                    {
                      label: m.read ? "Mark as Unread" : "Mark as Read",
                      onSelect: () => patch(m.id, { read: !m.read }),
                    },
                    { label: m.flagged ? "Unflag" : "Flag", onSelect: () => patch(m.id, { flagged: !m.flagged }) },
                    { label: "Move to Junk", onSelect: () => patch(m.id, { box: "junk" }) },
                    { label: "Archive", onSelect: () => patch(m.id, { box: "archive" }) },
                    "sep",
                    { label: "Delete", onSelect: () => remove(m) },
                  ])
                }
              >
                <span
                  className="mt-1.5 size-2 shrink-0 rounded-full"
                  style={{ background: m.read ? "transparent" : m.id === selectedId ? "white" : "var(--accent)" }}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <b className="flex-1 truncate text-[13px]">
                      {m.box === "sent" || m.box === "drafts" ? m.to || "No Recipient" : m.fromName}
                    </b>
                    {m.flagged && <Flag size={11} className="shrink-0 fill-current text-orange-400" />}
                    <span className={`shrink-0 text-[11px] ${m.id === selectedId ? "text-white/80" : "text-muted"}`}>
                      {stamp(m.at)}
                    </span>
                  </span>
                  <span className="block truncate text-[12px]">{m.subject}</span>
                  <span
                    className={`line-clamp-2 text-[11px] leading-snug ${m.id === selectedId ? "text-white/75" : "text-muted"}`}
                  >
                    {m.body}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {listed.length === 0 && <p className="mt-10 text-center text-muted text-xs">No Messages</p>}
        </ul>
      </section>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="titlebar toolbar justify-end">
          {selected && (
            <>
              <button type="button" aria-label="Reply" className="tool" onClick={() => reply(selected)}>
                <Reply />
              </button>
              <button type="button" aria-label="Reply All" className="tool" onClick={() => reply(selected, true)}>
                <ReplyAll />
              </button>
              <button type="button" aria-label="Forward" className="tool" onClick={() => forward(selected)}>
                <Forward />
              </button>
              <button
                type="button"
                aria-label="Flag"
                className="tool"
                onClick={() => patch(selected.id, { flagged: !selected.flagged })}
              >
                <Flag className={selected.flagged ? "fill-current text-orange-400" : ""} />
              </button>
              <button
                type="button"
                aria-label="Archive"
                className="tool"
                onClick={() => patch(selected.id, { box: "archive" })}
              >
                <Archive />
              </button>
              <button type="button" aria-label="Delete" className="tool" onClick={() => remove(selected)}>
                <Trash2 />
              </button>
            </>
          )}
        </div>
        {selected ? (
          <article className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
            <header className="flex items-start gap-3 border-line border-b pb-3">
              {sender ? (
                <ContactAvatar contact={sender} size={40} />
              ) : (
                <ContactAvatar contact={{ id: selected.fromEmail, first: selected.fromName, last: "" }} size={40} />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[14px]">{selected.fromName}</p>
                <p className="font-semibold text-[13px]">{selected.subject}</p>
                <p className="text-[12px] text-muted">To: {selected.to === ME ? "Me" : selected.to}</p>
              </div>
              <span className="text-[12px] text-muted">
                {new Date(selected.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </header>
            <p className="whitespace-pre-wrap pt-4 text-[13px] leading-relaxed">{selected.body}</p>
          </article>
        ) : (
          <div className="grid flex-1 place-items-center text-muted">
            <span className="flex flex-col items-center gap-2">
              <MailGlyph size={40} strokeWidth={1} />
              No Message Selected
            </span>
          </div>
        )}
      </main>
      {compose && <Composer draft={compose} winId={win.id} onClose={() => setCompose(null)} />}
    </div>
  );
}
