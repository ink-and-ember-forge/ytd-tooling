// The words the template supplies itself (editors do not type them), plus the house wording a new page starts with. Each needs one
// agreed Welsh wording, used on every page. `en` is the English exactly as the page writes it, as the Translate view lists it.
// `cy` is the approved Welsh from the Welsh translation team. An entry with no `cy` yet is treated like any other sentence: the
// translator fills it in on the page. docs/welsh-terms.md is the list to send to the translation team.
import { STAGES, AREAS } from "../core/framework.js";

const t = (group, en, where, cy = "") => ({ group, en, where, cy });

export const TERMS = [
  t("On every page", "Table of Contents", "Heading of the contents list", "Tabl Cynnwys"),
  t("On every page", "At a glance", "Heading of the summary box (editors can change it)", "Cipolwg"),
  t("On every page", "Webpage last updated on <1/>.", "Line at the bottom. The date is a separate row: give the date in Welsh form", "Tudalen we wedi’i diweddaru ddiwethaf ar <1/>."),
  t("On every page", "Back to Top", "Button that scrolls to the top (also read out by screen readers; capitals do not matter)", "Yn ôl i'r brig"),
  t("On every page", "(opens in a new tab)", "Read out after a link that opens in a new tab", "(yn agor mewn tab newydd)"),
  t("On every page", "Back to text", "Link after a reference, back to where it is mentioned"),
  t("On every page", "Table", "Read out as the name of a table that has no title"),
  t("On every page", "Yes", "In a table cell"),
  t("On every page", "No", "In a table cell"),
  t("On every page", "Reference", "Read out before the number of a reference marker"),
  t("On every page", "for reference", "Read out after Back to text, before the number"),
  t("Programme pages", "sub navigation", "Name of the row of links under the banner, read out by screen readers"),
  t("Programme pages", "Framework Level", "Key facts strip, wide screens", "Lefel Fframwaith"),
  t("Programme pages", "Eligibility", "Key facts strip, wide screens, and the link to the who-it-is-for section", "Cymhwysedd"),
  t("Programme pages", "Open", "Value of the Applications fact when applications are open (set by the How to apply section)", "Yn agor"),
  t("Programme pages", "Closed", "Value of the Applications fact when applications are closed (set by the How to apply section)", "Ar gau"),
  t("Programme pages", "Applications are now closed.", "Start of the How to apply section when applications are closed", "Mae ceisiadau bellach wedi cau."),
  t("Programme pages", "Express your interest", "Button when applications are closed and people can express an interest (editors can change it)"),
  t("Programme pages", "Applications", "Key facts strip, wide screens", "Ceisiadau"),
  t("Programme pages", "Framework Level:", "Key facts list, phones (with a colon)", "Lefel Fframwaith:"),
  t("Programme pages", "Eligibility:", "Key facts list, phones (with a colon)", "Cymhwysedd:"),
  t("Programme pages", "Applications:", "Key facts list, phones (with a colon)", "Ceisiadau:"),
  t("Programme pages", "More information about leadership level", "Button beside the level, read out by screen readers"),
  t("Programme pages", "<1>Unsure what is your leadership level?</1> Learn more about the <2>Leadership and Management Framework</2>.", "Box that opens beside the level. Keep <1>…</1> (bold) and <2>…</2> (the link)"),
  t("Programme pages", "Leadership and Management Framework", "Name of the framework, if it appears on its own", "Fframwaith Arweinyddiaeth a Rheolaeth"),
  t("Programme pages", "Date:", "Before the date of each cohort, in How to apply"),
  t("Programme pages", "Location:", "Before the place of each cohort, in How to apply"),
  t("Programme pages: links under the banner", "Overview", "Link to the overview section", "Trosolwg"),
  t("Programme pages: links under the banner", "Structure", "Link to the format section", "Strwythur"),
  t("Programme pages: links under the banner", "Outcomes", "Link to the what-you-will-achieve section", "Canlyniadau"),
  t("Programme pages: links under the banner", "Educators", "Link to the team section", "Addysgwyr"),
  t("Programme pages: links under the banner", "Stories", "Link to the quotes section", "Straeon"),
  t("Programme pages: links under the banner", "Apply", "Link to the how-to-apply section", "Gwneud Cais"),
  t("Programme pages: section headings", "Programme overview", "First section heading a new page starts with"),
  t("Programme pages: section headings", "What is the programme format?", "", "Beth yw fformat y rhaglen?"),
  t("Programme pages: section headings", "What are the programme topics?", "", "Beth yw pynciau'r rhaglen?"),
  t("Programme pages: section headings", "Who is the programme for?", "", "Ar gyfer pwy mae'r rhaglen?"),
  t("Programme pages: section headings", "What is the time requirement?", "", "Beth yw'r gofyniad o ran amser?"),
  t("Programme pages: section headings", "What will I achieve?", "", "Beth y byddaf yn ei gyflawni?"),
  t("Programme pages: section headings", "What certification will I receive?", "", "Pa ardystiad y byddaf yn ei dderbyn?"),
  t("Programme pages: section headings", "Who is part of the team?", ""),
  t("Programme pages: section headings", "Who provides the course?", "", "Pwy sy'n darparu'r cwrs?"),
  t("Programme pages: section headings", "What participants are saying?", "", "Beth mae'r cyfranogwyr yn ei ddweud?"),
  t("Programme pages: section headings", "How do I apply?", "", "Sut ydw i'n gwneud cais?"),
  t("Programme pages: section headings", "What happens after I enrol?", "", "Beth sy'n digwydd ar ôl i mi gofrestru?"),
  t("Programme pages: section headings", "Apply now", "Text of the application button", "Gwneud cais nawr"),
];

