// A small drawing of what a template looks like, made from its options, so it can never disagree with the template.
// Pure: returns an SVG string.
import { SHELLS, FIXED, COMING_SOON } from "../core/shells.js";

const COLOUR = { gwella: "#a3195b", ytydysgu: "#325083" };
const GREY = "#d9d9d9";
const PALE = "#efefef";

const line = (x, y, w, fill = GREY) => `<rect x="${x}" y="${y}" width="${w}" height="3" rx="1.5" fill="${fill}"/>`;
const lines = (x, y, w, n) => Array.from({ length: n }, (_, i) => line(x, y + i * 7, i === n - 1 ? w * 0.65 : w)).join("");

function frame(inner) {
  return `<svg viewBox="0 0 200 125" xmlns="http://www.w3.org/2000/svg" role="img" focusable="false" aria-hidden="true"><rect x=".5" y=".5" width="199" height="124" rx="4" fill="#fff" stroke="#cfcfcf"/>${inner}</svg>`;
}

function shellDrawing(s, c) {
  let y = 8;
  let out = "";
  if (s.top === "banner") {
    out += `<rect x="0" y="${y}" width="200" height="24" fill="${c}" opacity=".85"/>`;
    y += 30;
  }
  if (s.subnav) {
    out += [0, 1, 2, 3].map((i) => `<rect x="${24 + i * 40}" y="${y}" width="32" height="7" rx="3.5" fill="${i === 0 ? c : PALE}"/>`).join("");
    y += 15;
  }
  const wide = s.width === "wide";
  const left = s.toc ? 62 : wide ? 18 : 52;
  const width = wide ? 164 : s.toc ? 100 : 96;
  if (s.toc) out += `<rect x="14" y="${y}" width="40" height="7" rx="3.5" fill="${c}"/>${[1, 2, 3].map((i) => `<rect x="14" y="${y + i * 10}" width="40" height="6" rx="2" fill="${PALE}"/>`).join("")}`;
  out += `<rect x="${left}" y="${y}" width="${wide ? 70 : 54}" height="6" rx="2" fill="${c}"/>`;
  y += 12;
  if (s.atAGlance) {
    out += `<rect x="${left}" y="${y}" width="${width}" height="18" rx="2" fill="${PALE}"/>${line(left + 5, y + 5, 40)}${line(left + 5, y + 11, 30)}`;
    y += 24;
  }
  if (wide) {
    out += [0, 1, 2].map((i) => `<rect x="${left + i * 56}" y="${y}" width="50" height="34" rx="3" fill="${PALE}" stroke="${GREY}"/><rect x="${left + i * 56 + 5}" y="${y + 24}" width="28" height="3" rx="1.5" fill="${c}"/>`).join("");
  } else {
    out += lines(left, y, width, 3) + `<rect x="${left}" y="${y + 26}" width="${width}" height="9" rx="2" fill="none" stroke="${GREY}"/>` + lines(left, y + 40, width, 2);
  }
  return out;
}

function fixedDrawing(id, c) {
  if (id === "programme") {
    return (
      line(14, 8, 56) +
      `<rect x="0" y="17" width="200" height="40" fill="${PALE}"/><rect x="14" y="24" width="60" height="7" rx="2" fill="${c}"/>${lines(14, 36, 70, 2)}<rect x="112" y="22" width="74" height="30" rx="3" fill="${c}" opacity=".85"/>` +
      `<rect x="14" y="62" width="172" height="12" rx="2" fill="${c}" opacity=".18"/>` +
      `<rect x="52" y="82" width="100" height="6" rx="2" fill="${c}"/>${lines(52, 94, 100, 3)}`
    );
  }
  if (id === "homepage") {
    return (
      `<rect x="0" y="8" width="200" height="38" fill="${c}"/><rect x="14" y="16" width="70" height="6" rx="2" fill="#fff"/><rect x="14" y="32" width="24" height="7" rx="2" fill="#fff"/><rect x="132" y="20" width="54" height="26" rx="3" fill="#fff" opacity=".7"/>` +
      `<rect x="14" y="50" width="172" height="24" rx="3" fill="${PALE}"/>` + [0, 1, 2].map((i) => `<rect x="${72 + i * 38}" y="58" width="10" height="10" rx="2" fill="${c}"/>`).join("") +
      `<rect x="0" y="78" width="200" height="28" fill="${c}"/><rect x="14" y="84" width="84" height="18" rx="3" fill="#fff"/><rect x="102" y="84" width="84" height="18" rx="3" fill="#fff"/>` +
      `<rect x="0" y="108" width="200" height="12" fill="${PALE}"/>` // the recent item, then the footer
    );
  }
  if (id === "role-guidance") {
    return (
      `<rect x="0" y="8" width="200" height="22" fill="${c}" opacity=".85"/><rect x="52" y="36" width="70" height="6" rx="2" fill="${c}"/>` +
      `<rect x="52" y="48" width="96" height="24" rx="4" fill="${PALE}"/>` + [0, 1, 2].map((i) => `${line(57 + i * 31, 54, 24, c)}${line(57 + i * 31, 62, 24, c)}`).join("") +
      `<rect x="52" y="78" width="96" height="10" rx="4" fill="#fff" stroke="${c}"/><rect x="52" y="96" width="44" height="5" rx="2" fill="${c}"/>${lines(52, 106, 96, 2)}`
    );
  }
  if (id === "organisation-hub") {
    return (
      line(14, 8, 56) +
      `<rect x="14" y="18" width="30" height="6" rx="2" fill="${GREY}"/><rect x="14" y="28" width="70" height="7" rx="2" fill="${c}"/>${lines(14, 40, 80, 2)}<rect x="116" y="18" width="70" height="30" rx="3" fill="${c}" opacity=".85"/>` +
      `<rect x="14" y="54" width="172" height="8" rx="2" fill="${c}"/><rect x="0" y="67" width="200" height="34" fill="${PALE}"/>` +
      [0, 1, 2].map((i) => `<rect x="${24 + i * 52}" y="72" width="48" height="24" rx="3" fill="#fff" stroke="${GREY}"/>`).join("") +
      `${lines(52, 107, 100, 2)}`
    );
  }
  return (
    line(14, 8, 56) +
    `<rect x="14" y="20" width="60" height="7" rx="2" fill="${c}"/>${lines(14, 32, 70, 2)}<rect x="116" y="18" width="70" height="26" rx="3" fill="${c}" opacity=".85"/>` +
    `<rect x="14" y="52" width="172" height="10" rx="5" fill="${PALE}"/>` +
    [0, 1].map((i) => `<rect x="${14 + i * 88}" y="68" width="84" height="46" rx="3" fill="${PALE}" stroke="${GREY}"/><rect x="${20 + i * 88}" y="100" width="40" height="3" rx="1.5" fill="${c}"/>`).join("")
  );
}

// `id` is a shell id, or one of the fixed layouts; `theme` picks the colour.
export function templateThumbnail(id, theme = "gwella") {
  const c = COLOUR[theme] ?? COLOUR.gwella;
  if (SHELLS[id]) return frame(shellDrawing(SHELLS[id], c));
  if (FIXED[id] || COMING_SOON.some((x) => x.id === id)) return frame(fixedDrawing(id, c));
  throw new Error(`No thumbnail for "${id}"`);
}
