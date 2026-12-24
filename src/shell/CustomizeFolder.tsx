import { motion } from "motion/react";
import { create } from "zustand";
import { TAGS, useFs } from "../os/fs";
import { NodeGlyph } from "../ui/FileIcon";

const useCustomize = create<{ id: string | null }>()(() => ({ id: null }));
export const customizeFolder = (id: string) => useCustomize.setState({ id });

const EMOJI = "⭐️ ❤️ 🔥 🎉 📌 💼 🎓 🏠 ✈️ 🎵 🎬 📷 🎨 🎮 ⚽️ 📚 🧪 💡 🔒 💰 🛒 🍕 ☕️ 🌿 🐱 🐶 🚀 🌙 ☀️ 👩‍💻".split(" ");

/** Customize Folder…: a colour and an emoji, shown on the folder everywhere it appears. */
export function CustomizeFolder() {
  const id = useCustomize((s) => s.id);
  const node = useFs((s) => (id ? s.nodes[id] : undefined));
  const { setTags, setEmblem } = useFs.getState();
  const close = () => useCustomize.setState({ id: null });
  if (!node) return null;
  const color = node.tags?.[0];
  const rest = (node.tags ?? []).slice(1);
  return (
    <>
      <div className="fixed inset-0 z-[3000]" onMouseDown={close} />
      <motion.section
        aria-label={`Customize ${node.name}`}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="glass-thick fixed top-[22vh] left-1/2 z-[3001] flex w-[330px] -translate-x-1/2 flex-col items-center gap-3 rounded-[28px] p-4"
        onKeyDown={(e) => e.key === "Escape" && close()}
      >
        <span className="size-24">
          <NodeGlyph node={node} />
        </span>
        <b className="font-semibold">{node.name}</b>
        <div className="flex gap-2">
          {Object.entries(TAGS).map(([tag, value]) => (
            <button
              key={tag}
              type="button"
              aria-label={tag}
              aria-pressed={color === tag}
              className={`size-6 rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.2)] ${color === tag ? "ring-2 ring-accent ring-offset-2 ring-offset-transparent" : ""}`}
              style={{ background: value }}
              onClick={() => setTags(node.id, color === tag ? rest : [tag, ...rest.filter((t) => t !== tag)])}
            />
          ))}
        </div>
        <div className="grid grid-cols-10 gap-0.5">
          {EMOJI.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={emoji}
              aria-pressed={node.emblem === emoji}
              className={`grid size-7 place-items-center rounded-[8px] text-[17px] ${node.emblem === emoji ? "bg-selected" : "hover:bg-hover"}`}
              onClick={() => setEmblem(node.id, node.emblem === emoji ? undefined : emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
        <div className="flex w-full justify-end gap-2">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setTags(node.id, rest);
              setEmblem(node.id, undefined);
            }}
          >
            Reset
          </button>
          <button type="button" className="btn-primary" onClick={close}>
            Done
          </button>
        </div>
      </motion.section>
    </>
  );
}