TERMS.push(
  t("Profession guidance page", "Profession Groups", "Heading of the list of links to the groups"),
  t("Profession guidance page", "Specific Profession", "Heading above the search box"),
  t("Profession guidance page", "Search your profession...", "Grey hint inside the search box"),
  t("Profession guidance page", "Profession suggestions", "Name of the list of search suggestions, read out by screen readers"),
  t("Profession guidance page", "No matching professions", "Shown when the search finds nothing"),
  t("Profession guidance page", "Suggestions available:", "Read out while searching, before the number of suggestions"),
  t("Profession guidance page", "Use the up and down arrows to browse.", "Read out after the number of suggestions"),
  t("Profession guidance page", "Showing guidance for:", "Read out after a suggestion is picked, before its name"),
  t("Profession guidance page", "selected profession", "Read out in place of a name, if there is none"),
);

TERMS.push(
  t("Homepage", "Find out more", "Button shape on each programme card"),
  t("Homepage", "Open for applications all year", "A programme card with no closing date"),
  t("Homepage", "More about this site", "Name of the link bar at the bottom, read out by screen readers"),
);

// The framework's stage, area, domain and competency names. They need official Welsh from the translation team.
for (const [, name] of STAGES) TERMS.push(t("Leadership and Management Framework", name, "A stage of the framework"));
for (const area of AREAS) {
  TERMS.push(t("Leadership and Management Framework", area.name, "An area of the framework"));
  for (const domain of area.domains) {
    TERMS.push(t("Leadership and Management Framework", domain.name, "A domain of the framework"));
    for (const [, text] of domain.competencies) TERMS.push(t("Leadership and Management Framework", text, "A competency of the framework"));
  }
}

// Words the central script writes while a page runs (not in the page's HTML). They cannot be translated from the Translate view yet.
export const SCRIPT_WORDS = [
  { en: "N resources shown", where: "Resource filter: the count under the search box (the script writes it in English)" },
  { en: "Show filters / Hide filters", where: "Filter panel button (a page can set its own words with data-label-show and data-label-hide, which the Translate view does list)" },
];
