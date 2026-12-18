// HTML in, page model out. DOM-agnostic: the caller passes the #page-container element, and `parse(html)` (which returns an element
// holding the parsed markup) so the importer can check its own work.
//
// The importer never changes a page. Every block it recognises is written back out and compared with what it read; if the two differ in
// any way that matters (not whitespace, attribute order or entities), that part is kept as a Custom code block instead. So opening a page
// and exporting it again gives the same page, and anything the library can't yet describe is visible as Custom code, not lost.
import { BLOCKS, BLOCK_LIST } from "../blocks/index.js";
import { TEXT_TAGS } from "../blocks/text.js";
import { SHELLS } from "./shells.js";
import { SCHEMA } from "./page.js";
import { canonical, canonicalSelf, kidsOf, has, textOf } from "./dom.js";
import { newContext, renderNode, renderPage } from "./serialize.js";

export function importPage(container, { parse, registry = BLOCKS } = {}) {
  const stats = { blocks: {}, raw: [] };
  const fail = (reason) => ({ ok: false, reason });

  let layout = "free";
  const ctx = { tocLabels: undefined };
  const defsFor = () => BLOCK_LIST.filter((d) => d.match && (layout === "programme" ? d.page === "programme" : !d.page));

  const build = (el, def) => {
    const parsed = def.parse(el, ctx);
    let children = [];
    if (parsed.childType) children = parsed.childEls.map((c) => build(c, registry[parsed.childType]));
    else if (parsed.childEls) children = nodes(parsed.childEls);
    return { type: def.id, values: parsed.values, children };
  };

  const lossless = (node, el) => {
    try {
      const html = renderNode(node, newContext(), registry);
      return canonical(parse(html)) === canonicalSelf(el);
    } catch {
      return false;
    }
  };

  const nodes = (els) => {
    const out = [];
    let run = [];
    const flush = () => {
      if (!run.length) return;
      out.push({ type: "text", values: registry.text.parse(run).values, children: [] });
      run = [];
    };
    for (const el of els) {
      const def = defsFor().find((d) => d.match(el));
      if (def) {
        const node = build(el, def);
        if (lossless(node, el)) {
          flush();
          out.push(node);
          continue;
        }
        stats.raw.push(`${def.id}: ${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} would not come back identical`);
      } else if (TEXT_TAGS.has(el.tagName)) {
        run.push(el);
        continue;
      } else {
        stats.raw.push(`<${el.tagName.toLowerCase()}${el.className ? ` class="${el.className}"` : ""}>`);
      }
      flush();
      out.push({ type: "html", values: registry.html.parse([el]).values, children: [] });
    }
    flush();
    return out;
  };


  // ---- the shell -------------------------------------------------------------------------------------------------
  const top = kidsOf(container);
  const find = (pred) => top.find(pred);
  const crumbEl = find((e) => e.id === "breadcrumb-nav");
  const bannerEl = find((e) => e.tagName === "HEADER" && has(e, "header"));
  const subnavEl = find((e) => e.tagName === "NAV" && has(e, "subnav"));
  const gridEl = find((e) => has(e, "main-grid"));
  const backEl = find((e) => has(e, "back-to-top"));
  if (find((e) => e.tagName === "SECTION" && has(e, "hero"))) return importProgramme();
  if (find((e) => has(e, "media-text--intro"))) return fail("It uses an intro layout (the pathways directory), which needs its own blocks (not built yet).");
  if (!crumbEl || !gridEl) return fail("It has no breadcrumb or no main area.");
  if (gridEl.tagName !== "DIV") return fail(`Its main area is a <${gridEl.tagName.toLowerCase()}>. The template uses a <div>, because the platform already has a <main>.`);
  if (subnavEl && has(subnavEl, "subnav--sticky")) return fail("It uses the sticky in-page subnav (not built yet).");
  const known = new Set([crumbEl, bannerEl, subnavEl, gridEl, backEl].filter(Boolean));
  const stray = top.find((e) => !known.has(e));
  if (stray) return fail(`It has something the shell doesn't expect: <${stray.tagName.toLowerCase()}${stray.className ? ` class="${stray.className}"` : ""}>.`);

  const items = kidsOf(crumbEl.querySelector("ol"));
  const crumb = textOf(items[items.length - 1]);
  const breadcrumb = items.slice(0, -1).map((li) => {
    const a = li.querySelector("a");
    return { label: textOf(a), url: a?.getAttribute("href") ?? "" };
  });

  const gridKids = kidsOf(gridEl);
  const tocEl = gridKids.find((e) => e.id === "table-of-contents");
  const column = gridKids.find((e) => has(e, "content-column"));
  if (!column) return fail("It has no content column.");
  const h1 = column.querySelector("#header-h1");
  const glanceEl = kidsOf(column).find((e) => e.id === "at-a-glance");
  const body = kidsOf(column).find((e) => has(e, "content-body"));
  if (!h1 || !body) return fail("It has no heading or no content area.");

  const tocLabels = tocEl ? new Map([...tocEl.querySelectorAll("a")].map((a) => [(a.getAttribute("href") || "").replace(/^#/, ""), textOf(a)])) : undefined;
  const wide = has(gridEl, "main-grid--wide");
  const preset = Object.keys(SHELLS).find((id) => SHELLS[id].width === (wide ? "wide" : "standard") && SHELLS[id].toc === !!tocEl && SHELLS[id].subnav === !!subnavEl && (SHELLS[id].top === "banner") === !!bannerEl) ?? "information";

  // ---- the content -----------------------------------------------------------------------------------------------
  ctx.tocLabels = tocLabels;

  function importProgramme() {
    layout = "programme";
    const hero = find((e) => e.tagName === "SECTION" && has(e, "hero"));
    const navEl = find((e) => e.tagName === "NAV" && has(e, "subnav"));
    const mainEl = find((e) => has(e, "standard-container--narrow"));
    const backEl2 = find((e) => has(e, "back-to-top"));
    if (!mainEl) return fail("It has no narrow content column.");
    const known2 = new Set([crumbEl, hero, navEl, mainEl, backEl2].filter(Boolean));
    const stray2 = top.find((e) => !known2.has(e));
    if (stray2) return fail(`It has something the Programme layout doesn't expect: <${stray2.tagName.toLowerCase()}${stray2.className ? ` class="${stray2.className}"` : ""}>.`);
    ctx.tocLabels = navEl ? new Map([...navEl.querySelectorAll("a")].map((a) => [(a.getAttribute("href") || "").replace(/^#/, ""), textOf(a)])) : new Map();

    const items2 = kidsOf(crumbEl.querySelector("ol"));
    const crumb2 = textOf(items2[items2.length - 1]);
    const breadcrumb2 = items2.slice(0, -1).map((li) => {
      const a = li.querySelector("a");
      return { label: textOf(a), url: a?.getAttribute("href") ?? "" };
    });

    const pic = (img) => ({ src: img?.getAttribute("src") ?? "", alt: img?.getAttribute("alt") ?? "" });
    const strongs = [...hero.querySelectorAll(".hero__facts-list > li")].map((li) => textOf(li.querySelector("strong")));
    const heroBody = hero.querySelector(".media-text__body > div");
    const levelLink = hero.querySelector(".hero__facts-list .info-callout a");
    const timestamp2 = kidsOf(mainEl).find((e) => e.tagName === "P" && has(e, "timestamp"));
    const sections = kidsOf(mainEl).filter((e) => e !== timestamp2);
    const children2 = nodes(sections);

    const page = {
      schema: SCHEMA,
      baseVersion: container.getAttribute("data-base-version") ?? "4",
      theme: container.getAttribute("data-theme") ?? "gwella",
      shell: { preset: "programme", fixed: true, top: "none", toc: false, width: "standard", subnav: false, glance: false },
      meta: { title: textOf(heroBody?.querySelector("h1")), crumb: crumb2, breadcrumb: breadcrumb2, updated: textOf(timestamp2.querySelector(".timestamp__date")) || textOf(timestamp2).replace(/^Webpage last updated on /, "").replace(/\.$/, "") },
      banner: null,
      subnav: null,
      atAGlance: null,
      programme: {
        logo: pic(heroBody?.querySelector("img.hero__logo")),
        intro: textOf(heroBody?.querySelector("p")),
        image: pic(hero.querySelector(".media-text__media img")),
        level: strongs[0] ?? "",
        levelUrl: levelLink?.getAttribute("href") ?? "",
        eligibility: strongs[1] ?? "",
        applications: strongs[2] ?? "",
      },
      children: children2,
      nextUid: 1,
    };
    let uid2 = 1;
    const number2 = (list) => list.forEach((n) => { n.uid = uid2++; stats.blocks[n.type] = (stats.blocks[n.type] ?? 0) + 1; number2(n.children); });
    number2(page.children);
    page.nextUid = uid2;
    const same2 = canonical(parse(renderPage(page, registry))) === canonicalSelf(container);
    return { ok: true, page, same: same2, raw: stats.raw, blocks: stats.blocks };
  }

  const timestamp = kidsOf(body).find((e) => e.tagName === "P" && has(e, "timestamp"));
  const children = nodes(kidsOf(body).filter((e) => e !== timestamp));

  const page = {
    schema: SCHEMA,
    baseVersion: container.getAttribute("data-base-version") ?? "4",
    theme: container.getAttribute("data-theme") ?? "gwella",
    shell: { preset, top: bannerEl ? "banner" : "none", toc: !!tocEl, width: wide ? "wide" : "standard", subnav: !!subnavEl, glance: !!glanceEl },
    meta: { title: textOf(h1), crumb, breadcrumb, updated: textOf(timestamp?.querySelector(".timestamp__date")) },
    banner: bannerEl ? { src: bannerEl.querySelector("img")?.getAttribute("src") ?? "", alt: bannerEl.querySelector("img")?.getAttribute("alt") ?? "" } : null,
    subnav: subnavEl
      ? { label: subnavEl.getAttribute("aria-label") ?? "", items: [...subnavEl.querySelectorAll("a")].map((a) => ({ label: textOf(a), url: a.getAttribute("href") ?? "", current: a.getAttribute("aria-current") === "page" })) }
      : null,
    atAGlance: glanceEl ? { heading: textOf(glanceEl.querySelector("#at-a-glance-heading")), items: [...glanceEl.querySelectorAll("li")].map(textOf) } : null,
    children,
    nextUid: 1,
  };

  // number the blocks, and count them
  let uid = 1;
  const number = (list) =>
    list.forEach((n) => {
      n.uid = uid++;
      stats.blocks[n.type] = (stats.blocks[n.type] ?? 0) + 1;
      number(n.children);
    });
  number(page.children);
  page.nextUid = uid;

  // the whole page must come back identical too
  const same = canonical(parse(renderPage(page, registry))) === canonicalSelf(container);
  return { ok: true, page, same, raw: stats.raw, blocks: stats.blocks };
}
