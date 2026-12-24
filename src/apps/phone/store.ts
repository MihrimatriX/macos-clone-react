import { create } from "zustand";
import { persist } from "zustand/middleware";
import { SEED_CONTACTS } from "../../os/contacts";

export interface CallRecord {
  id: string;
  number: string;
  contactId?: string;
  direction: "in" | "out";
  missed: boolean;
  at: number;
  /** Seconds talked. */
  length: number;
}

export interface Voicemail {
  id: string;
  number: string;
  contactId?: string;
  at: number;
  length: number;
  text: string;
  heard: boolean;
}

export interface LiveCall {
  number: string;
  contactId?: string;
  startedAt: number;
  /** Set once the other side picks up. */
  answeredAt: number | null;
  muted: boolean;
}

const ago = (hours: number) => Date.now() - hours * 3_600_000;
const seed = (
  contactId: string,
  direction: "in" | "out",
  hours: number,
  length: number,
  missed = false,
): CallRecord => ({
  id: crypto.randomUUID(),
  number: SEED_CONTACTS.find((c) => c.id === contactId)?.phone ?? "",
  contactId,
  direction,
  missed,
  at: ago(hours),
  length,
});

export const usePhone = create<{ calls: CallRecord[]; voicemail: Voicemail[]; favorites: string[] }>()(
  persist(
    () => ({
      calls: [
        seed("c-ada", "in", 2, 0, true),
        seed("c-mert", "out", 5, 184),
        seed("c-sam", "in", 27, 642),
        { ...seed("", "in", 49, 0, true), contactId: undefined, number: "+44 20 7946 0958" },
        seed("c-lena", "out", 73, 58),
      ],
      voicemail: [
        {
          id: "vm-1",
          number: "+81 90 0000 0505",
          contactId: "c-yuki",
          at: ago(30),
          length: 14,
          text: "Hi, it's Yuki. The final icon set is on its way. Call me back when you have had a look. Bye!",
          heard: false,
        },
      ] as Voicemail[],
      favorites: ["c-ada", "c-mert", "c-sam"],
    }),
    { name: "phone" },
  ),
);

/** The call in progress. It belongs to the whole desktop: the window can close and the call goes on. */
export const useCall = create<{ call: LiveCall | null }>()(() => ({ call: null }));

let pickup: ReturnType<typeof setTimeout> | undefined;

/** Starts a call. Nobody is really dialled: the other side "answers" after a few rings. */
export function startCall(number: string, contactId?: string) {
  if (useCall.getState().call) endCall();
  useCall.setState({ call: { number, contactId, startedAt: Date.now(), answeredAt: null, muted: false } });
  pickup = setTimeout(() => useCall.setState((s) => ({ call: s.call && { ...s.call, answeredAt: Date.now() } })), 3000);
}

export function endCall() {
  clearTimeout(pickup);
  const { call } = useCall.getState();
  if (!call) return;
  const record: CallRecord = {
    id: crypto.randomUUID(),
    number: call.number,
    contactId: call.contactId,
    direction: "out",
    missed: false,
    at: call.startedAt,
    length: call.answeredAt ? Math.round((Date.now() - call.answeredAt) / 1000) : 0,
  };
  usePhone.setState((s) => ({ calls: [record, ...s.calls].slice(0, 200) }));
  useCall.setState({ call: null });
}

export const toggleCallMute = () => useCall.setState((s) => ({ call: s.call && { ...s.call, muted: !s.call.muted } }));
