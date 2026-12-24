import { Check, ChevronRight, type LucideIcon } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { menuIcon } from "./menuIcons";

export interface MenuAction {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  /** Symbol before the label; the standard one for the label when left out, none when null. */
  icon?: LucideIcon | null;
  /** Turns the row into a submenu that opens to its right. */
  items?: MenuItem[];
  onSelect?: () => void;
}
export type MenuItem = MenuAction | "sep";

const iconOf = (item: MenuAction) => (item.icon === undefined ? menuIcon(item.label) : item.icon);

interface Props {
  items: MenuItem[];
  onClose: () => void;
  /** ArrowLeft inside a submenu hands focus back to its parent. */
  onBack?: () => void;
  autoFocus?: boolean;
  style?: CSSProperties;
  className?: string;
}

/** Keyboard-navigable dropdown shared by the menu bar, context menus and the Dock. */
export function MenuList({ items, onClose, onBack, autoFocus = true, style, className = "" }: Props) {
  const [active, setActive] = useState(-1);
  // A submenu opened from the keyboard takes focus; one opened by hovering leaves it with the parent.
  const [subFocused, setSubFocused] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  // A submenu that would run off the right edge of the screen opens to the left of its parent instead,
  // and any menu that would run off the bottom is nudged up.
  const submenu = onBack !== undefined;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (submenu && r.right > window.innerWidth - 4) {
      el.style.left = "auto";
      el.style.right = "100%";
    }
    if (r.bottom > window.innerHeight - 4) el.style.marginTop = `${window.innerHeight - 4 - r.bottom}px`;
  }, [submenu]);

  // The check mark and symbol columns only take up room in menus that use them.
  const actions = items.filter((item) => item !== "sep");
  const checks = actions.some((item) => item.checked !== undefined);
  const icons = actions.some((item) => iconOf(item));

  const highlight = (i: number) => {
    setActive(i);
    setSubFocused(false);
  };

  const step = (direction: 1 | -1) => {
    let i = active;
    for (let tries = 0; tries < items.length; tries++) {
      i = (i + direction + items.length) % items.length;
      const item = items[i];
      if (item && item !== "sep" && !item.disabled) return highlight(i);
    }
  };

  const select = (item: MenuAction) => {
    if (item.disabled || item.items) return;
    onClose();
    item.onSelect?.();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const item = items[active];
    if (e.key === "ArrowDown") step(1);
    else if (e.key === "ArrowUp") step(-1);
    else if (e.key === "ArrowRight" && item && item !== "sep" && item.items) setSubFocused(true);
    else if (e.key === "ArrowLeft" && onBack) onBack();
    else if (e.key === "Enter" && item && item !== "sep") select(item);
    else if (e.key === "Escape") onClose();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      className={`menu-panel ${className}`}
      style={style}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) => {
        if (item === "sep")
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: separators have no identity
            <hr key={`sep${i}`} className="mx-2 my-1 border-line" />
          );
        const Icon = iconOf(item);
        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: labels can repeat (Dock menus list window titles)
            key={`${i}:${item.label}`}
            role="menuitem"
            tabIndex={-1}
            aria-disabled={item.disabled}
            aria-haspopup={item.items ? "menu" : undefined}
            data-active={active === i}
            className="menu-item relative"
            onMouseEnter={() => highlight(i)}
            onMouseLeave={() => setActive(-1)}
            onClick={() => select(item)}
          >
            {checks && <span className="w-3">{item.checked && <Check size={12} strokeWidth={2.75} />}</span>}
            {icons && <span className="mr-0.5 w-4">{Icon && <Icon size={15} strokeWidth={1.9} />}</span>}
            <span className="flex-1 whitespace-nowrap">{item.label}</span>
            {item.shortcut && <span className="opacity-60 tracking-widest">{item.shortcut}</span>}
            {item.items && <ChevronRight size={13} className="opacity-60" />}
            {item.items && active === i && (
              <MenuList
                // Remounting moves focus into the submenu when it is entered from the keyboard.
                key={String(subFocused)}
                items={item.items}
                onClose={onClose}
                onBack={() => {
                  setSubFocused(false);
                  ref.current?.focus();
                }}
                autoFocus={subFocused}
                className="absolute top-[-6px] left-full"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
