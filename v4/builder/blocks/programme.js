// The parts of a Programme page. The Programme layout is fixed (see core/shells.js), so these blocks belong to it alone:
// `page: "programme"` keeps them out of the block library and out of the importer on every other page.
import { esc, slugify, newTabAttrs, NEW_TAB_TAIL } from "./util.js";
import { kidsOf, has, textOf, innerOf } from "../core/dom.js";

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
export const VIDEO_ALLOW = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";

// Editors may paste the address from the browser bar or a Share button. YouTube only plays inside a page from its embed address, so the
// other two forms are turned into it. An embed address (or anything else) is left as it is.
export function videoAddress(url) {
  const u = String(url ?? "").trim();
  const id = u.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?(?:[^#]*&)?v=|youtu\.be\/)([\w-]{6,})/i)?.[1];
  return id ? `https://www.youtube.com/embed/${id}` : u;
}

// One opening mark on the first paragraph and one closing mark on the last.
const quoteParagraphs = (text) => {
  const paras = String(text ?? "").split(/\n/).map((p) => p.trim()).filter(Boolean);
  if (!paras.length) paras.push("");
  return paras.map((p, i) => `<p>${i === 0 ? '"' : ""}${esc(p)}${i === paras.length - 1 ? '"' : ""}</p>`).join("");
};

export const quote = {
  id: "quote",
  page: "programme",
  anyPage: true, // also used by the Quotes block on other pages
  label: "Quote",
  description: "What one person said, written or as a video, and their role.",
  group: "Programme",
  placement: "internal",
  accepts: null,
  uses: [],
  fields: [
    { type: "text", id: "role", label: "Label (optional)", help: "A short line above the quote: the person's role, such as Staff nurse, or a topic. A name is not needed." },
    { type: "text", id: "video", label: "YouTube video address (optional)", help: "Leave this blank for a written quote. To show a video instead, paste the YouTube address here." },
    { type: "textarea", id: "text", label: "What they said", help: "Leave the quotation marks out. They are added for you. Press Enter to start a new paragraph.", showIf: (v) => !v.video },
  ],
  defaults: () => ({ role: "Role title", video: "", text: "[What the participant said.]" }),
  generateHTML: (v) => {
    const label = String(v.role ?? "").trim();
    const caption = label ? `<figcaption>${esc(v.role)}</figcaption>` : "";
    return v.video
      ? `<figure>${caption}<div class="media-text__media"> <iframe allow="${VIDEO_ALLOW}" allowfullscreen src="${esc(videoAddress(v.video))}" title="Video: ${esc(label || "quote")}"></iframe></div></figure>`
      : `<figure>${caption}<blockquote>${quoteParagraphs(v.text)}</blockquote></figure>`;
  },
  match: (el) => el.tagName === "FIGURE" && (!!el.querySelector(":scope > blockquote > p") || !!el.querySelector(":scope > .media-text__media > iframe")),
  parse: (el) => {
    const iframe = el.querySelector(":scope > .media-text__media > iframe");
    const role = textOf(el.querySelector(":scope > figcaption"));
    if (iframe) return { values: { role, video: iframe.getAttribute("src") ?? "", text: "" } };
    const paras = [...el.querySelectorAll(":scope > blockquote > p")].map(textOf);
    paras[0] = paras[0].replace(/^"/, "");
    paras[paras.length - 1] = paras[paras.length - 1].replace(/"$/, "");
    return { values: { role, video: "", text: paras.join("\n\n") } };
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

// How to apply. Open: text, then one button that opens the application form in a new tab. Closed: one fixed sentence (and, if the
// editor wants, when the next cohort is expected), with or without an "express your interest" button. The Applications fact at the top
// of the page follows this choice (see applicationsFact in core/serialize.js).
export const CLOSED_TEXT = "Applications are now closed.";
const COHORT_START = "The next cohort is expected to start";
const statusOf = (v) => v.status || "open";
const isOpen = (v) => statusOf(v) === "open";
const isClosed = (v) => !isOpen(v);
const newTabButton = (url, label) => `<a href="${esc(url)}" class="btn btn--sm"${newTabAttrs(url)}>${esc(label)}${NEW_TAB_TAIL}</a>`;
// "in June 2027." and "in June 2027" both finish the sentence the same way.
const cohortSentence = (text) => {
  const t = String(text ?? "").trim().replace(/[.\s]+$/, "");
  return t ? ` ${COHORT_START} ${esc(t)}.` : "";
};
// The cohorts shown under the Apply now button. The labels are the template's words.
const cohortList = (cohorts) =>
  `<ul class="cohorts">${cohorts
    .map((c) => {
      const facts = [["Date", c.date], ["Location", c.location]].filter(([, value]) => value).map(([label, value]) => `<strong>${label}: </strong>${esc(value)}`);
      return `<li><strong>${esc(c.name)}</strong><span>${facts.join("<br />")}</span></li>`;
    })
    .join("")}</ul>`;
const readCohorts = (ul) =>
  kidsOf(ul).map((li) => {
    const [name, facts] = kidsOf(li);
    const value = (label) => {
      const strong = [...(facts?.querySelectorAll("strong") ?? [])].find((s) => textOf(s) === `${label}:`);
      return (strong?.nextSibling?.nodeType === 3 ? strong.nextSibling.nodeValue : "").replace(/\s+/g, " ").trim();
    };
    return { name: textOf(name), date: value("Date"), location: value("Location") };
  });
const isApplyButton = (el) => el.tagName === "A" && has(el, "btn") && has(el, "btn--sm");
const cohortsOf = (el) => (el.lastElementChild?.tagName === "UL" && has(el.lastElementChild, "cohorts") ? el.lastElementChild : null);

const closedParagraph = (el) => {
  const p = kidsOf(el)[1];
  return p?.tagName === "P" && textOf(p).startsWith(CLOSED_TEXT) ? p : null;
};

export const programmeApply = {
  id: "programme-apply",
  page: "programme",
  label: "How to apply",
  description: "A heading, then how to apply: the Apply now button, or that applications are closed.",
  group: "Programme",
  placement: "programme",
  accepts: null,
  uses: ["btn", "btn--sm", "cohorts"],
  fields: [
    heading,
    navLabel,
    {
      type: "select", id: "status", label: "Applications are",
      options: [
        { value: "open", label: "Open (with an Apply now button)" },
        { value: "closed", label: "Closed" },
        { value: "closed-interest", label: "Closed, with an expression of interest button" },
      ],
    },
    { type: "rich-text", id: "body", label: "Text", showIf: isOpen },
    { type: "text", id: "buttonLabel", label: "Button text", showIf: isOpen },
    { type: "text", id: "buttonUrl", label: "Web address of the application form", showIf: isOpen },
    { type: "rich-text", id: "cohortIntro", label: "Text above the dates", help: "Only shown when there is at least one cohort below.", showIf: isOpen },
    {
      type: "list", id: "cohorts", label: "Cohorts", addLabel: "+ Add cohort", itemLabel: "Cohort", showIf: isOpen,
      item: [
        { type: "text", id: "name", label: "Name", help: "For example Cohort 10." },
        { type: "text", id: "date", label: "Date" },
        { type: "text", id: "location", label: "Location" },
      ],
    },
    {
      type: "text", id: "nextCohort", label: "The next cohort is expected to start\u2026", showIf: isClosed,
      help: "Finish the sentence, for example in June 2027 or in autumn 2027. Leave this blank to leave the sentence out.",
    },
    { type: "text", id: "interestLabel", label: "Button text", showIf: (v) => statusOf(v) === "closed-interest" },
    { type: "text", id: "interestUrl", label: "Web address for expressing interest", showIf: (v) => statusOf(v) === "closed-interest", help: "It opens in a new tab." },
  ],
  defaults: () => ({ title: "How do I apply?", navLabel: "", status: "open", body: "<p></p>", buttonLabel: "Apply now", buttonUrl: "#placeholder", nextCohort: "", interestLabel: "Express your interest", interestUrl: "#placeholder", cohortIntro: "<p>The next programme cohorts will take place on the following dates and location:</p>", cohorts: [] }),
  resolve,
  generateHTML: (v, ctx, children, info) => {
    const head = `<section${idAttr(info)}><h2>${esc(v.title)}</h2>`;
    if (isOpen(v)) {
      const cohorts = v.cohorts?.length ? `${v.cohortIntro}${cohortList(v.cohorts)}` : "";
      return `${head}${v.body}${newTabButton(v.buttonUrl, v.buttonLabel)}${cohorts}</section>`;
    }
    const button = statusOf(v) === "closed-interest" ? newTabButton(v.interestUrl, v.interestLabel) : "";
    return `${head}<p>${CLOSED_TEXT}${cohortSentence(v.nextCohort)}</p>${button}</section>`;
  },
  match: (el) => {
    if (!isSection(el) || has(el, "quotes")) return false;
    const last = el.lastElementChild;
    const button = !!last && (isApplyButton(last) || (!!cohortsOf(el) && kidsOf(el).some(isApplyButton)));
    return button || (!!closedParagraph(el) && kidsOf(el).length === 2);
  },
  parse: (el, ctx) => {
    const kids = kidsOf(el);
    const base = { ...programmeApply.defaults(), ...common(el, ctx) };
    const closed = closedParagraph(el);
    if (closed) {
      const rest = textOf(closed).slice(CLOSED_TEXT.length).trim();
      const cohort = rest.match(new RegExp(`^${COHORT_START} (.*)\\.$`))?.[1] ?? "";
      const a = kids.length === 3 && kids[2].tagName === "A" ? kids[2] : null;
      const copy = a?.cloneNode(true);
      copy?.querySelectorAll("i, .visually-hidden").forEach((n) => n.remove());
      return { values: { ...base, status: a ? "closed-interest" : "closed", nextCohort: cohort, interestLabel: copy ? copy.textContent.trim() : base.interestLabel, interestUrl: a ? a.getAttribute("href") ?? "" : base.interestUrl } };
    }
    const list = cohortsOf(el);
    const at = kids.map(isApplyButton).lastIndexOf(true);
    const a = kids[at];
    const after = list ? { cohortIntro: innerOf(kids.slice(at + 1, -1)), cohorts: readCohorts(list) } : {};
    const copy = a.cloneNode(true);
    copy.querySelectorAll("i, .visually-hidden").forEach((n) => n.remove());
    return { values: { ...base, ...after, body: innerOf(kids.slice(1, at)), buttonLabel: copy.textContent.trim(), buttonUrl: a.getAttribute("href") ?? "" } };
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
