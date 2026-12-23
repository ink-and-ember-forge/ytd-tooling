import { esc } from "./util.js";
import { kidsOf, has } from "../core/dom.js";
import { videoAddress, VIDEO_ALLOW } from "./programme.js";

// A video on its own, the full width of the text. Attributes an older page wrote on its video are kept as they were.
const KEPT = ["frameborder", "referrerpolicy", "width", "height", "loading"];

export default {
  id: "video",
  label: "Video",
  description: "A YouTube video across the full width of your text.",
  group: "Text",
  placement: "content",
  accepts: null,
  uses: ["media-text"],
  fields: [
    { type: "text", id: "video", label: "YouTube video address" },
    { type: "text", id: "title", label: "Video title", help: "A short name for the video, for people who use a screen reader. For example: Make the pledge." },
  ],
  defaults: () => ({ video: "", title: "" }),
  generateHTML: (v) => {
    const kept = KEPT.filter((a) => v.kept?.[a] != null).map((a) => ` ${a}="${esc(v.kept[a])}"`).join("");
    return `<div class="media-text__media"><iframe allow="${esc(v.kept?.allow ?? VIDEO_ALLOW)}" allowfullscreen="" src="${esc(videoAddress(v.video))}" title="Video: ${esc(v.title)}"${kept}></iframe></div>`;
  },
  match: (el) => has(el, "media-text__media") && kidsOf(el).length === 1 && kidsOf(el)[0].tagName === "IFRAME",
  parse: (el) => {
    const frame = kidsOf(el)[0];
    const kept = Object.fromEntries(["allow", ...KEPT].filter((a) => frame.hasAttribute(a)).map((a) => [a, frame.getAttribute(a)]));
    return { values: { video: frame.getAttribute("src") ?? "", title: (frame.getAttribute("title") ?? "").replace(/^Video:\s*/, ""), kept } };
  },
};
