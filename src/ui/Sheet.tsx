import { motion } from "motion/react";
import type { ReactNode } from "react";

/**
 * Modal panel that drops from beneath a window's title bar, scoped to that window.
 * Unified windows set --sheet-top so the sheet clears their 52px toolbar.
 * With `centered` it is app-modal instead: centred on the whole screen over a dimmed desktop.
 */
export function Sheet({
  children,
  width = 360,
  centered = false,
  className = "p-5",
}: {
  children: ReactNode;
  width?: number;
  centered?: boolean;
  className?: string;
}) {
  return (
    <div
      className={
        centered
          ? "fixed inset-0 z-[2500] grid place-items-center bg-black/10"
          : "absolute inset-0 z-30 flex justify-center bg-black/15 pt-[var(--sheet-top,0px)]"
      }
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        initial={centered ? { scale: 0.94, opacity: 0 } : { y: -24, opacity: 0 }}
        animate={centered ? { scale: 1, opacity: 1 } : { y: 0, opacity: 1 }}
        transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
        className={`glass-thick h-fit max-w-[92%] rounded-[24px] ${centered ? "" : "mt-2"} ${className}`}
        style={{ width }}
      >
        {children}
      </motion.div>
    </div>
  );
}
