import { Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { endCall, toggleCallMute, useCall } from "../apps/phone/store";
import { fullName, useContacts } from "../os/contacts";
import { formatLeft, useNow } from "../os/timer";
import { useWindows } from "../os/windows";
import { ContactAvatar } from "../ui/ContactAvatar";

/** The floating glass card of the call in progress, top right, above every window. */
export function CallHud() {
  const call = useCall((s) => s.call);
  const contact = useContacts((s) => s.contacts.find((c) => c.id === call?.contactId));
  const now = useNow(call !== null);
  return (
    <AnimatePresence>
      {call && (
        <motion.section
          aria-label="Call"
          initial={{ opacity: 0, y: -20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.96 }}
          transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
          className="glass-thick fixed top-10 right-2 z-[2500] flex w-[340px] items-center gap-3 rounded-[28px] p-3"
        >
          <button
            type="button"
            aria-label="Show in Phone"
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
            onClick={() => useWindows.getState().open("phone")}
          >
            <ContactAvatar contact={contact ?? { id: call.number, first: "#", last: "" }} size={42} />
            <span className="min-w-0">
              <b className="block truncate font-semibold text-[14px]">{contact ? fullName(contact) : call.number}</b>
              <span className="flex items-center gap-1 text-muted text-xs tabular-nums">
                <Phone size={10} fill="currentColor" />
                {call.answeredAt ? formatLeft(now - call.answeredAt) : "Calling…"}
              </span>
            </span>
          </button>
          <button
            type="button"
            aria-label={call.muted ? "Unmute" : "Mute"}
            aria-pressed={call.muted}
            className={`grid size-9 place-items-center rounded-full ${call.muted ? "bg-white text-black" : "bg-selected"}`}
            onClick={toggleCallMute}
          >
            {call.muted ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
          <button
            type="button"
            aria-label="End call"
            className="grid size-9 place-items-center rounded-full bg-[#ff3b30] text-white"
            onClick={endCall}
          >
            <PhoneOff size={16} />
          </button>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
