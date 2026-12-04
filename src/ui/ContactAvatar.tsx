import { avatarColor, type Contact, initials } from "../os/contacts";

/** Initials on a colour picked from the person's id, as Contacts shows people without a photo. */
export function ContactAvatar({ contact, size }: { contact: Pick<Contact, "id" | "first" | "last">; size: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-gradient-to-b font-semibold text-white"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: `linear-gradient(to bottom, color-mix(in srgb, ${avatarColor(contact.id)} 80%, white), ${avatarColor(contact.id)})`,
      }}
    >
      {initials(contact)}
    </span>
  );
}
