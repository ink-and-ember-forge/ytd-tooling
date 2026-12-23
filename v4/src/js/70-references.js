// References: a small box with the title of the source opens when a marker is pointed at or reached with Tab. The marker itself is
// an ordinary link to the list, so everything still works without this. Escape closes the box; the pointer can move on to it.
ready(() => {
  const links = document.querySelectorAll("a.ref__link");
  if (!links.length) return;
  let box = null;
  let owner = null;
  let timer;

  const close = () => {
    clearTimeout(timer);
    if (!box) return;
    box.remove();
    owner.removeAttribute("aria-describedby");
    box = owner = null;
  };
  const closeSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(close, 150);
  };

  const open = (link) => {
    clearTimeout(timer);
    if (owner === link) return;
    close();
    const item = document.getElementById(link.getAttribute("href").slice(1));
    const title = item?.querySelector("a")?.cloneNode(true);
    if (!title) return;
    title.querySelectorAll(".visually-hidden, i").forEach((n) => n.remove());
    const host = link.closest("#page-container") || document.body;
    box = document.createElement("span");
    box.className = "ref-pop";
    box.id = "ref-pop";
    box.setAttribute("role", "tooltip");
    box.textContent = title.textContent.trim();
    box.addEventListener("mouseenter", () => clearTimeout(timer));
    box.addEventListener("mouseleave", closeSoon);
    host.appendChild(box);
    owner = link;
    link.setAttribute("aria-describedby", box.id);

    // Above the marker, kept inside the screen; below it when there is no room above.
    const at = link.getBoundingClientRect();
    const size = box.getBoundingClientRect();
    const room = document.documentElement.clientWidth;
    const left = Math.max(8, Math.min(at.left + at.width / 2 - size.width / 2, room - size.width - 8));
    const top = at.top - size.height - 6 < 8 ? at.bottom + 6 : at.top - size.height - 6;
    const base = box.offsetParent ? box.offsetParent.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
    box.style.left = `${left - base.left}px`;
    box.style.top = `${top - base.top}px`;
  };

  links.forEach((link) => {
    link.addEventListener("mouseenter", () => open(link));
    link.addEventListener("mouseleave", closeSoon);
    link.addEventListener("focus", () => open(link));
    link.addEventListener("blur", close);
    link.addEventListener("click", close);
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
});
