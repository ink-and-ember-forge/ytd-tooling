// The parts of a Programme page. The Programme layout is fixed (see core/shells.js), so these blocks belong to it alone:
// `page: "programme"` keeps them out of the block library and out of the importer on every other page.
import { esc, slugify } from "./util.js";
import { kidsOf, has, textOf, innerOf } from "../core/dom.js";

const ICON = ' <i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i>';

const heading = { type: "text", id: "title", label: "Heading" };
const navLabel = {
  type: "text", id: "navLabel", label: "Name in the links under the banner",
  help: "The short name for this section in the row of links under the banner. Leave blank to leave this section out of that row.",
};

// Every section can sit in the row of links under the banner. The link name is made from that name.
const resolve = (node, ctx) => {
  const v = node.values;
  if (!v.navLabel) return { id: "" };
  const id = ctx.ids.claim(slugify(v.navLabel));
  ctx.toc.push({ id, label: v.navLabel });
  return { id };
};
const idAttr = (info) => (info.id ? ` id="${info.id}"` : "");
const isSection = (el) => el.tagName === "SECTION" && el.firstElementChild?.tagName === "H2";
const common = (el, ctx) => {
  const title = textOf(el.firstElementChild);
  const label = el.id ? ctx.tocLabels?.get(el.id) ?? "" : "";
  return { title, navLabel: label };
};

// A heading and some text.
export const programmeSection = {
  id: "programme-section",
  page: "programme",
  label: "Programme section",
  description: "A heading with text under it.",
  group: "Programme",
  placement: "programme",
  accepts: null,
  uses: [],
  fields: [heading, navLabel, { type: "rich-text", id: "body", label: "Text" }],
  defaults: () => ({ title: "New section", navLabel: "", body: "<p></p>" }),
  resolve,
  generateHTML: (v, ctx, children, info) => `<section${idAttr(info)}><h2>${esc(v.title)}</h2>${v.body}</section>`,
  match: (el) => isSection(el) && !has(el, "quotes") && !el.querySelector(":scope > a.btn"),
  parse: (el, ctx) => ({ values: { ...common(el, ctx), body: innerOf(kidsOf(el).slice(1)) } }),
};

// People: each is a Picture beside text block in the profile style.
export const programmePeople = {
  id: "programme-people",
  page: "programme",
  label: "People or organisations",
  description: "A heading with a profile for each person or organisation.",
  group: "Programme",
  placement: "programme",
  accepts: ["media-text"],
  uses: [],
  fields: [heading, navLabel],
  addLabel: "+ Add a profile",
  addValues: () => ({ variant: "profile", heading: "Name", body: "<p>[Write one or two sentences about this person and their role.]</p>" }),
  defaults: () => ({ title: "Who is part of the team?", navLabel: "" }),
  starter: () => [{ type: "media-text", values: { variant: "profile", heading: "Name", body: "<p>[Write one or two sentences about this person and their role.]</p>" } }],
  resolve,
  generateHTML: (v, ctx, children, info) => `<section${idAttr(info)}><h2>${esc(v.title)}</h2>${children}</section>`,
  match: (el) => isSection(el) && kidsOf(el).length > 1 && kidsOf(el).slice(1).every((c) => has(c, "media-text--profile")),
  parse: (el, ctx) => ({ values: common(el, ctx), childEls: kidsOf(el).slice(1), childType: "media-text" }),
};

// One quote: who said it, and what.
// A quote is written, or it is a video of the person speaking. A video has no quotation text: the role is its caption and gives the
// video its name for screen readers ("Video: Staff nurse").
const VIDEO_ALLOW = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";

