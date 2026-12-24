import type { Battery } from "../os/battery";

/** The menu bar battery: a rounded shell filled to the level, with a bolt while charging. */
export function BatteryIcon({ level, charging }: Battery) {
  const low = level <= 0.2 && !charging;
  return (
    <svg viewBox="0 0 27 13" width="27" height="13" aria-hidden="true">
      <rect
        x="0.6"
        y="0.6"
        width="22.8"
        height="11.8"
        rx="3.7"
        fill="none"
        stroke="currentColor"
        strokeOpacity=".45"
        strokeWidth="1.1"
      />
      <path d="M24.8 4.3c1 .3 1.5 1.2 1.5 2.2s-.5 1.9-1.5 2.2z" fill="currentColor" fillOpacity=".5" />
      <rect
        x="2.1"
        y="2.1"
        width={Math.max(2.5, 19.8 * level)}
        height="8.8"
        rx="2.4"
        fill={low ? "#ff3b30" : "currentColor"}
      />
      {charging && (
        <path
          d="M13.4 0.6 8.3 7.2h3.4l-1.2 5.2 5.3-6.9h-3.5z"
          fill="currentColor"
          stroke="var(--bolt-edge)"
          strokeWidth="1.3"
          paintOrder="stroke"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
