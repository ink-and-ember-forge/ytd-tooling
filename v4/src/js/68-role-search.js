// Profession guidance page: the search box over the profession groups and professions, and one open panel at a time.
// Acts only on [data-ytd-role-search], so it never touches an older page that carries its own script.
// Every word shown or read out is already in the page's HTML (#search-messages), so a translated page needs no other script.
ready(() => {
  const root = document.querySelector("[data-ytd-role-search]");
  const search = root?.querySelector(".roles__search");
  if (!search) return;

  const input = search.querySelector("input");
  const list = search.querySelector("[role='listbox']");
  const status = search.querySelector("[aria-live]");
  const results = root.querySelector(".roles__result");
  const content = root.querySelector(".roles__content");
  const message = (id) => search.querySelector(`[data-search-message="${id}"]`)?.textContent.trim() ?? "";
  const words = (el) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const links = [...root.querySelectorAll(".roles__links a")];

  // What can be searched for, in page order: each group (by its heading, the name in the list of groups, or one of the other
  // words given for it in data-filter, separated by commas), then its professions.
  const items = [];
  content.querySelectorAll(".roles__group").forEach((group) => {
    const label = words(group.querySelector(":scope > h2"));
    const link = links.find((a) => a.getAttribute("href") === `#${group.id}`);
    const others = (group.dataset.filter ?? "").split(",").map((word) => word.trim());
    items.push({ label, names: [label, words(link), ...others], source: group });
    group.querySelectorAll(".accordion-button[data-searchable]").forEach((button) => {
      const name = words(button);
      items.push({ label: name, names: [name], source: button.closest(".roles__profession") });
    });
  });

  let shown = [];
  let active = -1;
  const hidden = new Map(); // what was hidden to show a result, and whether it was hidden before

  const announce = (text) => {
    status.textContent = text;
  };
  const close = () => {
    shown = [];
    active = -1;
    list.replaceChildren();
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };
  const restore = () => {
    results.replaceChildren();
    hidden.forEach((was, el) => {
      el.hidden = was;
    });
    hidden.clear();
  };
  const reset = () => {
    input.value = "";
    close();
    restore();
    announce("");
  };

  // A copy of what was picked, with ids of its own so that nothing on the page is doubled.
  const copyOf = (source) => {
    const copy = source.cloneNode(true);
    const all = [copy, ...copy.querySelectorAll("*")];
    const ids = new Set(all.map((el) => el.id).filter(Boolean));
    all.forEach((el) => {
      if (el.id) el.id += "-result";
      for (const name of ["data-bs-target", "href"]) {
        const value = el.getAttribute(name);
        if (value?.startsWith("#") && ids.has(value.slice(1))) el.setAttribute(name, `${value}-result`);
      }
      for (const name of ["aria-controls", "aria-labelledby"]) if (ids.has(el.getAttribute(name))) el.setAttribute(name, `${el.getAttribute(name)}-result`);
    });
    return copy;
  };

  const show = (item) => {
    close();
    restore();
    input.value = item.label;
    const copy = copyOf(item.source);
    let target;
    if (copy.matches(".roles__group")) {
      // A group is shown as it first is on the page: its panels closed.
      copy.querySelectorAll(".accordion-collapse").forEach((p) => p.classList.remove("show"));
      copy.querySelectorAll(".accordion-button").forEach((b) => {
        b.classList.add("collapsed");
        b.setAttribute("aria-expanded", "false");
      });
      target = copy.querySelector("h2");
      target.tabIndex = -1;
    } else {
      target = copy.querySelector(".accordion-button");
      target.classList.remove("collapsed");
      target.setAttribute("aria-expanded", "true");
      copy.querySelector(".accordion-collapse").classList.add("show");
      content.querySelectorAll(".accordion-collapse.show").forEach(shut);
    }
    results.append(copy);
    for (let el = search.nextElementSibling; el; el = el.nextElementSibling) {
      if (el === results) continue;
      hidden.set(el, el.hidden);
      el.hidden = true;
    }
    announce(`${message("showing")} ${item.label || message("selected")}`);
    target.focus();
  };

  const highlight = (index) => {
    active = index;
    [...list.children].forEach((li, i) => {
      li.classList.toggle("is-active", i === active);
      li.setAttribute("aria-selected", String(i === active));
    });
    const li = list.children[active];
    if (!li) return input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-activedescendant", li.id);
    li.scrollIntoView({ block: "nearest" });
  };

  const suggest = () => {
    const query = input.value.trim().toLowerCase();
    close();
    if (!query) return announce("");
    shown = items.filter((item) => item.names.some((name) => name.toLowerCase().includes(query)));
    const option = (text, className) => {
      const li = document.createElement("li");
      li.className = className;
      li.setAttribute("role", "option");
      li.textContent = text;
      list.append(li);
      return li;
    };
    input.setAttribute("aria-expanded", "true");
    if (!shown.length) {
      option(message("none"), "roles__option roles__option--none").setAttribute("aria-disabled", "true");
      return announce(message("none"));
    }
    shown.forEach((item, i) => {
      const li = option(item.label, "roles__option");
      li.id = `suggestion-${i}`;
      li.setAttribute("aria-selected", "false");
      li.addEventListener("click", () => show(item));
      li.addEventListener("mousemove", () => highlight(i));
    });
    announce(`${message("available")} ${shown.length}. ${message("browse")}`);
  };

  input.addEventListener("input", () => {
    restore();
    suggest();
  });
  input.addEventListener("focus", () => input.select());
  input.addEventListener("keydown", (e) => {
    const open = input.getAttribute("aria-expanded") === "true";
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) suggest();
      if (!shown.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      highlight(active < 0 ? (step > 0 ? 0 : shown.length - 1) : (active + step + shown.length) % shown.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (shown.length) show(shown[Math.max(active, 0)]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (open) close();
      else reset();
    } else if (e.key === "Tab") close();
  });
  document.addEventListener("click", (e) => {
    if (!search.contains(e.target)) close();
  });
  links.forEach((a) => a.addEventListener("click", reset));

  // Only one panel open at a time, across the whole page.
  function shut(panel) {
    if (window.bootstrap) return window.bootstrap.Collapse.getOrCreateInstance(panel, { toggle: false }).hide();
    panel.classList.remove("show");
  }
  root.addEventListener("show.bs.collapse", (e) => {
    root.querySelectorAll(".accordion-collapse.show").forEach((panel) => panel !== e.target && shut(panel));
  });

  search.hidden = false;
});
