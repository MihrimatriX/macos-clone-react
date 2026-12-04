import { create } from "zustand";
import { persist } from "zustand/middleware";

/** The address book shared by Contacts, Mail and Messages. Every person here is fictional. */
export interface Contact {
  id: string;
  first: string;
  last: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  birthday: string;
  notes: string;
}

const person = (
  id: string,
  first: string,
  last: string,
  company: string,
  phone: string,
  email: string,
  extra: Partial<Contact> = {},
): Contact => ({
  id,
  first,
  last,
  company,
  phone,
  email,
  address: "",
  birthday: "",
  notes: "",
  ...extra,
});

export const SEED_CONTACTS: Contact[] = [
  person("c-ada", "Ada", "Yılmaz", "Northwind Labs", "+90 532 000 0101", "ada@northwind.example", {
    address: "Moda Cd. 12, Kadıköy, İstanbul",
    birthday: "1992-03-14",
  }),
  person("c-mert", "Mert", "Kaya", "Kaya Design", "+90 533 000 0202", "mert@kayadesign.example"),
  person("c-lena", "Lena", "Fischer", "Bergwerk GmbH", "+49 151 0000 0303", "lena.fischer@bergwerk.example", {
    address: "Torstraße 40, Berlin",
  }),
  person("c-sam", "Sam", "Okafor", "", "+44 7700 900404", "sam.okafor@mail.example", { birthday: "1988-11-02" }),
  person("c-yuki", "Yuki", "Tanaka", "Kumo Studio", "+81 90 0000 0505", "yuki@kumo.example"),
  person("c-elif", "Elif", "Demir", "Bosphorus Bank", "+90 534 000 0606", "elif.demir@bosphorus.example"),
  person("c-team", "Team", "Updates", "macOS Web", "", "hello@macosweb.example", { notes: "Product news." }),
];

export const useContacts = create<{ contacts: Contact[] }>()(
  persist(() => ({ contacts: SEED_CONTACTS }), { name: "contacts" }),
);

export const fullName = (c: Pick<Contact, "first" | "last" | "company">) =>
  `${c.first} ${c.last}`.trim() || c.company || "No Name";

export const initials = (c: Pick<Contact, "first" | "last">) =>
  `${c.first[0] ?? ""}${c.last[0] ?? ""}`.toUpperCase() || "?";

/** A stable avatar colour per person. */
export const avatarColor = (id: string) =>
  `hsl(${[...id].reduce((sum, ch) => sum * 31 + ch.charCodeAt(0), 3) % 360} 45% 55%)`;

export const contactById = (id: string) => useContacts.getState().contacts.find((c) => c.id === id);
