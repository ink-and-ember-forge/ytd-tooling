// HTML in, page model out. DOM-agnostic: the caller passes the #page-container element, and `parse(html)` (which returns an element
// holding the parsed markup) so the importer can check its own work.
//
// The importer never changes a page. Every block it recognises is written back out and compared with what it read; if the two differ in
// any way that matters (not whitespace, attribute order or entities), that part is kept as a Custom code block instead. So opening a page
// and exporting it again gives the same page, and anything the library can't yet describe is visible as Custom code, not lost.
import { BLOCKS, BLOCK_LIST } from "../blocks/index.js";
import { TEXT_TAGS } from "../blocks/text.js";
import { SHELLS, FIXED } from "./shells.js";
import { SCHEMA } from "./page.js";
import { unlinkReferences } from "./refs.js";
import { canonicalTidy, canonicalSelfTidy, kidsOf, has, textOf } from "./dom.js";
import { newContext, renderNode, renderPage } from "./serialize.js";
import { readAnchor } from "../blocks/home.js";
import { isHandWrittenRoles, readHandWrittenRoles } from "./roles-import.js";

// Reads a page into blocks. `choices` says what to do with each part that does not come back identical, by the id the part has in the
// `problems` list this returns ("p1", "p2" ... in reading order, the same every time for the same page):
//   - a part the template can edit but would write differently ("lossy"): "template" (use the block, written the template's way),
//     "custom" (keep its code exactly, the default here so that nothing changes unless asked) or "leave" (for one of the fixed
//     sections of the Programme page: the template's blank section; for anything else: leave it out);
//   - a part the template has no block for ("unreadable"): "custom" (the default) or "leave" (leave it out).
export function importPage(original, options = {}) {
  // The shared footer is not the page's own content: note that the page has it, and read the page without it.
  const slot = original.querySelector("[data-ytd-footer]");
  if (!slot) {
    const result = importContent(original, options);
    // The hand-written profession page gets the shared footer, like every page the builder makes.
    if (result.ok) result.page.footer = !!result.handWritten;
    return result;
  }
  const [parent, after] = [slot.parentNode, slot.nextSibling];
  slot.remove();
  try {
    const result = importContent(original, options);
    if (result.ok) result.page.footer = true;
    return result;
  } finally {
    parent.insertBefore(slot, after); // the caller's page is left as it was
  }
}

