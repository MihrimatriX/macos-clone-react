import { create } from "zustand";
import { persist } from "zustand/middleware";
import { type Contact, contactById, fullName } from "../../os/contacts";
import { notify } from "../../os/notify";
import { useWindows } from "../../os/windows";

export interface Bubble {
  id: string;
  mine: boolean;
  text: string;
  at: number;
}
export interface Conversation {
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

export const useMessages = create<{ conversations: Conversation[] }>()(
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

/** The contact the other side is typing as, per conversation; not persisted. */
export const useTyping = create<{ typing: string | null }>()(() => ({ typing: null }));

const change = (id: string, patch: (c: Conversation) => Partial<Conversation>) =>
  useMessages.setState((s) => ({
    conversations: s.conversations.map((c) => (c.id === id ? { ...c, ...patch(c) } : c)),
  }));

const append = (id: string, mine: boolean, text: string, unread: boolean) =>
  change(id, (c) => ({ bubbles: [...c.bubbles, { id: crypto.randomUUID(), mine, text, at: Date.now() }], unread }));

/** The conversation with a contact, started if there is none yet. */
export function conversationWith(contactId: string) {
  const existing = useMessages.getState().conversations.find((c) => c.contactId === contactId);
  if (existing) return existing.id;
  const id = crypto.randomUUID();
  useMessages.setState((s) => ({
    conversations: [{ id, contactId, bubbles: [], pinned: false, unread: false }, ...s.conversations],
  }));
  return id;
}

/** Sends a message and lets the contact answer after a moment. Spotlight's Send Message uses this too. */
export function sendMessage(id: string, text: string) {
  const conversation = useMessages.getState().conversations.find((c) => c.id === id);
  const contact = conversation && contactById(conversation.contactId);
  if (!conversation) return;
  append(id, true, text, false);
  if (!contact) return;
  setTimeout(() => useTyping.setState({ typing: id }), 700);
  setTimeout(
    () => {
      const options = replyTo(text, contact);
      const reply = options[Math.floor(Math.random() * options.length)] ?? "👍";
      useTyping.setState((s) => ({ typing: s.typing === id ? null : s.typing }));
      const { wins, focusedId } = useWindows.getState();
      const reading = wins.find((w) => w.id === focusedId)?.appId === "messages";
      append(id, false, reply, !reading);
      if (!reading) notify("messages", fullName(contact), reply);
    },
    1800 + Math.random() * 1500,
  );
}
