import type { CSSProperties } from "react";
import { Fill, Svg, useUid } from "./AppIcons";

/* Icons for the apps added after the first ten, drawn on the same 100×100 grid in the same layered style. */

export function RemindersIcon() {
  const colors = ["#0a84ff", "#ff3b30", "#ff9f0a"];
  return (
    <Svg>
      <rect className="icon-bg" width="100" height="100" fill="#fff" />
      {colors.map((color, i) => (
        <g key={color}>
          <circle cx="27" cy={28 + i * 22} r="7.5" fill={color} />
          <circle cx="27" cy={28 + i * 22} r="3.2" fill="#fff" />
          <rect x="41" y={25 + i * 22} width="38" height="6" rx="3" fill="#d4d4da" />
        </g>
      ))}
    </Svg>
  );
}

export function ContactsIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#d8b48a" to="#a87b4f" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <rect x="18" y="14" width="64" height="72" rx="8" fill="#f6f1e9" />
      <rect x="18" y="14" width="10" height="72" rx="4" fill="#c99a6b" />
      <circle cx="55" cy="42" r="11" fill="#9a8f84" />
      <path d="M36 72c2-11 10-17 19-17s17 6 19 17z" fill="#9a8f84" />
      <g fill="#7b5634">
        <rect x="82" y="24" width="5" height="10" rx="2" />
        <rect x="82" y="40" width="5" height="10" rx="2" />
        <rect x="82" y="56" width="5" height="10" rx="2" />
      </g>
    </Svg>
  );
}

export function MailIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#5ec2ff" to="#1a6cf0" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <rect
        x="16"
        y="27"
        width="68"
        height="47"
        rx="7"
        fill="#fff"
        className="icon-glyph"
        style={{ "--tone": "#3b9bff" } as CSSProperties}
      />
      <path d="M18 31l32 24 32-24" fill="none" stroke="#c7dbf5" strokeWidth="5" strokeLinejoin="round" />
    </Svg>
  );
}

export function MessagesIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#6ef27f" to="#17c13b" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <path
        d="M50 20c-20 0-35 12-35 28 0 9 5 17 13 22-1 5-4 9-8 12 7 0 13-2 17-6 4 1 8 2 13 2 20 0 35-12 35-28S70 20 50 20z"
        fill="#fff"
        className="icon-glyph"
        style={{ "--tone": "#3ddc5c" } as CSSProperties}
      />
    </Svg>
  );
}

export function PhotosIcon() {
  const petals = ["#ff9f0a", "#ffd60a", "#a4e05b", "#34c7a0", "#30a8ff", "#7d6bff", "#d66bff", "#ff5d7d"];
  return (
    <Svg>
      <rect className="icon-bg" width="100" height="100" fill="#fff" />
      {petals.map((color, i) => (
        <ellipse
          key={color}
          cx="50"
          cy="31"
          rx="10.5"
          ry="17"
          fill={color}
          fillOpacity=".85"
          className="icon-blend"
          transform={`rotate(${i * 45} 50 50)`}
        />
      ))}
    </Svg>
  );
}

export function MapsIcon() {
  return (
    <Svg>
      <rect className="icon-bg" width="100" height="100" fill="#e9f1dc" />
      <path d="M0 62l40-22 60 34v26H0z" fill="#b7dd9b" />
      <path d="M58 0h14L44 100H30z" fill="#f7d77a" />
      <path d="M0 30l100 18v8L0 38z" fill="#fff" />
      <circle cx="66" cy="34" r="12" fill="#ff3b30" />
      <circle cx="66" cy="34" r="4.5" fill="#fff" />
    </Svg>
  );
}

export function ActivityMonitorIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#4a4a50" to="#1a1a1c" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <rect x="14" y="18" width="72" height="64" rx="8" fill="#0b0b0c" />
      <path
        d="M18 62h12l6-18 8 30 9-42 8 34 5-10h16"
        fill="none"
        stroke="#3cf06c"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function AppStoreIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#29c6ff" to="#1167ef" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <g
        stroke="#fff"
        strokeWidth="7"
        strokeLinecap="round"
        className="icon-stroke"
        style={{ "--tone": "#2f9bff" } as CSSProperties}
      >
        <path d="M43 24l24 42" />
        <path d="M57 24L33 66" />
        <path d="M25 66h50" />
      </g>
    </Svg>
  );
}

