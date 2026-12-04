// Form fields for the block tabs. buildField() makes the DOM for a field
// definition, collectValue() reads it back into the plain value a block's
// generateHTML() receives. To add a field type, handle it in BOTH functions
// and list it in docs/ADDING-A-BLOCK.md.
import { openLinkDialog } from "./link-dialog.js";
import { cleanQuillHTML, textToParagraphs } from "../lib/richtext.js";
import { initList, wireItem } from "./list-actions.js";
import { associateLabels, uniqueId } from "./a11y.js";

export function buildField(field) {
  const wrap = document.createElement("div");
  wrap.className = "field";
  wrap.dataset.fieldId = field.id;

  // A checkbox carries its own text (below), so it has no separate heading label.
  if (field.label && field.type !== "checkbox") {
    const label = document.createElement("label");
    label.textContent = field.label;
    label.id = uniqueId("lbl");
    wrap.appendChild(label);
    // Fields made of several controls are announced as a labelled group.
    if (field.type !== "text" && field.type !== "select") {
      wrap.setAttribute("role", "group");
      wrap.setAttribute("aria-labelledby", label.id);
    }
  }

  if (field.type === "text") {
    const input = document.createElement("input");
    input.type = "text";
    input.className = "text-field-input";
    input.placeholder = field.placeholder || "";
    wrap.appendChild(input);
  }

  else if (field.type === "bullet-list") {
    const rowsContainer = document.createElement("div");
    rowsContainer.className = "bullet-rows";
    wrap.appendChild(rowsContainer);
    initList(rowsContainer);

    function addRow(value) {
      const row = document.createElement("div");
      row.className = "bullet-row";
      const input = document.createElement("input");
      input.type = "text";
      input.value = value || "";
      input.placeholder = field.itemPlaceholder || "Bullet text";
      const remove = document.createElement("button");
      remove.className = "bullet-remove";
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Remove bullet");
      row.appendChild(input);
      row.appendChild(remove);
      rowsContainer.appendChild(row);
      wireItem(rowsContainer, row);
    }

    for (let i = 0; i < field.defaultCount; i++) addRow("");

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "bullet-add";
    addBtn.textContent = field.addLabel || "+ Add bullet";
    addBtn.onclick = () => addRow("");
    wrap.appendChild(addBtn);
  }

  else if (field.type === "table-grid") {
    // An editable grid: type into the cells, add or remove rows and columns. The cells are plain text inputs in row-major
    // order, so autosave, reset and undo (form-state.js) restore them generically once the grid has the saved size.
    const grid = document.createElement("div");
    grid.className = "table-grid";
    const table = document.createElement("table");
    table.className = "table-grid-cells";
    const head = document.createElement("thead");
    const body = document.createElement("tbody");
    table.append(head, body);
    grid.appendChild(table);
    wrap.appendChild(grid);
    const notify = () => wrap.dispatchEvent(new Event("input", { bubbles: true }));
    const cols = () => (head.rows[0] ? head.rows[0].cells.length - 1 : 0); // the header strip always has one cell per column, plus the corner

    function removeButton(label, handler) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "table-grid-remove";
      b.textContent = "×";
      b.setAttribute("aria-label", label);
      b.title = label;
      b.onclick = handler;
      return b;
    }
    function renumber() { // labels follow the current order, so a screen reader hears "Remove row 2", not a stale number
      Array.from(body.rows).forEach((tr, r) => {
        tr.lastElementChild.firstChild.setAttribute("aria-label", `Remove row ${r + 1}`);
        Array.from(tr.cells).slice(0, -1).forEach((td, c) => td.firstChild.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}`));
      });
      Array.from(head.rows[0].cells).slice(0, -1).forEach((th, c) => th.firstChild.setAttribute("aria-label", `Remove column ${c + 1}`));
    }
    function cell() {
      const td = document.createElement("td");
      const input = document.createElement("input");
      input.type = "text";
      td.appendChild(input);
      return td;
    }
    function addColumn() {
      const at = cols();
      const th = document.createElement("th");
      th.appendChild(removeButton("Remove column", () => {
        const i = Array.from(head.rows[0].cells).indexOf(th);
        if (cols() <= 1) return;
        head.rows[0].deleteCell(i);
        Array.from(body.rows).forEach((tr) => tr.deleteCell(i));
        renumber();
        notify();
      }));
      head.rows[0].insertBefore(th, head.rows[0].lastElementChild);
      Array.from(body.rows).forEach((tr) => tr.insertBefore(cell(), tr.lastElementChild));
      return at;
    }
    function addRow() {
      const tr = body.insertRow();
      for (let c = 0; c < cols(); c++) tr.appendChild(cell());
      const td = document.createElement("td");
      td.appendChild(removeButton("Remove row", () => {
        if (body.rows.length <= 1) return;
        tr.remove();
        renumber();
        notify();
      }));
      tr.appendChild(td);
    }
    // Header strip: one remove button per column, then an empty corner above the row buttons.
    const strip = head.insertRow();
    strip.appendChild(document.createElement("th")).className = "table-grid-corner"; // empty corner above the row buttons; columns are inserted before it
    function resize(rows, columns) {
      while (cols() < columns) addColumn();
      while (cols() > columns && cols() > 1) { const i = cols() - 1; head.rows[0].deleteCell(i); Array.from(body.rows).forEach((tr) => tr.deleteCell(i)); }
      while (body.rows.length < rows) addRow();
      while (body.rows.length > rows && body.rows.length > 1) body.deleteRow(body.rows.length - 1);
      renumber();
    }
    wrap._tableGrid = { resize, size: () => ({ r: body.rows.length, c: cols() }) };
    resize(field.defaultRows || 3, field.defaultCols || 3);

    const actions = document.createElement("div");
    actions.className = "table-grid-actions";
    const addRowBtn = document.createElement("button");
    addRowBtn.type = "button";
    addRowBtn.className = "table-grid-add table-grid-add-row";
    addRowBtn.textContent = "+ Add row";
    addRowBtn.onclick = () => { addRow(); renumber(); notify(); };
    const addColBtn = document.createElement("button");
    addColBtn.type = "button";
    addColBtn.className = "table-grid-add table-grid-add-col";
    addColBtn.textContent = "+ Add column";
    addColBtn.onclick = () => { addColumn(); renumber(); notify(); };
    actions.append(addRowBtn, addColBtn);
    wrap.appendChild(actions);
  }

  else if (field.type === "checkbox") {
    const label = document.createElement("label");
    label.className = "checkbox-field";
    label.style.cssText = "display:flex; align-items:center; gap:0.5rem; font-weight:500; cursor:pointer;";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.className = "checkbox-field-input";
    input.style.width = "auto";
    input.checked = !!field.default;
    label.append(input, document.createTextNode(field.label));
    wrap.appendChild(label);
    if (field.help) {
      const help = document.createElement("p");
      help.className = "field-help";
      help.textContent = field.help;
      wrap.appendChild(help);
    }
  }

  else if (field.type === "select") {
    const select = document.createElement("select");
    field.options.forEach(opt => {
      const o = document.createElement("option");
      o.value = opt.value;
      o.textContent = opt.label;
      if (opt.value === field.default) o.selected = true;
      select.appendChild(o);
    });
    wrap.appendChild(select);
  }

  else if (field.type === "media-picker") {
    const select = document.createElement("select");
    select.className = "media-type-select";
    const typeOptions = [["image", "Picture"], ["video", "YouTube video"]];
    if (field.allowOther) typeOptions.push(["other", "Another block (you paste it in later)"]);
    if (field.allowNone !== false) typeOptions.push(["none", "Nothing"]);
    typeOptions.forEach(([val, txt]) => {
      const o = document.createElement("option");
      o.value = val;
      o.textContent = txt;
      select.appendChild(o);
    });
    wrap.appendChild(select);

    const imageGroup = document.createElement("div");
    imageGroup.className = "subfield media-image-group";
    imageGroup.innerHTML = `
      <label>Picture web address (URL)</label>
      <input type="text" class="media-image-url" placeholder="https://..." />
      <label style="margin-top:0.6rem;">Alt text (describe the picture)</label>
      <input type="text" class="media-image-alt" placeholder="Leave blank if it’s just decoration" />
      <p class="field-help">Alt text is a short description for people who can’t see the picture. If the picture is only decoration, leave it blank.</p>
      ${field.allowSize ? `<label style="margin-top:0.6rem;">Picture size</label>
      <select class="media-image-size">
        <option value="standard">Standard</option>
        <option value="large">Large (for a badge or certificate)</option>
      </select>` : ""}`;
    wrap.appendChild(imageGroup);

    const videoGroup = document.createElement("div");
    videoGroup.className = "subfield media-video-group";
    videoGroup.innerHTML = `
      <label>YouTube web address (URL), or the video's code</label>
      <input type="text" class="media-video-url" placeholder="https://youtube.com/watch?v=... or just the letters after v=" />`;
    wrap.appendChild(videoGroup);

    function updateVisibility() {
      imageGroup.style.display = select.value === "image" ? "block" : "none";
      videoGroup.style.display = select.value === "video" ? "block" : "none";
    }
    select.addEventListener("change", updateVisibility);
    updateVisibility();
  }

  else if (field.type === "rich-text" && typeof Quill === "undefined") {
    // The text editor comes from the internet. If it didn't load (blocked network, offline), people can still
    // type into a plain box, and a blank line starts a new paragraph.
    const note = document.createElement("p");
    note.className = "field-help";
    note.textContent = "The text editor couldn't load, so this is a plain box. Leave a blank line between paragraphs. Bold, lists and links aren't available until the editor loads. Reload the page to try again.";
    const box = document.createElement("textarea");
    box.className = "rich-fallback";
    box.rows = 8;
    box.placeholder = field.placeholder || "";
    wrap.append(note, box);
  }

  else if (field.type === "rich-text") {
    const editorContainer = document.createElement("div");
    editorContainer.className = "rich-text-editor";
    wrap.appendChild(editorContainer);
    if (field.toolbar !== "minimal") {
      // Headings are an outline that screen readers use to move around. Say so where the heading button is.
      const reminder = document.createElement("p");
      reminder.className = "field-help heading-reminder";
      reminder.textContent = "Keep headings in order. The heading button makes a sub-heading, so use it only when this block sits directly under a Section title. Never put it inside an Accordion or Icon panel, and don't use it just to make text bigger. Use bold for that.";
      wrap.appendChild(reminder);
    }

    // Most rich-text fields get the full toolbar; a field can opt into
    // a restricted one (e.g. "minimal" = bold only) via field.toolbar.
    const toolbarConfig = field.toolbar === "minimal"
      ? [["bold"], ["clean"]]
      : [
          [{ header: [3, false] }],
          ["bold", "italic"],
          [{ list: "ordered" }, { list: "bullet" }],
          ["link"],
          ["clean"]
        ];
    const hasLinkButton = toolbarConfig.some(group => group.includes("link"));

    const quill = new Quill(editorContainer, {
      theme: "snow",
      placeholder: field.placeholder || "",
      modules: {
        toolbar: {
          container: toolbarConfig,
          handlers: hasLinkButton ? { link: () => openLinkDialog(quill) } : {}
        }
      }
    });

    // Strip everything from pasted content except the formats this
    // editor's own toolbar actually offers — guards against Word/Outlook
    // paste junk (fonts, colours, inline styles), and stops the minimal
    // (bold-only) toolbar from gaining a heading or list via paste that
    // its own buttons don't offer.
    const allowedPasteFormats = field.toolbar === "minimal"
      ? ["bold"]
      : ["bold", "italic", "link", "header", "list"];
    quill.clipboard.addMatcher(Node.ELEMENT_NODE, (node, delta) => {
      delta.ops.forEach(op => {
        if (op.attributes) {
          Object.keys(op.attributes).forEach(key => {
            if (!allowedPasteFormats.includes(key)) delete op.attributes[key];
          });
        }
      });
      return delta;
    });

    wrap._quillInstance = quill;
    const labelEl = wrap.querySelector("label");
    if (labelEl) quill.root.setAttribute("aria-labelledby", labelEl.id);
  }

  else if (field.type === "button-items") {
    const itemsContainer = document.createElement("div");
    itemsContainer.className = "item-cards";
    wrap.appendChild(itemsContainer);
    initList(itemsContainer);

    function addItem() {
      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `
        <div class="item-card-header">
          <span class="item-card-title">Button</span>
          <button type="button" class="item-remove">Remove</button>
        </div>
        <label>Button text</label>
        <input type="text" class="btn-label" placeholder="e.g. Sign the pledge" />
        <label style="margin-top:0.6rem;">Web address the button goes to (URL)</label>
        <input type="text" class="btn-url" placeholder="https://..." />
        <label style="margin-top:0.8rem; display:flex; align-items:center; gap:0.5rem; font-weight:500; cursor:pointer;">
          <input type="checkbox" class="btn-new-tab" style="width:auto;" checked />
          Open in a new tab
        </label>`;
      itemsContainer.appendChild(card);
      wireItem(itemsContainer, card);
    }

    for (let i = 0; i < field.defaultCount; i++) addItem();

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "item-add";
    addBtn.textContent = "+ Add button";
    addBtn.onclick = () => addItem();
    wrap.appendChild(addBtn);
  }

  else if (field.type === "nav-card-items") {
    const styleField = document.createElement("div");
    styleField.className = "field";
    styleField.innerHTML = `<label>Card style (the same for every card in the row)</label>`;
    const styleSelect = document.createElement("select");
    styleSelect.className = "navcard-style-select";
    [["standard", "Icon + description + button"], ["numbered", "Numbered heading + icon (no button)"]].forEach(([val, txt]) => {
      const o = document.createElement("option");
      o.value = val;
      o.textContent = txt;
      styleSelect.appendChild(o);
    });
    styleField.appendChild(styleSelect);
    wrap.appendChild(styleField);

    const autoNumberLabel = document.createElement("label");
    autoNumberLabel.style.cssText = "display:none; align-items:center; gap:0.5rem; font-weight:500; cursor:pointer; margin-bottom:1rem;";
    autoNumberLabel.innerHTML = `<input type="checkbox" class="navcard-auto-number" style="width:auto;" checked /> Number the cards automatically (1, 2, 3...)`;
    wrap.appendChild(autoNumberLabel);

    const itemsContainer = document.createElement("div");
    itemsContainer.className = "item-cards";
    wrap.appendChild(itemsContainer);
    initList(itemsContainer);

    function updateCardVisibility(card) {
      const style = styleSelect.value;
      card.querySelector(".navcard-standard-fields").style.display = style === "standard" ? "block" : "none";
      card.querySelector(".navcard-numbered-fields").style.display = style === "numbered" ? "block" : "none";
    }

    function updateAllVisibility() {
      itemsContainer.querySelectorAll(".item-card").forEach(updateCardVisibility);
      autoNumberLabel.style.display = styleSelect.value === "numbered" ? "flex" : "none";
    }

    styleSelect.addEventListener("change", updateAllVisibility);

    function addItem() {
      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `
        <div class="item-card-header">
          <span class="item-card-title">Card</span>
          <button type="button" class="item-remove">Remove</button>
        </div>
        <label>Icon picture web address (URL)</label>
        <input type="text" class="navcard-icon-url" placeholder="https://..." />
        <p class="field-help">Use a PNG picture with a see-through background. In style one the icon sits on a coloured circle, so a white icon works best.</p>
        <label style="margin-top:0.6rem;">Alt text (describe the icon)</label>
        <input type="text" class="navcard-icon-alt" placeholder="Usually blank, because the words already say it" />
        <div class="navcard-standard-fields">
          <label style="margin-top:0.6rem;">Description</label>
          <textarea class="navcard-description" rows="2" placeholder="Short, one or two lines"></textarea>
          <label style="margin-top:0.6rem;">Button text</label>
          <input type="text" class="navcard-button-label" placeholder="e.g. Understand it" />
        </div>
        <div class="navcard-numbered-fields" style="display:none;">
          <label style="margin-top:0.6rem;">Heading</label>
          <textarea class="navcard-heading" rows="2" placeholder="e.g. Agree direction and ensure alignment and commitment"></textarea>
        </div>
        <label style="margin-top:0.6rem;">Web address to link to (URL)</label>
        <input type="text" class="navcard-url" placeholder="https://..." />
        <p class="field-help">In style one the address goes on the button. In style two it goes on the whole card.</p>
        <label style="margin-top:0.8rem; display:flex; align-items:center; gap:0.5rem; font-weight:500; cursor:pointer;">
          <input type="checkbox" class="navcard-new-tab" style="width:auto;" />
          Open in a new tab
        </label>`;
      itemsContainer.appendChild(card);
      wireItem(itemsContainer, card);
      updateCardVisibility(card);
    }

    for (let i = 0; i < field.defaultCount; i++) addItem();

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "item-add";
    addBtn.textContent = "+ Add card";
    addBtn.onclick = () => addItem();
    wrap.appendChild(addBtn);

    wrap._navCardStyleSelect = styleSelect;
    wrap._navCardAutoNumber = autoNumberLabel.querySelector(".navcard-auto-number");
  }

  else if (field.type === "resource-card-items") {
    const itemsContainer = document.createElement("div");
    itemsContainer.className = "item-cards";
    wrap.appendChild(itemsContainer);
    initList(itemsContainer);

    function addItem() {
      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `
        <div class="item-card-header">
          <span class="item-card-title">Card</span>
          <button type="button" class="item-remove">Remove</button>
        </div>
        <label>Picture web address (URL)</label>
        <input type="text" class="card-image-url" placeholder="https://..." />
        <label style="margin-top:0.6rem;">Alt text (describe the picture)</label>
        <input type="text" class="card-image-alt" placeholder="Leave blank if it’s just decoration" />
        <label style="margin-top:0.6rem;">Title</label>
        <input type="text" class="card-title" placeholder="Resource title" />
        <label style="margin-top:0.6rem;">Web address to link to (URL)</label>
        <input type="text" class="card-link-url" placeholder="https://..." />
        <label style="margin-top:0.8rem; display:flex; align-items:center; gap:0.5rem; font-weight:500; cursor:pointer;">
          <input type="checkbox" class="card-new-tab" style="width:auto;" checked />
          Open in a new tab
        </label>
        <label style="margin-top:0.6rem;">Type (for example Video or PDF)</label>
        <input type="text" class="card-type" placeholder="e.g. Video, Publication, Course" />
        <label style="margin-top:0.6rem;">File type and size (optional)</label>
        <input type="text" class="card-file-info" placeholder="e.g. PDF, 21.5MB (leave blank to leave it out)" />
        <label style="margin-top:0.6rem;">How long it takes (optional)</label>
        <input type="text" class="card-duration" placeholder="e.g. 36 Minutes, Long Read (leave blank to leave it out)" />`;
      itemsContainer.appendChild(card);
      wireItem(itemsContainer, card);
    }

    for (let i = 0; i < field.defaultCount; i++) addItem();

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "item-add";
    addBtn.textContent = "+ Add card";
    addBtn.onclick = () => addItem();
    wrap.appendChild(addBtn);
  }

  else if (field.type === "icon-toggle-items") {
    const itemsContainer = document.createElement("div");
    itemsContainer.className = "item-cards";
    wrap.appendChild(itemsContainer);
    initList(itemsContainer);

    function addItem() {
      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `
        <div class="item-card-header">
          <span class="item-card-title">Item</span>
          <button type="button" class="item-remove">Remove</button>
        </div>
        <label>Icon picture web address (URL)</label>
        <input type="text" class="icon-url" placeholder="https://..." />
        <label style="margin-top:0.6rem;">Alt text (describe the icon)</label>
        <input type="text" class="icon-alt" placeholder="Leave blank if it’s just decoration" />
        <label style="margin-top:0.6rem;">Text under the icon</label>
        <input type="text" class="icon-label" placeholder="Shown under the icon" />
        <label style="margin-top:0.8rem; display:flex; align-items:center; gap:0.5rem; font-weight:500; cursor:pointer;">
          <input type="checkbox" class="separate-image-toggle" style="width:auto;" />
          Use a different picture inside the panel that opens
        </label>
        <div class="subfield separate-image-group" style="display:none;">
          <label>Panel picture web address (URL)</label>
          <input type="text" class="panel-image-url" placeholder="https://..." />
        </div>`;
      const checkbox = card.querySelector(".separate-image-toggle");
      const group = card.querySelector(".separate-image-group");
      checkbox.addEventListener("change", () => {
        group.style.display = checkbox.checked ? "block" : "none";
      });
      itemsContainer.appendChild(card);
      wireItem(itemsContainer, card);
    }

    for (let i = 0; i < field.defaultCount; i++) addItem();

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "item-add";
    addBtn.textContent = "+ Add item";
    addBtn.onclick = () => addItem();
    wrap.appendChild(addBtn);
  }

  else if (field.type === "item-list") {
    const itemsContainer = document.createElement("div");
    itemsContainer.className = "item-cards";
    wrap.appendChild(itemsContainer);
    initList(itemsContainer);

    function addItem() {
      const card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML = `
        <div class="item-card-header">
          <span class="item-card-title">Item</span>
          <button type="button" class="item-remove">Remove</button>
        </div>
        <label>Heading</label>
        <input type="text" class="item-heading" placeholder="Heading text (number is added automatically)" />
        <label style="margin-top:0.6rem;">Content (one line for each point)</label>
        <textarea class="item-content-textarea" rows="3" placeholder="One line per point"></textarea>`;
      itemsContainer.appendChild(card);
      wireItem(itemsContainer, card);
    }

    for (let i = 0; i < field.defaultCount; i++) addItem();

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "item-add";
    addBtn.textContent = "+ Add item";
    addBtn.onclick = () => addItem();
    wrap.appendChild(addBtn);
  }

  if (field.help && field.type !== "checkbox") {
    const help = document.createElement("p");
    help.className = "field-help";
    help.id = uniqueId("help");
    help.textContent = field.help;
    wrap.appendChild(help);
    const control = wrap.querySelector("input, select");
    if (control) control.setAttribute("aria-describedby", help.id);
  }

  associateLabels(wrap);
  return wrap;
}

export function collectValue(wrap, field) {
  if (field.type === "text") {
    return wrap.querySelector(".text-field-input").value;
  }
  if (field.type === "bullet-list") {
    return Array.from(wrap.querySelectorAll(".bullet-row input")).map(i => i.value);
  }
  if (field.type === "table-grid") {
    return Array.from(wrap.querySelectorAll(".table-grid-cells tbody tr")).map((tr) => Array.from(tr.querySelectorAll("input")).map((i) => i.value));
  }
  if (field.type === "checkbox") {
    return wrap.querySelector(".checkbox-field-input").checked;
  }
  if (field.type === "select") {
    return wrap.querySelector("select").value;
  }
  if (field.type === "media-picker") {
    const type = wrap.querySelector(".media-type-select").value;
    const sizeEl = wrap.querySelector(".media-image-size");
    return {
      type,
      imageUrl: wrap.querySelector(".media-image-url").value,
      imageAlt: wrap.querySelector(".media-image-alt").value,
      imageSize: sizeEl ? sizeEl.value : "standard",
      videoUrl: wrap.querySelector(".media-video-url").value
    };
  }
  if (field.type === "rich-text") {
    if (!wrap._quillInstance) return textToParagraphs(wrap.querySelector(".rich-fallback").value); // the editor didn't load
    return cleanQuillHTML(wrap._quillInstance.root.innerHTML);
  }
  if (field.type === "button-items") {
    return Array.from(wrap.querySelectorAll(".item-card")).map(card => ({
      label: card.querySelector(".btn-label").value,
      url: card.querySelector(".btn-url").value,
      newTab: card.querySelector(".btn-new-tab").checked
    }));
  }
  if (field.type === "nav-card-items") {
    const cards = Array.from(wrap.querySelectorAll(".item-card")).map(card => ({
      iconUrl: card.querySelector(".navcard-icon-url").value,
      iconAlt: card.querySelector(".navcard-icon-alt").value,
      description: card.querySelector(".navcard-description").value,
      buttonLabel: card.querySelector(".navcard-button-label").value,
      buttonUrl: card.querySelector(".navcard-url").value,
      newTab: card.querySelector(".navcard-new-tab").checked,
      heading: card.querySelector(".navcard-heading").value,
      targetUrl: card.querySelector(".navcard-url").value
    }));
    return {
      style: wrap._navCardStyleSelect.value,
      autoNumber: wrap._navCardAutoNumber.checked,
      cards
    };
  }
  if (field.type === "resource-card-items") {
    return Array.from(wrap.querySelectorAll(".item-card")).map(card => ({
      imageUrl: card.querySelector(".card-image-url").value,
      imageAlt: card.querySelector(".card-image-alt").value,
      title: card.querySelector(".card-title").value,
      linkUrl: card.querySelector(".card-link-url").value,
      newTab: card.querySelector(".card-new-tab").checked,
      type: card.querySelector(".card-type").value,
      duration: card.querySelector(".card-duration").value,
      fileInfo: card.querySelector(".card-file-info").value
    }));
  }
  if (field.type === "icon-toggle-items") {
    return Array.from(wrap.querySelectorAll(".item-card")).map(card => ({
      iconUrl: card.querySelector(".icon-url").value,
      iconAlt: card.querySelector(".icon-alt").value,
      label: card.querySelector(".icon-label").value,
      separateImage: card.querySelector(".separate-image-toggle").checked,
      panelImageUrl: card.querySelector(".panel-image-url").value
    }));
  }
  if (field.type === "item-list") {
    return Array.from(wrap.querySelectorAll(".item-card")).map(card => ({
      heading: card.querySelector(".item-heading").value,
      content: card.querySelector(".item-content-textarea").value
    }));
  }
  return null;
}
