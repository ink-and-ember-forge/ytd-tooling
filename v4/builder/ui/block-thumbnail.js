// A small drawing of what each block looks like, for the block library. Pure: returns an SVG string.
// Every block in the registry needs one here (a test checks), so a new block cannot be added without its picture.
const COLOUR = { gwella: "#a3195b", ytydysgu: "#325083" };
const GREY = "#d0d0d0";
const PALE = "#efefef";

const line = (x, y, w, fill = GREY) => `<rect x="${x}" y="${y}" width="${w}" height="3" rx="1.5" fill="${fill}"/>`;
const lines = (x, y, w, n) => Array.from({ length: n }, (_, i) => line(x, y + i * 7, i === n - 1 ? w * 0.65 : w)).join("");
const bar = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill}" ${extra}/>`;
const picture = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${PALE}" stroke="${GREY}"/><path d="M${x + 4} ${y + h - 4} l${w * 0.25} -${h * 0.35} l${w * 0.2} ${h * 0.2} l${w * 0.15} -${h * 0.15} l${w * 0.3} ${h * 0.3}z" fill="${GREY}"/>`;
const button = (x, y, w, c) => `<rect x="${x}" y="${y}" width="${w}" height="12" rx="6" fill="${c}"/>`;

const DRAW = {
  section: (c) => bar(14, 14, 90, 8, c) + `<rect x="14" y="27" width="172" height="1.5" fill="${c}" opacity=".5"/>` + `<rect x="22" y="38" width="164" height="70" rx="3" fill="none" stroke="${GREY}" stroke-dasharray="4 3"/>` + lines(32, 50, 140, 2) + button(32, 72, 50, PALE),
  text: () => bar(14, 14, 70, 6, GREY) + lines(14, 28, 172, 3) + lines(14, 54, 172, 2) + [0, 1, 2].map((i) => `<circle cx="18" cy="${84 + i * 10}" r="2" fill="${GREY}"/>${line(26, 83 + i * 10, 110)}`).join(""),
  "hero-text": (c) => bar(14, 16, 172, 9, c, 'opacity=".25"') + lines(14, 38, 172, 3) + lines(14, 66, 172, 2) + lines(14, 88, 172, 2),
  "media-text": (c) => picture(14, 16, 78, 92) + bar(104, 20, 60, 7, c) + lines(104, 36, 82, 5) + button(104, 82, 44, c),
  "image-text": () => picture(14, 10, 172, 58) + lines(14, 78, 172, 4),
  accordion: (c) => [0, 1, 2].map((i) => `<rect x="14" y="${14 + i * 34}" width="172" height="28" rx="3" fill="${i === 0 ? PALE : "#fff"}" stroke="${GREY}"/>${bar(22, 24 + i * 34, 70, 6, c)}<path d="M168 ${25 + i * 34} l5 5 l5 -5" fill="none" stroke="${c}" stroke-width="2"/>`).join(""),
  "accordion-item": (c) => `<rect x="14" y="14" width="172" height="28" rx="3" fill="${PALE}" stroke="${GREY}"/>${bar(22, 24, 70, 6, c)}<path d="M168 25 l5 5 l5 -5" fill="none" stroke="${c}" stroke-width="2"/>` + lines(22, 54, 156, 3) + `<rect x="14" y="80" width="172" height="28" rx="3" fill="#fff" stroke="${GREY}"/>`,
  "resource-cards": (c) => [0, 1, 2].map((i) => `<rect x="${14 + i * 59}" y="16" width="54" height="92" rx="3" fill="#fff" stroke="${GREY}"/>${picture(18 + i * 59, 20, 46, 34)}${bar(19 + i * 59, 62, 36, 5, c)}${lines(19 + i * 59, 74, 42, 2)}${bar(19 + i * 59, 96, 24, 4, PALE)}`).join(""),
  buttons: (c) => button(14, 40, 64, c) + button(86, 40, 64, c) + `<rect x="14" y="62" width="64" height="12" rx="6" fill="#fff" stroke="${c}"/>`,
  "action-list": (c) => [0, 1].map((i) => bar(14, 18 + i * 52, 60, 7, c) + lines(14, 32 + i * 52, 96, 2) + button(128, 17 + i * 52, 58, c) + `<rect x="128" y="${33 + i * 52}" width="58" height="12" rx="6" fill="#fff" stroke="${c}"/>`).join("") + line(14, 58, 172),
  "action-item": (c) => bar(14, 46, 60, 7, c) + lines(14, 60, 96, 2) + button(128, 45, 58, c) + `<rect x="128" y="61" width="58" height="12" rx="6" fill="#fff" stroke="${c}"/>`,
  "nav-cards": (c) => [0, 1, 2].map((i) => `<rect x="${14 + i * 59}" y="20" width="54" height="84" rx="3" fill="${PALE}"/>${bar(14 + i * 59, 20, 54, 4, c)}<circle cx="${41 + i * 59}" cy="44" r="12" fill="${c}"/>${lines(20 + i * 59, 66, 42, 2)}${button(20 + i * 59, 86, 42, c)}`).join(""),
  "nav-tiles": (c) => [0, 1, 2].map((i) => `<rect x="${14 + i * 59}" y="30" width="54" height="62" rx="9" fill="#fff" stroke="${GREY}"/>${picture(20 + i * 59, 37, 42, 20)}${bar(23 + i * 59, 72, 36, 5, c)}`).join(""),
  references: (c) => [0, 1, 2].map((i) => `<circle cx="42" cy="${34 + i * 30}" r="8" fill="${c}"/>${lines(58, 28 + i * 30, 130, 2)}`).join(""),
  video: (c) => `<rect x="30" y="16" width="160" height="92" rx="8" fill="${PALE}"/><path d="M98 46 l28 16 l-28 16z" fill="${c}"/>`,
  table: (c) => bar(14, 24, 192, 16, c) + [44, 64, 84].map((y) => [14, 80, 146].map((x) => `<rect x="${x}" y="${y}" width="60" height="16" fill="${PALE}"/>`).join("")).join(""),
  quotes: (c) => [14, 114].map((x) => `${bar(x, 30, 50, 5, c)}${lines(x, 46, 88, 3)}`).join(""),
  "icon-tabs": (c) => [0, 1, 2].map((i) => `<rect x="${14 + i * 66}" y="18" width="60" height="36" rx="6" fill="${PALE}"${i ? "" : ` stroke="${c}" stroke-width="3"`}/><circle cx="${44 + i * 66}" cy="36" r="9" fill="${c}"/>`).join("") + `<rect x="14" y="62" width="192" height="46" rx="6" fill="none" stroke="${c}" stroke-width="2"/>` + lines(26, 76, 150, 3),
  "info-cards": (c) => [0, 1, 2].map((i) => `<rect x="${14 + i * 66}" y="18" width="60" height="90" rx="4" fill="${PALE}"/>${bar(14 + i * 66, 18, 60, 4, c)}<circle cx="${44 + i * 66}" cy="44" r="13" fill="${c}"/>${bar(22 + i * 66, 66, 44, 5, GREY)}${lines(22 + i * 66, 78, 44, 3)}`).join(""),
  compass: (c) => `<circle cx="36" cy="62" r="20" fill="none" stroke="${c}" stroke-width="3"/><path d="M36 48 l5 14 l-5 14 l-5 -14z" fill="${c}"/>` + [["#a3195b", 68, 18], ["#00917f", 130, 18], ["#325083", 68, 66], ["#489cc9", 130, 66]].map(([col, x, y]) => `<rect x="${x}" y="${y}" width="56" height="40" rx="4" fill="#fff" stroke="${col}" stroke-width="2"/>${bar(x + 8, y + 8, 30, 5, GREY)}${lines(x + 8, y + 19, 40, 2)}`).join(""),
  role: (c) => [0, 1].map((i) => `<path d="M16 ${20 + i * 66} l12 7 l-12 7z" fill="${c}"/>${bar(36, 22 + i * 66, 70, 7, c)}`).join("") + lines(36, 42, 150, 4),
  html: (c) => `<rect x="14" y="14" width="172" height="96" rx="4" fill="#2b2f3a"/>` + `<path d="M34 50 l-10 10 l10 10 M166 50 l10 10 l-10 10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` + `<path d="M108 42 l-16 36" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`,
};

export function blockThumbnail(id, theme = "gwella") {
  const draw = DRAW[id];
  if (!draw) throw new Error(`No block thumbnail for "${id}"`);
  const c = COLOUR[theme] ?? COLOUR.gwella;
  return `<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect x=".5" y=".5" width="199" height="124" rx="4" fill="#fff" stroke="#cfcfcf"/>${draw(c)}</svg>`;
}
