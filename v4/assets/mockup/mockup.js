// Mockup-only behaviour: the preview theme switcher and the collapsible "what is this template" box.
// Everything a real page needs lives in the central script (dist/ytd-template.js); none of this ships with a template.

// Preview switch in the fake platform header. A real page is only ever one theme, set by data-theme on
// #page-container; this changes that attribute so both stylings can be previewed, swaps themed placeholder
// images, and remembers the choice for the rest of the browser session so it carries from page to page.
const THEMES = ["ytydysgu", "gwella"];

function initThemeSwitcher() {
  const container = document.getElementById("page-container");
  const radios = document.querySelectorAll('input[name="mock-theme"]');
  if (!container || !radios.length) return;

  function setTheme(theme) {
    container.dataset.theme = theme;
    radios.forEach((radio) => (radio.checked = radio.value === theme));
    container.querySelectorAll("img").forEach((img) => {
      const src = img.getAttribute("src");
      if (/-(gwella|ytydysgu)\.svg$/.test(src)) {
        img.setAttribute(
          "src",
          src.replace(/-(gwella|ytydysgu)\.svg$/, `-${theme}.svg`),
        );
      }
    });
    document.dispatchEvent(
      new CustomEvent("mock-themechange", { detail: { theme } }),
    );
  }

  const pageTheme = container.dataset.theme;
  const savedTheme = sessionStorage.getItem("mock-theme");
  setTheme(THEMES.includes(savedTheme) ? savedTheme : pageTheme);

  radios.forEach((radio) =>
    radio.addEventListener("change", () => {
      sessionStorage.setItem("mock-theme", radio.value);
      setTheme(radio.value);
    }),
  );
}

// The "what is this template" box can be collapsed. The choice is remembered for the browser session;
// until a choice is made it starts open on desktop and closed on phones, where it would cover content.
function initMockTag() {
  const tag = document.querySelector("details.mock-tag");
  if (!tag) return;
  const saved = sessionStorage.getItem("mock-tag-open");
  tag.open = saved === null ? window.innerWidth > 768 : saved === "true";
  tag.addEventListener("toggle", () => sessionStorage.setItem("mock-tag-open", String(tag.open)));
}

initThemeSwitcher();
initMockTag();
