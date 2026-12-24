import { Mail, MessageCircle, Phone, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import type { AppProps } from "../../os/apps";
import { type Contact, fullName, useContacts } from "../../os/contacts";
import { confirm } from "../../os/dialogs";
import { LOCALE } from "../../os/locale";
import { useSystem } from "../../os/system";
import { useCommand, useWindows } from "../../os/windows";
import { ContactAvatar } from "../../ui/ContactAvatar";
import { startCall } from "../phone/store";

const FIELDS: [keyof Contact, string, string][] = [
  ["phone", "mobile", "tel"],
  ["email", "email", "email"],
  ["address", "home", "text"],
  ["birthday", "birthday", "date"],
  ["notes", "note", "text"],
];

export default function Contacts({ win }: AppProps) {
  const contacts = useContacts((s) => s.contacts);
  const [selectedId, setSelectedId] = useState<string | null>(contacts[0]?.id ?? null);
  const asked = win.props.contactId;
  // Spotlight can ask for a card while the window is already open.
  useEffect(() => {
    if (asked) setSelectedId(asked);
  }, [asked]);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [query, setQuery] = useState("");
  const openContextMenu = useSystem((s) => s.openContextMenu);

  const sorted = contacts
    .filter((c) => `${fullName(c)} ${c.company} ${c.email} ${c.phone}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (a.last || a.first).localeCompare(b.last || b.first));
  const selected = contacts.find((c) => c.id === selectedId) ?? sorted[0];
  const groups = new Map<string, Contact[]>();
  for (const c of sorted) {
    const letter = (c.last || c.first || "#")[0]?.toUpperCase() ?? "#";
    groups.set(letter, [...(groups.get(letter) ?? []), c]);
  }

  const save = (contact: Contact) => {
    useContacts.setState((s) => ({
      contacts: s.contacts.some((c) => c.id === contact.id)
        ? s.contacts.map((c) => (c.id === contact.id ? contact : c))
        : [...s.contacts, contact],
    }));
    setSelectedId(contact.id);
    setEditing(null);
  };
  const create = () =>
    setEditing({
      id: crypto.randomUUID(),
      first: "",
      last: "",
      company: "",
      phone: "",
      email: "",
      address: "",
      birthday: "",
      notes: "",
    });
  const remove = async (contact: Contact) => {
    if (!(await confirm(win.id, `Delete the card for ${fullName(contact)}?`, undefined, "Delete", true))) return;
    useContacts.setState((s) => ({ contacts: s.contacts.filter((c) => c.id !== contact.id) }));
    setSelectedId(null);
  };

  useCommand(win.id, (command) => {
    if (command === "new") create();
    if (command === "edit" && selected) setEditing(selected);
    if (command === "delete" && selected) remove(selected);
  });

  const card = editing ?? selected;
  return (
    <div className="flex h-full">
      <nav className="titlebar sidebar m-2 flex w-[240px] shrink-0 flex-col rounded-[18px]">
        <div className="flex min-h-0 flex-1 flex-col px-2 pt-[42px] pb-2">
          <label className="search-field mb-2">
            <Search size={14} className="shrink-0" />
            <input
              aria-label="Search contacts"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {[...groups].map(([letter, people]) => (
              <section key={letter}>
                <h3 className="px-2 pt-1.5 font-semibold text-[11px] text-muted">{letter}</h3>
                {people.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`flex h-7 w-full items-center gap-2 rounded-[8px] px-2 text-left ${c.id === selected?.id && !editing ? "bg-accent text-white" : ""}`}
                    onClick={() => {
                      setEditing(null);
                      setSelectedId(c.id);
                    }}
                    onContextMenu={(e) =>
                      openContextMenu(e, [
                        { label: "Edit Card", onSelect: () => setEditing(c) },
                        { label: "Delete Card…", onSelect: () => remove(c) },
                      ])
                    }
                  >
                    <span className="truncate">
                      {c.first} <b>{c.last}</b>
                      {!c.first && !c.last && c.company}
                    </span>
                  </button>
                ))}
              </section>
            ))}
          </div>
          <p className="pt-1 text-center text-[11px] text-muted">{contacts.length} cards</p>
        </div>
      </nav>
      <main className="flex min-w-0 flex-1 flex-col bg-surface">
        <div className="titlebar toolbar justify-end gap-2">
          {card && !editing && (
            <button type="button" className="btn" onClick={() => setEditing(card)}>
              Edit
            </button>
          )}
          <button type="button" aria-label="New Card" className="tool" onClick={create}>
            <Plus />
          </button>
        </div>
        {card ? (
          <form
            key={card.id + String(!!editing)}
            className="min-h-0 flex-1 overflow-y-auto px-10 pb-6"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const read = (k: keyof Contact) => String(data.get(k) ?? "").trim();
              save({
                ...card,
                first: read("first"),
                last: read("last"),
                company: read("company"),
                phone: read("phone"),
                email: read("email"),
                address: read("address"),
                birthday: read("birthday"),
                notes: read("notes"),
              });
            }}
          >
            <div className="flex items-center gap-5 py-4">
              <ContactAvatar contact={card} size={84} />
              {editing ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex gap-1.5">
                    <input
                      // biome-ignore lint/a11y/noAutofocus: editing starts at the name
                      autoFocus
                      name="first"
                      aria-label="First name"
                      placeholder="First"
                      defaultValue={card.first}
                      className="field w-36"
                    />
                    <input
                      name="last"
                      aria-label="Last name"
                      placeholder="Last"
                      defaultValue={card.last}
                      className="field w-36"
                    />
                  </div>
                  <input
                    name="company"
                    aria-label="Company"
                    placeholder="Company"
                    defaultValue={card.company}
                    className="field"
                  />
                </div>
              ) : (
                <div>
                  <h1 className="font-semibold text-[24px]">{fullName(card)}</h1>
                  {card.company && (card.first || card.last) && <p className="text-muted">{card.company}</p>}
                  <div className="mt-2 flex gap-2">
                    {card.phone && (
                      <button
                        type="button"
                        aria-label="Message"
                        className="grid size-8 place-items-center rounded-full bg-hover text-accent"
                        onClick={() => useWindows.getState().open("messages", { contactId: card.id })}
                      >
                        <MessageCircle size={15} />
                      </button>
                    )}
                    {card.phone && (
                      <button
                        type="button"
                        aria-label="Call"
                        className="grid size-8 place-items-center rounded-full bg-hover text-accent"
                        onClick={() => startCall(card.phone, card.id)}
                      >
                        <Phone size={15} />
                      </button>
                    )}
                    {card.email && (
                      <button
                        type="button"
                        aria-label="Mail"
                        className="grid size-8 place-items-center rounded-full bg-hover text-accent"
                        onClick={() => useWindows.getState().open("mail")}
                      >
                        <Mail size={15} />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
            <dl className="grid grid-cols-[6rem_1fr] items-center gap-x-4 gap-y-2.5 border-line border-t pt-4 text-[13px]">
              {FIELDS.map(([key, label, type]) =>
                editing ? (
                  <div key={key} className="contents">
                    <dt className="text-right text-muted text-xs">{label}</dt>
                    <dd>
                      {key === "notes" ? (
                        <textarea
                          name={key}
                          aria-label={label}
                          defaultValue={card[key]}
                          rows={3}
                          className="field w-full resize-none"
                        />
                      ) : (
                        <input
                          name={key}
                          aria-label={label}
                          type={type}
                          defaultValue={card[key]}
                          className="field w-full"
                        />
                      )}
                    </dd>
                  </div>
                ) : card[key] ? (
                  <div key={key} className="contents">
                    <dt className="text-right text-muted text-xs">{label}</dt>
                    <dd className="whitespace-pre-wrap">
                      {key === "email" ? (
                        <a className="text-accent" href={`mailto:${card.email}`}>
                          {card.email}
                        </a>
                      ) : key === "birthday" ? (
                        new Date(`${card.birthday}T00:00`).toLocaleDateString(LOCALE, { dateStyle: "long" })
                      ) : (
                        card[key]
                      )}
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
            {editing && (
              <div className="mt-6 flex justify-end gap-2">
                <button type="button" className="btn" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Done
                </button>
              </div>
            )}
          </form>
        ) : (
          <p className="grid flex-1 place-items-center text-muted">No Cards</p>
        )}
      </main>
    </div>
  );
}
