// The words the template supplies itself (editors do not type them), plus the house wording a new page starts with. Each needs one
// agreed Welsh wording, used on every page. `en` is the English exactly as the page writes it, as the Translate view lists it.
// `cy` is the approved Welsh from the Welsh translation team. An entry with no `cy` yet is treated like any other sentence: the
// translator fills it in on the page. docs/welsh-terms.md is the list to send to the translation team.
const t = (group, en, where, cy = "") => ({ group, en, where, cy });

export const TERMS = [
  t("On every page", "Table of Contents", "Heading of the contents list"),
  t("On every page", "At a glance", "Heading of the summary box (editors can change it)"),
  t("On every page", "Webpage last updated on <1/>.", "Line at the bottom. The date is a separate row: give the date in Welsh form"),
  t("On every page", "Back to Top", "Button that scrolls to the top (also read out by screen readers; capitals do not matter)"),
  t("On every page", "(opens in a new tab)", "Read out after a link that opens in a new tab"),
  t("Programme pages", "sub navigation", "Name of the row of links under the banner, read out by screen readers"),
  t("Programme pages", "Framework Level", "Key facts strip, wide screens"),
  t("Programme pages", "Eligibility", "Key facts strip, wide screens, and the link to the who-it-is-for section"),
  t("Programme pages", "Open", "Value of the Applications fact when applications are open (set by the How to apply section)"),
  t("Programme pages", "Closed", "Value of the Applications fact when applications are closed (set by the How to apply section)"),
  t("Programme pages", "Applications are now closed.", "Start of the How to apply section when applications are closed"),
  t("Programme pages", "Express your interest", "Button when applications are closed and people can express an interest (editors can change it)"),
  t("Programme pages", "Applications", "Key facts strip, wide screens"),
  t("Programme pages", "Framework Level:", "Key facts list, phones (with a colon)"),
  t("Programme pages", "Eligibility:", "Key facts list, phones (with a colon)"),
  t("Programme pages", "Applications:", "Key facts list, phones (with a colon)"),
  t("Programme pages", "More information about leadership level", "Button beside the level, read out by screen readers"),
  t("Programme pages", "<1>Unsure what is your leadership level?</1> Learn more about the <2>Leadership and Management Framework</2>.", "Box that opens beside the level. Keep <1>…</1> (bold) and <2>…</2> (the link)"),
  t("Programme pages", "Leadership and Management Framework (opens in a new tab)", "The same link, as read out by screen readers"),
  t("Programme pages", "Leadership and Management Framework", "Name of the framework, if it appears on its own"),
  t("Programme pages: links under the banner", "Overview", "Link to the overview section"),
  t("Programme pages: links under the banner", "Structure", "Link to the format section"),
  t("Programme pages: links under the banner", "Outcomes", "Link to the what-you-will-achieve section"),
  t("Programme pages: links under the banner", "Educators", "Link to the team section"),
  t("Programme pages: links under the banner", "Stories", "Link to the quotes section"),
  t("Programme pages: links under the banner", "Apply", "Link to the how-to-apply section"),
  t("Programme pages: section headings", "Programme overview", "First section heading a new page starts with"),
  t("Programme pages: section headings", "What is the programme format?", ""),
  t("Programme pages: section headings", "What are the programme topics?", ""),
  t("Programme pages: section headings", "Who is the programme for?", ""),
  t("Programme pages: section headings", "What is the time requirement?", ""),
  t("Programme pages: section headings", "What will I achieve?", ""),
  t("Programme pages: section headings", "What certification will I receive?", ""),
  t("Programme pages: section headings", "Who is part of the team?", ""),
  t("Programme pages: section headings", "Who provides the course?", ""),
  t("Programme pages: section headings", "What participants are saying?", ""),
  t("Programme pages: section headings", "How do I apply?", ""),
  t("Programme pages: section headings", "What happens after I enrol?", ""),
  t("Programme pages: section headings", "Apply now", "Text of the application button"),
];

// Words the central script writes while a page runs (not in the page's HTML). They cannot be translated from the Translate view yet.
export const SCRIPT_WORDS = [
  { en: "N resources shown", where: "Resource filter: the count under the search box (the script writes it in English)" },
  { en: "Show filters / Hide filters", where: "Filter panel button (a page can set its own words with data-label-show and data-label-hide, which the Translate view does list)" },
];