// Editors may paste the address from the browser bar or a Share button. YouTube only plays inside a page from its embed address, so the
// other two forms are turned into it. An embed address (or anything else) is left as it is.
export function videoAddress(url) {
  const u = String(url ?? "").trim();
  const id = u.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?(?:[^#]*&)?v=|youtu\.be\/)([\w-]{6,})/i)?.[1];
  return id ? `https://www.youtube.com/embed/${id}` : u;
}

export const quote = {
  id: "quote",
  page: "programme",
  label: "Quote",
  description: "What one person said, written or as a video, and their role.",
  group: "Programme",
  placement: "internal",
  accepts: null,
  uses: [],
  fields: [
    { type: "text", id: "role", label: "Their role", help: "For example Staff nurse. A name is not needed." },
    { type: "text", id: "video", label: "YouTube video address (optional)", help: "Leave this blank for a written quote. To show a video instead, paste the YouTube address here." },
    { type: "text", id: "text", label: "What they said", help: "Leave the quotation marks out. They are added for you.", showIf: (v) => !v.video },
  ],
  defaults: () => ({ role: "Role title", video: "", text: "[What the participant said.]" }),
  generateHTML: (v) =>
    v.video
      ? `<figure><figcaption>${esc(v.role)}</figcaption><div class="media-text__media"> <iframe allow="${VIDEO_ALLOW}" allowfullscreen src="${esc(videoAddress(v.video))}" title="Video: ${esc(v.role)}"></iframe></div></figure>`
      : `<figure><figcaption>${esc(v.role)}</figcaption><blockquote><p>"${esc(v.text)}"</p></blockquote></figure>`,
  match: (el) =>
    el.tagName === "FIGURE" && el.firstElementChild?.tagName === "FIGCAPTION" && (!!el.querySelector(":scope > blockquote > p") || !!el.querySelector(":scope > .media-text__media > iframe")),
  parse: (el) => {
    const iframe = el.querySelector(":scope > .media-text__media > iframe");
    const role = textOf(el.firstElementChild);
    if (iframe) return { values: { role, video: iframe.getAttribute("src") ?? "", text: "" } };
    return { values: { role, video: "", text: textOf(el.querySelector("blockquote > p")).replace(/^"|"$/g, "") } };
  },
};

export const programmeQuotes = {
  id: "programme-quotes",
  page: "programme",
  label: "Quotes",
  description: "A heading with quotes from people who took part.",
  group: "Programme",
  placement: "programme",
  accepts: ["quote"],
  uses: ["quotes"],
  fields: [heading, navLabel],
  addLabel: "+ Add a quote",
  defaults: () => ({ title: "What participants are saying?", navLabel: "" }),
  starter: () => [{ type: "quote" }, { type: "quote" }],
  resolve,
  generateHTML: (v, ctx, children, info) => `<section${idAttr(info)} class="quotes"><h2>${esc(v.title)}</h2>${children}</section>`,
  match: (el) => isSection(el) && has(el, "quotes") && kidsOf(el).length > 1 && kidsOf(el).slice(1).every((c) => c.tagName === "FIGURE"),
  parse: (el, ctx) => ({ values: common(el, ctx), childEls: kidsOf(el).slice(1), childType: "quote" }),
};

// How to apply: text, then one button that opens the application form in a new tab.
export const programmeApply = {
  id: "programme-apply",
  page: "programme",
  label: "How to apply",
  description: "A heading, text, and the Apply now button.",
  group: "Programme",
  placement: "programme",
  accepts: null,
  uses: ["btn", "btn--sm"],
  fields: [
    heading,
    navLabel,
    { type: "rich-text", id: "body", label: "Text" },
    { type: "text", id: "buttonLabel", label: "Button text" },
    { type: "text", id: "buttonUrl", label: "Web address of the application form" },
  ],
  defaults: () => ({ title: "How do I apply?", navLabel: "", body: "<p></p>", buttonLabel: "Apply now", buttonUrl: "#placeholder" }),
  resolve,
  generateHTML: (v, ctx, children, info) =>
    `<section${idAttr(info)}><h2>${esc(v.title)}</h2>${v.body}<a href="${esc(v.buttonUrl)}" class="btn btn--sm" target="_blank" rel="noopener noreferrer">${esc(v.buttonLabel)}${ICON}</a></section>`,
  match: (el) => isSection(el) && !has(el, "quotes") && el.lastElementChild?.tagName === "A" && has(el.lastElementChild, "btn") && has(el.lastElementChild, "btn--sm"),
  parse: (el, ctx) => {
    const kids = kidsOf(el);
    const a = kids.pop();
    const copy = a.cloneNode(true);
    copy.querySelectorAll("i").forEach((n) => n.remove());
    return { values: { ...common(el, ctx), body: innerOf(kids.slice(1)), buttonLabel: copy.textContent.trim(), buttonUrl: a.getAttribute("href") ?? "" } };
  },
};

export const PROGRAMME_BLOCKS = [programmeApply, programmeQuotes, programmePeople, quote, programmeSection];

const prompt = (s) => `<p>[${s}]</p>`;

// The sections a new Programme page starts with, in order. The headings are the house wording; the text is a prompt to replace.
export const PROGRAMME_STARTER = [
  { type: "programme-section", values: { title: "Programme overview", navLabel: "Overview", body: prompt("Write a short introduction: who this programme is for and what it offers.") } },
  { type: "programme-section", values: { title: "What is the programme format?", navLabel: "Structure", body: prompt("Describe how the programme is organised and delivered.") } },
  { type: "programme-section", values: { title: "What are the programme topics?", body: prompt("List the topics the programme covers.") } },
  { type: "programme-section", values: { title: "Who is the programme for?", navLabel: "Eligibility", body: prompt("Say who can take part.") } },
  { type: "programme-section", values: { title: "What is the time requirement?", body: prompt("Say how much time the programme takes.") } },
  { type: "programme-section", values: { title: "What will I achieve?", navLabel: "Outcomes", body: prompt("List what learners will be able to do at the end.") } },
  { type: "programme-section", values: { title: "What certification will I receive?", body: prompt("Say what learners receive when they finish.") } },
  { type: "programme-people", values: { title: "Who is part of the team?", navLabel: "Educators" } },
  { type: "programme-people", values: { title: "Who provides the course?" } },
  { type: "programme-quotes", values: { title: "What participants are saying?", navLabel: "Stories" } },
  { type: "programme-apply", values: { title: "How do I apply?", navLabel: "Apply", body: prompt("Say how to apply and when applications close.") } },
  { type: "programme-section", values: { title: "What happens after I enrol?", body: prompt("Say what happens next, and who to contact with questions.") } },
];
