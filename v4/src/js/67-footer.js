// The shared footer. A page opts in with <div class="site-footer" data-ytd-footer></div> inside #page-container. The words and
// addresses are fetched from v4/footer/<theme>.json as the page loads, so a change to that file reaches every page with no release.
// Whatever is already in the div is the fallback: it stays if the file can't be read.
// The Welsh footer is shown when the address starts /cy/ (the CMS puts the language there).
// builder/core/footer.js writes the same markup from the same data, and a test holds the two together.
const FOOTER_BASE = "https://ink-and-ember-forge.github.io/ytd-tooling/v4/footer/";

const footerLang = () => {
  const first = window.location.pathname.split("/")[1] || "";
  return /^cy(-|$)/i.test(first) || /^cy(-|$)/i.test(document.documentElement.lang) ? "cy" : "en";
};

const footerEsc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function footerHtml(data, lang) {
  const text = (v) => (typeof v === "string" ? v : "");
  const list = (v) => (Array.isArray(v) ? v : []);
  const pick = (o, key) => (lang === "cy" && text(o[`${key}Cy`]).trim() ? text(o[`${key}Cy`]) : text(o[key]));
  const highlight = (s) => footerEsc(s).replace(/\*([^*]+)\*/g, "<strong>$1</strong>");
  const isLocal = (url) => {
    try {
      const u = new URL(url.trim(), "https://local.invalid/");
      if (u.hostname === "local.invalid") return true;
      if (u.protocol !== "https:" && u.protocol !== "http:") return false;
      return u.hostname === "ytydysgu.heiw.wales" || u.hostname.endsWith(".ytydysgu.heiw.wales");
    } catch (e) {
      return false;
    }
  };
  const anchor = (l) => {
    let url = pick(l, "url");
    if (/^\s*(javascript|data|vbscript):/i.test(url) || !url.trim()) url = "#placeholder";
    const opens = l.newTab === true ? ` target="_blank" rel="${isLocal(url) ? "noopener" : "noopener noreferrer"}"` : "";
    const tail = l.newTab === true ? `<span class="visually-hidden"> ${lang === "cy" ? "(yn agor mewn tab newydd)" : "(opens in a new tab)"}</span><i class="fa-solid fa-up-right-from-square button-icon" aria-hidden="true"></i>` : "";
    return `<a href="${footerEsc(url)}"${opens}>${footerEsc(pick(l, "label"))}${tail}</a>`;
  };
  const items = (links) => list(links).filter((l) => l && text(l.label).trim()).map((l) => `<li>${anchor(l)}</li>`).join("");
  const title = pick(data, "title");
  const groups = list(data.groups).slice(0, 4).map((g) => `<div class="site-footer__group"><h3>${highlight(pick(g, "heading"))}</h3><ul>${items(g.links)}</ul></div>`).join("");
  const journey = title || groups ? `<div class="site-footer__journey"><div class="site-footer__inner">${title ? `<h2>${highlight(title)}</h2>` : ""}<div class="site-footer__grid">${groups}</div></div></div>` : "";
  const bar = items(data.bar);
  return `${journey}${bar ? `<nav class="site-footer__bar" aria-label="${footerEsc(pick(data, "barLabel") || "More about this site")}"><ul>${bar}</ul></nav>` : ""}`;
}

ready(() => {
  const slot = document.querySelector("#page-container [data-ytd-footer]");
  if (!slot || !window.fetch) return;
  const theme = slot.closest("#page-container").getAttribute("data-theme") === "ytydysgu" ? "ytydysgu" : "gwella";
  window
    .fetch(`${slot.getAttribute("data-ytd-footer") || FOOTER_BASE}${theme}.json`)
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
    .then((data) => {
      const html = footerHtml(data, footerLang());
      if (html) slot.innerHTML = html;
    })
    .catch((error) => console.warn("The footer could not be loaded, so the page shows its own copy.", error));
});