function importContent(original, { parse, registry = BLOCKS, choices = {} } = {}) {
  const stats = { blocks: {}, raw: [] };
  const problems = [];
  let accepted = 0; // changes accepted by a choice: a part that holds one is not also a difference of its own
  const fail = (reason) => ({ ok: false, reason });
  const container = unlinkReferences(original); // read with the markers typed out; compared, at the end, with the page as it was

  let layout = "free";
  const ctx = { tocLabels: undefined };
  const defsFor = () => BLOCK_LIST.filter((d) => d.match && (layout === "free" ? !d.page || d.anyPage : d.page === layout || FIXED[layout].blocks?.includes(d.id)));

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
      return canonicalTidy(parse(html)) === canonicalSelfTidy(el);
    } catch {
      return false;
    }
  };

  // A new block with what the template starts it with (for "leave" on a fixed layout).
  const blank = (type) => {
    const def = registry[type];
    const make = (spec) => ({ type: spec.type, values: { ...registry[spec.type].defaults(), ...spec.values }, children: (spec.children ?? registry[spec.type].starter?.() ?? []).map(make) });
    return make({ type, children: def.starter?.() });
  };
  const report = (kind, def, el, node, reason) => {
    const p = {
      id: `p${problems.length + 1}`,
      kind,
      block: def?.id ?? null,
      label: def?.label ?? null,
      tag: `<${el.tagName.toLowerCase()}${el.id ? ` id="${el.id}"` : ""}${el.className ? ` class="${el.className}"` : ""}>`,
      text: textOf(el).slice(0, 160),
      reason,
      leave: def?.placement === "programme" ? "blank" : "remove", // what "leave" does: put the template's blank section there, or leave it out
      before: el.outerHTML,
      after: node ? renderNode(node, newContext(), registry) : "",
      choice: "",
    };
    problems.push(p);
    return p;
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
        const before = accepted;
        const node = build(el, def);
        if (accepted !== before || lossless(node, el)) {
          flush();
          out.push(node);
          continue;
        }
        const p = report("lossy", def, el, node, "The template can edit this, but would write it a little differently.");
        p.choice = choices[p.id] ?? "custom";
        if (p.choice === "template") {
          accepted++;
          flush();
          out.push(node);
          continue;
        }
        if (p.choice === "leave") {
          accepted++;
          flush();
          if (def.placement === "programme") out.push(blank(def.id)); // a fixed section of the Programme page cannot be missing
          continue;
        }
        stats.raw.push(`${def.id}: ${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} would not come back identical`);
      } else if (TEXT_TAGS.has(el.tagName)) {
        run.push(el);
        continue;
      } else {
        const p = report("unreadable", null, el, null, "The template has no block for this.");
        p.choice = choices[p.id] ?? "custom";
        if (p.choice === "leave") {
          accepted++;
          flush();
          continue;
        }
        stats.raw.push(`<${el.tagName.toLowerCase()}${el.className ? ` class="${el.className}"` : ""}>`);
      }
      flush();
      out.push({ type: "html", values: registry.html.parse([el]).values, children: [] });
    }
    flush();
    return out;
  };


  const withoutCrumb = () => {
    const copy = original.cloneNode(true);
    copy.querySelector(":scope > #breadcrumb-nav")?.remove();
    return copy;
  };

  // ---- the shell -------------------------------------------------------------------------------------------------
  const top = kidsOf(container);
  const find = (pred) => top.find(pred);
  // The CMS draws the breadcrumb now. An older page that still has one is read without it (and written back without it).
  const crumbEl = find((e) => e.id === "breadcrumb-nav");
  const bannerEl = find((e) => e.tagName === "HEADER" && has(e, "header"));
  const subnavEl = find((e) => e.tagName === "NAV" && has(e, "subnav"));
  const gridEl = find((e) => has(e, "main-grid"));
  const backEl = find((e) => has(e, "back-to-top"));
  if (find((e) => has(e, "home-hero"))) return importHomepage();
  if (isHandWrittenRoles(container) || container.querySelector(".content-body.roles")) return importRoles();
  if (find((e) => has(e, "hub-programmes"))) return importHub();
  if (find((e) => e.tagName === "SECTION" && has(e, "hero"))) return importProgramme();
  const introEl = find((e) => has(e, "media-text--intro"));
  const pathwaysEl = container.querySelector(".pathways");
  if (introEl && !pathwaysEl && (container.querySelector(".filters") || !has(gridEl ?? introEl, "main-grid--wide"))) return fail("It uses an intro layout with the old filters of the pathways directory, which the builder can't read. Start a new page from the pathways template.");
  if (!gridEl) return fail("It has no main area.");
  if (gridEl.tagName !== "DIV") return fail(`Its main area is a <${gridEl.tagName.toLowerCase()}>. The template uses a <div>, because the platform already has a <main>.`);
  if (subnavEl && has(subnavEl, "subnav--sticky")) return fail("It uses the sticky in-page subnav (not built yet).");
  const known = new Set([crumbEl, bannerEl, introEl, subnavEl, gridEl, backEl].filter(Boolean));
  const stray = top.find((e) => !known.has(e));
  if (stray) return fail(`It has something the shell doesn't expect: <${stray.tagName.toLowerCase()}${stray.className ? ` class="${stray.className}"` : ""}>.`);

  const gridKids = kidsOf(gridEl);
  const column = gridKids.find((e) => has(e, "content-column"));
  if (!column) return fail("It has no content column.");
  // In the column now; a page made before that has it beside the column. Both are read, and both are written back in the new order.
  const tocEl = [...kidsOf(column), ...gridKids].find((e) => e.id === "table-of-contents");
  const h1 = (introEl ?? column).querySelector("#header-h1");
  const glanceEl = kidsOf(column).find((e) => e.id === "at-a-glance");
  const body = kidsOf(column).find((e) => has(e, "content-body"));
  if (!h1 || !body) return fail("It has no heading or no content area.");

  const tocLabels = tocEl ? new Map([...tocEl.querySelectorAll("a")].map((a) => [(a.getAttribute("href") || "").replace(/^#/, ""), textOf(a)])) : undefined;
  const wide = has(gridEl, "main-grid--wide");
  let preset = Object.keys(SHELLS).find((id) => SHELLS[id].width === (wide ? "wide" : "standard") && SHELLS[id].toc === !!tocEl && SHELLS[id].subnav === !!subnavEl && (SHELLS[id].top === "banner") === !!bannerEl) ?? "information";

  // ---- the content -----------------------------------------------------------------------------------------------
  ctx.tocLabels = tocLabels;
  if (pathwaysEl) layout = "directory-pathways";

  function importHomepage() {
    layout = "homepage";
    const hero = find((e) => has(e, "home-hero"));
    const sections = top.filter((e) => e !== hero && e !== crumbEl && e !== backEl);
    const h1 = hero.querySelector("h1");
    if (!h1) return fail("The top of the page is missing its title.");
    const img = hero.querySelector(".home-hero__media img");
    const page = {
      schema: SCHEMA,
      baseVersion: container.getAttribute("data-base-version") ?? "4",
      theme: container.getAttribute("data-theme") ?? "gwella",
      shell: { preset: "homepage", fixed: true, top: "none", toc: false, width: "wide", subnav: false, glance: false },
      meta: { title: textOf(h1), updated: "[date]" },
      banner: null,
      subnav: null,
      atAGlance: null,
      home: {
        intro: textOf(hero.querySelector(".home-hero__body p")),
        button1: readAnchor(hero.querySelector("a.btn--light")),
        button2: readAnchor(hero.querySelector("a.btn--light-outline")),
        image: { src: img?.getAttribute("src") ?? "", alt: img?.getAttribute("alt") ?? "" },
      },
      children: nodes(sections),
      nextUid: 1,
    };
    if (canonicalSelfTidy(parse(renderPage(page, registry)).querySelector(".home-hero")) !== canonicalSelfTidy(hero))
      return fail("The top of the page is written differently from the template, so it would be changed.");
    let uid = 1;
    const number = (list) => list.forEach((n) => { n.uid = uid++; stats.blocks[n.type] = (stats.blocks[n.type] ?? 0) + 1; number(n.children); });
    number(page.children);
    page.nextUid = uid;
    const same = canonicalTidy(parse(renderPage(page, registry))) === canonicalSelfTidy(withoutCrumb());
    return { ok: true, page, same, raw: stats.raw, blocks: stats.blocks, problems, lost: lostParts(withoutCrumb(), parse(renderPage(page, registry))) };
  }

  // The Profession guidance page, as the builder writes it, or as it was first written by hand.
  function importRoles() {
    layout = "role-guidance";
    const handWritten = isHandWrittenRoles(container);
    let read;
    if (handWritten) read = readHandWrittenRoles(container);
    else {
      const body = container.querySelector(".content-body.roles");
      const content = body.querySelector(":scope > .roles__content");
      const h1 = container.querySelector("#header-h1");
      const img = container.querySelector("header.header img");
      if (!content || !h1) return fail("It is missing the title or the profession groups.");
      ctx.tocLabels = new Map([...body.querySelectorAll(".roles__links a")].map((a) => [(a.getAttribute("href") || "").replace(/^#/, ""), textOf(a)]));
      const intro = [];
      for (const el of kidsOf(body)) {
        if (el.id === "profession-groups") break;
        intro.push(el);
      }
      read = {
        theme: container.getAttribute("data-theme") ?? "gwella",
        title: textOf(h1),
        updated: textOf(body.querySelector(":scope > .timestamp .timestamp__date")),
        banner: { src: img?.getAttribute("src") ?? "", alt: img?.getAttribute("alt") ?? "" },
        intro: intro.map((e) => e.outerHTML).join(""),
        children: nodes(kidsOf(content)),
      };
    }
    const page = {
      schema: SCHEMA,
      baseVersion: container.getAttribute("data-base-version") ?? "4",
      theme: read.theme,
      shell: { preset: "role-guidance", fixed: true, top: "banner", toc: false, width: "standard", subnav: false, glance: false },
      meta: { title: read.title, updated: read.updated },
      banner: read.banner,
      subnav: null,
      atAGlance: null,
      guide: { intro: read.intro },
      children: read.children,
      nextUid: 1,
    };
    let uid = 1;
    const number = (list) => list.forEach((n) => { n.uid = uid++; stats.blocks[n.type] = (stats.blocks[n.type] ?? 0) + 1; number(n.children); });
    number(page.children);
    page.nextUid = uid;
    const written = parse(renderPage(page, registry));
    const same = !handWritten && canonicalTidy(parse(renderPage(page, registry))) === canonicalSelfTidy(withoutCrumb());
    // The date and its full stop are one word on the hand-written page and two pieces on the new one: not a loss.
    const stop = `${page.meta.updated.split(" ").pop()}.`;
    const lost = lostParts(withoutCrumb(), written).filter((w) => w !== stop);
    return { ok: true, handWritten, page, same, raw: stats.raw, blocks: stats.blocks, problems, lost };
  }

  function importHub() {
    layout = "organisation-hub";
    const hero = find((e) => e.tagName === "SECTION" && has(e, "hero"));
    const navEl = find((e) => e.tagName === "NAV" && has(e, "subnav"));
    const band = find((e) => has(e, "hub-programmes"));
    const mainEl = find((e) => has(e, "standard-container--narrow"));
    if (!hero || !mainEl) return fail("It is missing the top or the lower part of an organisation hub.");
    const known = new Set([crumbEl, hero, navEl, band, mainEl, backEl].filter(Boolean));
    const stray = top.find((e) => !known.has(e));
    if (stray) return fail(`It has something the organisation hub doesn't expect: <${stray.tagName.toLowerCase()}${stray.className ? ` class="${stray.className}"` : ""}>.`);

    const pic = (img) => ({ src: img?.getAttribute("src") ?? "", alt: img?.getAttribute("alt") ?? "" });
    const heroBody = hero.querySelector(".media-text__body > div");
    const h1 = heroBody?.querySelector("h1");
    const logo = heroBody?.querySelector("img.hero__logo");
    const aboutEl = heroBody?.querySelector("p.hero__about");
    const link = aboutEl?.querySelector("a");
    if (!h1 || !link) return fail("The top of the page is missing its title or the link to the organisation's website.");
    const name = [...link.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join("").trim().replace(/^About\s*/, "");
    const stamp = kidsOf(mainEl).find((e) => e.tagName === "P" && has(e, "timestamp"));
    const page = {
      schema: SCHEMA,
      baseVersion: container.getAttribute("data-base-version") ?? "4",
      theme: container.getAttribute("data-theme") ?? "gwella",
      shell: { preset: "organisation-hub", fixed: true, top: "none", toc: false, width: "wide", subnav: false, glance: false },
      meta: { title: textOf(h1), updated: textOf(stamp?.querySelector(".timestamp__date")) },
      banner: null,
      subnav: null,
      atAGlance: null,
      hub: {
        name,
        logo: pic(logo),
        intro: kidsOf(heroBody).filter((e) => e !== h1 && e !== logo && e !== aboutEl).map((e) => e.outerHTML).join(""),
        about: link.getAttribute("href") ?? "",
        image: pic(hero.querySelector(".media-text__media img")),
      },
      children: nodes([band, ...kidsOf(mainEl).filter((e) => e !== stamp)]),
      nextUid: 1,
    };
    // The top is not a block, so it can't be kept as Custom code.
    if (canonicalSelfTidy(parse(renderPage(page, registry)).querySelector("section.hero")) !== canonicalSelfTidy(hero))
      return fail("The top of the page is written differently from the template, so it would be changed.");
    let uid = 1;
    const number = (list) => list.forEach((n) => { n.uid = uid++; stats.blocks[n.type] = (stats.blocks[n.type] ?? 0) + 1; number(n.children); });
    number(page.children);
    page.nextUid = uid;
    const same = canonicalTidy(parse(renderPage(page, registry))) === canonicalSelfTidy(withoutCrumb());
    return { ok: true, page, same, raw: stats.raw, blocks: stats.blocks, problems, lost: lostParts(withoutCrumb(), parse(renderPage(page, registry))) };
  }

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
      meta: { title: textOf(heroBody?.querySelector("h1")), updated: textOf(timestamp2.querySelector(".timestamp__date")) || textOf(timestamp2).replace(/^Webpage last updated on /, "").replace(/\.$/, "") },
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
    const same2 = canonicalTidy(parse(renderPage(page, registry))) === canonicalSelfTidy(withoutCrumb());
    return { ok: true, page, same: same2, raw: stats.raw, blocks: stats.blocks, problems, lost: lostParts(withoutCrumb(), parse(renderPage(page, registry))) };
  }

  const timestamp = kidsOf(body).find((e) => e.tagName === "P" && has(e, "timestamp"));
  const cardsEl = pathwaysEl?.querySelector(".card-grid--pathways");
  const children = nodes(cardsEl ? kidsOf(cardsEl) : kidsOf(body).filter((e) => e !== timestamp));

  // A wide page of tiles, with nothing a tile directory does not offer (Custom code aside), is one; so is one with the intro.
  const tiles = SHELLS["directory-tiles"];
  const types = [];
  const collect = (list) => list.forEach((n) => { types.push(n.type); collect(n.children); });
  collect(children);
  if (introEl || (wide && !tocEl && !subnavEl && types.includes(tiles.needs) && types.every((t) => t === "html" || tiles.blocks.includes(t)))) preset = "directory-tiles";

  if (pathwaysEl) preset = "directory-pathways";

  let intro = null;
  if (introEl) {
    const body2 = introEl.querySelector(":scope > .media-text__body");
    const words = body2 ? kidsOf(body2).filter((e) => e !== h1) : [];
    intro = { html: words.map((e) => e.outerHTML).join(""), image: introEl.querySelector(":scope > .media-text__media img")?.getAttribute("src") ?? "" };
  }

  const page = {
    schema: SCHEMA,
    baseVersion: container.getAttribute("data-base-version") ?? "4",
    theme: container.getAttribute("data-theme") ?? "gwella",
    shell: { preset, ...(pathwaysEl && { fixed: true }), top: introEl ? "intro" : bannerEl ? "banner" : "none", toc: !!tocEl, width: wide ? "wide" : "standard", subnav: !!subnavEl, glance: !!glanceEl },
    meta: { title: textOf(h1), updated: textOf(timestamp?.querySelector(".timestamp__date")) },
    banner: bannerEl ? { src: bannerEl.querySelector("img")?.getAttribute("src") ?? "", alt: bannerEl.querySelector("img")?.getAttribute("alt") ?? "" } : null,
    subnav: subnavEl
      ? { label: subnavEl.getAttribute("aria-label") ?? "", items: [...subnavEl.querySelectorAll("a")].map((a) => ({ label: textOf(a), url: a.getAttribute("href") ?? "", current: a.getAttribute("aria-current") === "page" })) }
      : null,
    atAGlance: glanceEl ? { heading: textOf(glanceEl.querySelector("#at-a-glance-heading")), items: [...glanceEl.querySelectorAll("li")].map(textOf) } : null,
    ...(intro && { intro }),
    children,
    nextUid: 1,
  };
  // The intro is not a block, so it can't be kept as Custom code: if it would not come back as it is, say so rather than change it.
  if (introEl && canonicalSelfTidy(parse(renderPage(page, registry)).querySelector(".media-text--intro")) !== canonicalSelfTidy(introEl))
    return fail("The title and picture at the top are written differently from the template (for example, the picture has a description), so they would be changed.");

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
  const same = canonicalTidy(parse(renderPage(page, registry))) === canonicalSelfTidy(withoutCrumb());
  return { ok: true, page, same, raw: stats.raw, blocks: stats.blocks, problems, lost: lostParts(withoutCrumb(), parse(renderPage(page, registry))) };
}

// What the page had that would not be there afterwards: words, and the addresses and descriptions of links and pictures. Only the blocks
// can be kept as Custom code, so anything extra around them (beside the banner, say) would otherwise go without a word.
function lostParts(before, after) {
  const read = (root) => {
    const words = [];
    const visit = (node) => {
      if (node.nodeType === 3) words.push(...node.nodeValue.split(/\s+/).filter(Boolean));
      if (node.nodeType !== 1) return;
      for (const name of ["href", "src", "alt"]) if (node.getAttribute(name)) words.push(node.getAttribute(name));
      node.childNodes.forEach(visit);
    };
    root.normalize(); // a word can arrive as two pieces of text, split at an apostrophe
    visit(root);
    return words;
  };
  const left = new Map();
  for (const w of read(after)) left.set(w, (left.get(w) ?? 0) + 1);
  return read(before).filter((w) => {
    const n = left.get(w) ?? 0;
    left.set(w, n - 1);
    return n <= 0;
  });
}
