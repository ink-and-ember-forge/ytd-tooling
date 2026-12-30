// On the first visit of a new day: carry on with the saved page, or start a new one. The builder keeps one page, so the
// question says a new one replaces it, and offers a copy first.
export const isNewDay = (savedAt, now = Date.now()) => !savedAt || new Date(savedAt).toDateString() !== new Date(now).toDateString();

export function askToContinue({ title, savedAt, onContinue, onNew, onSave }) {
  const dialog = document.createElement("dialog");
  dialog.id = "welcome";
  dialog.setAttribute("aria-labelledby", "welcome-title");
  dialog.innerHTML = `<div>
    <h2 id="welcome-title">Welcome back</h2>
    <p class="welcome-page"></p>
    <p class="help">This browser keeps one page. A new page replaces this one, so save a copy first if you want to keep it.</p>
    <div class="export-actions">
      <button type="button" class="btn-primary" data-act="continue">Carry on</button>
      <button type="button" class="btn-secondary" data-act="new">Start a new page</button>
      <button type="button" class="btn-secondary" data-act="save">Save a copy to a file</button>
    </div></div>`;
  const when = savedAt ? ` You last had it open on ${new Date(savedAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.` : "";
  dialog.querySelector(".welcome-page").textContent = `You were working on ${title ? `“${title}”` : "a page with no title yet"}.${when}`;
  let startNew = false;
  dialog.querySelector('[data-act="continue"]').addEventListener("click", () => dialog.close());
  dialog.querySelector('[data-act="new"]').addEventListener("click", () => { startNew = true; dialog.close(); });
  dialog.querySelector('[data-act="save"]').addEventListener("click", onSave);
  // Escape carries on: nothing is lost that way
  dialog.addEventListener("close", () => { dialog.remove(); startNew ? onNew() : onContinue(); });
  document.body.append(dialog);
  dialog.showModal();
}
