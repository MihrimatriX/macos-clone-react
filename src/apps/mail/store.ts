import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useContacts } from "../../os/contacts";
import { notify } from "../../os/notify";
import { useSettings } from "../../os/settings";

export type Box = "inbox" | "flagged" | "drafts" | "sent" | "junk" | "trash" | "archive";
export interface Message {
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

export const ME = "me@macosweb.example";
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

export const useMail = create<{ messages: Message[] }>()(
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

export interface Draft {
  to: string;
  subject: string;
  body: string;
}

/** Files a message under Sent; known contacts write back after a little while. Nothing leaves the browser. */
export function sendMail(draft: Draft) {
  const { userName } = useSettings.getState();
  const sent = mail(userName, ME, draft.subject || "(No Subject)", draft.body, 0, {
    box: "sent",
    to: draft.to,
    read: true,
  });
  useMail.setState((s) => ({ messages: [sent, ...s.messages] }));
  const contact = useContacts.getState().contacts.find((c) => c.email && draft.to.includes(c.email));
  if (!contact) return;
  setTimeout(() => {
    const quoted = draft.body.split("\n").join("\n> ");
    const reply = mail(
      `${contact.first} ${contact.last}`.trim(),
      contact.email,
      `Re: ${sent.subject}`,
      `Hi ${userName},\n\nThanks for your message — got it! I'll get back to you with details soon.\n\n${contact.first}\n\n> ${quoted}`,
      0,
    );
    useMail.setState((s) => ({ messages: [reply, ...s.messages] }));
    notify("mail", reply.fromName, reply.subject);
  }, 5000);
}
