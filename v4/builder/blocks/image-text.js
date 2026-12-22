import { esc } from "./util.js";
import { videoAddress, VIDEO_ALLOW } from "./programme.js";
import { kidsOf, has, innerOf } from "../core/dom.js";

// A picture beside text, or a YouTube video in the picture's place. The video has no picture: its title is what screen readers say.
const hasVideo = (v) => !!String(v.video ?? "").trim();
export default {
  id: "image-text",
  label: "Picture with text",
  description: "A picture, or a YouTube video, beside your text.",
  group: "Text",
  placement: "content",
  accepts: null,
  uses: ["image-text-section"],
  fields: [
    { type: "picture", id: "image", label: "Picture", showIf: (v) => !hasVideo(v) },
    { type: "text", id: "video", label: "YouTube video address (optional)", help: "Leave this blank to use a picture. To show a video instead, paste the YouTube address here." },
    { type: "text", id: "videoTitle", label: "Video title", help: "A short name for the video, for people who use a screen reader. For example: Welcome to the programme.", showIf: hasVideo },
    { type: "rich-text", id: "body", label: "Text" },
  ],
  defaults: () => ({ image: { src: "", alt: "" }, video: "", videoTitle: "", body: "<p>Write your text here.</p>" }),
  generateHTML: (v) => {
    const media = hasVideo(v)
      ? `<iframe allow="${VIDEO_ALLOW}" allowfullscreen="" frameborder="0" referrerpolicy="strict-origin-when-cross-origin" src="${esc(videoAddress(v.video))}" title="${esc(v.videoTitle)}"></iframe>`
      : `<img src="${esc(v.image.src)}" alt="${esc(v.image.alt)}" style="width:100%" />`;
    return `<div class="image-text-section">${media}<div>${v.body}</div></div>`;
  },
  match: (el) => has(el, "image-text-section") && kidsOf(el).length === 2 && ["IMG", "IFRAME"].includes(kidsOf(el)[0].tagName) && kidsOf(el)[1].tagName === "DIV",
  parse: (el) => {
    const [media, div] = kidsOf(el);
    const body = innerOf(kidsOf(div));
    if (media.tagName === "IFRAME") return { values: { image: { src: "", alt: "" }, video: media.getAttribute("src") ?? "", videoTitle: media.getAttribute("title") ?? "", body } };
    return { values: { image: { src: media.getAttribute("src") ?? "", alt: media.getAttribute("alt") ?? "" }, video: "", videoTitle: "", body } };
  },
};