export function ClockIcon() {
  const ticks = Array.from({ length: 12 }, (_, i) => i);
  return (
    <Svg>
      <rect className="icon-bg" width="100" height="100" fill="#111" />
      <circle cx="50" cy="50" r="38" fill="#fff" />
      {ticks.map((i) => (
        <rect
          key={i}
          x="49"
          y="16"
          width="2"
          height={i % 3 ? 4 : 7}
          fill="#111"
          transform={`rotate(${i * 30} 50 50)`}
        />
      ))}
      <rect x="48" y="28" width="4" height="24" rx="2" fill="#111" transform="rotate(-50 50 50)" />
      <rect x="48.5" y="20" width="3" height="32" rx="1.5" fill="#111" transform="rotate(40 50 50)" />
      <rect x="49.5" y="18" width="1" height="38" fill="#ff9f0a" transform="rotate(160 50 50)" />
      <circle cx="50" cy="50" r="3" fill="#ff9f0a" />
    </Svg>
  );
}

export function WeatherIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#3fa2ff" to="#1766d6" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <circle cx="40" cy="40" r="16" fill="#ffd60a" />
      <path d="M33 74a14 14 0 0 1 3-28 18 18 0 0 1 34 4 12 12 0 0 1 2 24z" fill="#fff" />
    </Svg>
  );
}

export function StickiesIcon() {
  return (
    <Svg>
      <rect className="icon-bg" width="100" height="100" fill="#fff59d" />
      <rect x="0" y="0" width="100" height="16" fill="#f5e66a" />
      <g fill="#c9b94a">
        <rect x="16" y="32" width="64" height="5" rx="2.5" />
        <rect x="16" y="46" width="58" height="5" rx="2.5" />
        <rect x="16" y="60" width="44" height="5" rx="2.5" />
      </g>
      <path d="M72 100l28-28v28z" fill="#e6d55a" />
    </Svg>
  );
}

export function PhoneIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#7bf08a" to="#1fbf45" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <path
        d="M31 21c-7 3-11 10-9 19 5 20 19 34 39 39 9 2 16-2 19-9 1-3 0-6-3-8l-11-7c-3-2-6-1-8 1l-4 5c-9-4-15-10-19-19l5-4c2-2 3-5 1-8l-7-11c-1-2-2-1-3 2z"
        fill="#fff"
        stroke="#fff"
        strokeWidth="2"
        strokeLinejoin="round"
        className="icon-glyph icon-stroke"
        style={{ "--tone": "#3ddc5c" } as CSSProperties}
      />
    </Svg>
  );
}

/** An open notebook with a ribbon, in evening colours. */
export function JournalIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#8f7bff" to="#4a35c9" />
      <Fill id={`${u}l`} from="#ffe3ec" to="#ffa9c4" />
      <Fill id={`${u}r`} from="#ffffff" to="#dcd6ff" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <path d="M50 31c-9-7-20-9-32-7v46c12-2 23 0 32 7z" fill={`url(#${u}l)`} />
      <path d="M50 31c9-7 20-9 32-7v46c-12-2-23 0-32 7z" fill={`url(#${u}r)`} />
      <path d="M66 24.5v25l5-5 5 4.5V23.600z" fill="#ff5d7d" />
    </Svg>
  );
}

/** A game controller seen from above. */
export function GamesIcon() {
  const u = useUid();
  return (
    <Svg>
      <Fill id={`${u}b`} from="#ff9a62" to="#e8336d" />
      <rect className="icon-bg" width="100" height="100" fill={`url(#${u}b)`} />
      <path
        d="M33 31h34c12 0 18 9 20 23 2 12-1 20-8 20-6 0-9-5-13-11H34c-4 6-7 11-13 11-7 0-10-8-8-20 2-14 8-23 20-23z"
        fill="#fff"
        className="icon-glyph"
        style={{ "--tone": "#ff6f6a" } as CSSProperties}
      />
      <g fill="#c22a5b" className="icon-cut">
        <path d="M30 40h5v5h5v5h-5v5h-5v-5h-5v-5h5z" />
        <circle cx="66" cy="42.5" r="3.6" />
        <circle cx="73" cy="49.5" r="3.6" />
      </g>
    </Svg>
  );
}
