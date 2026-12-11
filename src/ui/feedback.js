// "Suggest an improvement": a button in the header (every size, every view) that opens the
// improvement request form in a lightbox. The form is a ClickUp form. Its address and script come from ClickUp.
//
// Nothing is requested from ClickUp until someone opens the lightbox for the first time, so the builder
// loads as quickly and as privately as before, and still works if ClickUp is blocked on someone's network.
// To point the button at a different form, change FORM_URL below.
import { makeEl } from "../lib/dom.js";

const FORM_URL = "https://forms.clickup.com/9006099314/f/8ccwavj-28792/14NCJ4PI5TK5Z4OR1N";
const EMBED_SCRIPT = "https://app-cdn.clickup.com/assets/js/forms-embed/v1.js"; // makes the form fit its content

let dialog = null;
let formLoaded = false;

function build() {
  dialog = makeEl("dialog", "guide-dialog feedback-dialog");
  dialog.setAttribute("aria-labelledby", "feedback-title");
  dialog.innerHTML = `
    <div class="guide-card">
      <header class="guide-head">
        <h2 id="feedback-title">Suggest an improvement</h2>
        <button type="button" class="guide-close" aria-label="Close">×</button>
      </header>
      <div class="guide-body" tabindex="-1">
        <p>Tell us what would make the builder better. It could be something that confused you, something that doesn't work, or an idea. You don't need to know anything technical.</p>
        <p class="feedback-fallback">Can't see the form? <a href="${FORM_URL}" target="_blank" rel="noopener">Open it in a new tab</a>.</p>
        <div class="feedback-frame"></div>
      </div>
    </div>`;
  dialog.querySelector(".guide-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); }); // a click on the backdrop
  document.body.appendChild(dialog);
}

// The form is put in the first time the lightbox opens, then kept for next time (so a half-written request survives closing it).
function loadForm() {
  if (formLoaded) return;
  formLoaded = true;
  const frame = document.createElement("iframe");
  frame.className = "clickup-embed clickup-dynamic-height";
  frame.src = FORM_URL;
  frame.title = "Improvement request form";
  frame.setAttribute("width", "100%");
  frame.setAttribute("height", "100%");
  frame.style.cssText = "background: transparent; border: 1px solid #ccc;";
  dialog.querySelector(".feedback-frame").appendChild(frame);
  const script = document.createElement("script");
  script.async = true;
  script.src = EMBED_SCRIPT;
  document.body.appendChild(script);
}

function open() {
  if (!dialog) build();
  loadForm();
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", ""); // very old browsers: shown, but not modal
}

export function initFeedback() {
  const button = makeEl("button", "feedback-btn");
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  button.title = "Tell us how to make the builder better";
  button.innerHTML = `<span aria-hidden="true">💡</span> <span class="feedback-btn-text">Suggest an improvement</span>`;
  button.addEventListener("click", open);
  // It lives in the header, beside the tour button, so it never covers the work.
  const tourBtn = document.getElementById("tour-btn");
  if (tourBtn) tourBtn.before(button);
  else document.body.appendChild(button);
}
