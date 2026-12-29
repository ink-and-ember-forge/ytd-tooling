// A short name for a block in the outline: its heading or first words, so a list of blocks is readable.
import { BLOCKS } from "../blocks/index.js";

const strip = (html) => String(html).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const clip = (s, n = 42) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function summarise(node, registry = BLOCKS) {
  const v = node.values;
  const text =
    v.title || v.heading || v.intro || (v.cards?.[0]?.title) || (v.items?.[0]?.label) || (typeof v.html === "string" ? v.html : "") || v.body || "";
  return clip(strip(text).replace(/\*/g, "")); // headings mark highlighted words with asterisks
}
