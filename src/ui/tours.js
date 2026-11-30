// The tours' content: which element each step points at, and what it says.
// The engine is tour.js. Add a view's tour here and give the view's id as the key;
// the header's "? Tour" button shows only for views that have one.
// Bodies are trusted HTML (our own text). `ctx` lets a step reach into the page: { setRail(open) }.
const active = (sel) => () => document.querySelector(".panel.active " + sel);

export function buildTours(ctx) {
  // Upgrade and Validate exist only in developer mode, so the tours mention them only then.
  const dev = !!ctx.devMode;
  return {
    build: [
      {
        title: "Welcome to the page builder",
        body: "<p>A page is built from blocks, a bit like Lego bricks. A section is a block. So is an accordion, and so is a set of cards. Each block has its own tab.</p><p>You fill in a short form and watch your page appear. Then you copy the code and paste it into thinqi.</p><p>This tour takes about a minute. Use the <kbd>←</kbd> <kbd>→</kbd> keys to go forward and back, and <kbd>Esc</kbd> to stop.</p>",
      },
      {
        target: "#tabbar",
        title: "Pick a block",
        body: "<p>Pick the block you want from this list. They are grouped as Structure, Content, Interactive and Links. The builder remembers the last one you used.</p>",
        before: () => ctx.setRail(true),
        placement: "right",
      },
      {
        target: active(".panel-form"),
        title: "Fill in the form",
        body: "<p>Type in the boxes. The page updates as you type, so there is no Generate button to press.</p><p>Some blocks have lists, like cards or buttons. You can shrink each one to a single line, move it up or down, copy it, or remove it. If you remove one by accident, press Undo.</p>",
      },
      {
        target: active(".preview-card"),
        title: "Watch it appear",
        body: "<p>This is what your page will look like. Use Desktop, Tablet and Phone to see it on different screen sizes.</p><p><strong>Click anything in the preview</strong> and the builder takes you to the box that controls it. You can also open the preview in its own window, which is handy if you have a second screen.</p>",
        placement: "left",
      },
      {
        target: active(".output-card"),
        title: "Copy the code",
        body: "<p>This is the code for your block. The HTML tab is the part you paste into your thinqi page. Press <strong>Copy HTML</strong> to copy it.</p><p>Some blocks also have CSS and JS tabs. This is extra code that makes the block look and work properly. It goes into your page's base CSS and base JS.</p><p>Some blocks have an Explain tab too. It explains the code, bit by bit, in plain words.</p>",
        placement: "left",
      },
      {
        target: active(".panel-actions"),
        title: "How it works, and Reset",
        body: "<p><strong>ⓘ How it works</strong> explains the block in plain words. <strong>Reset this block</strong> empties the form so you can start again. If that was a mistake, press Undo.</p>",
        placement: "bottom",
      },
      {
        target: ".theme-toggle",
        title: "Pick the theme",
        body: "<p>Choose Gwella or Y Tŷ Dysgu. The builder changes colour (burgundy or blue) so you can see which one you are building for. The base code you download matches your choice.</p>",
        placement: "bottom",
      },
      {
        target: "#menu-base",
        title: "Base code",
        body: "<p>For every new thinqi page, download these three pieces of base code once and paste each one in. They set up the basics of the page. You can leave out the contents list here if your page doesn't need one.</p>",
        placement: "bottom",
      },
      {
        target: "#menu-project",
        title: "Your work is saved",
        body: "<p>Your work saves by itself in this browser. To keep a backup, or to carry on from another computer, save the project to a file. You can load it back later.</p>",
        placement: "bottom",
      },
      {
        target: "#modes",
        title: "More tools",
        body: dev
          ? "<p><strong>Upgrade a page</strong> brings an old page up to date. <strong>Validate code</strong> checks a page's code for mistakes. <strong>What's changed</strong> lists every update to the builder.</p>"
          : "<p><strong>What's changed</strong> lists every update to the builder, newest first.</p>",
        placement: "bottom",
      },
      {
        target: "#tour-btn",
        title: "That's it",
        body: "<p>Press this button to take the tour again whenever you like. It also has a short tour for the What's changed page.</p>",
        placement: "bottom",
      },
    ],

    changelog: [
      {
        target: "#view-changelog .panel-desc",
        title: "What's changed",
        body: "<p>Release notes for the page builder, newest first. The current version is the newest release; there is no separate number to look up.</p><p>When something has changed since you last opened the builder, a short pop-up tells you so.</p>",
        placement: "bottom",
      },
      {
        target: "#view-changelog .release",
        title: "One card per release",
        body: "<p>Each release has a version, a date and a one-line summary. The number tells you how much to care:</p><ul><li><strong>Patch</strong> (3.4.<em>1</em>): a fix or a tidy-up.</li><li><strong>Minor</strong> (3.<em>5</em>.0): something new to use, or a design change you would notice.</li><li><strong>Major</strong> (<em>4</em>.0.0): pages have to be rebuilt.</li></ul>",
        placement: "bottom",
      },
      {
        target: "#view-changelog .change-card",
        title: "Each change, in plain English",
        body: "<p>A change has an id, a coloured type (additive, visual, behaviour, fix, breaking or tool-only) and a summary. The line under it says which part of the code it touches.</p>",
        placement: "bottom",
      },
      {
        target: "#view-changelog .change-type--action",
        title: "What your page needs",
        body: "<p>This tag says what to do about a change: copy the new code in, hand edit the page, or rebuild it in the tool. No tag means nothing to do.</p>",
        placement: "bottom",
      },
      ...(dev ? [{
        target: '.mode-btn[data-view="upgrade"]',
        title: "Updating an old page?",
        body: "<p><strong>Upgrade a page</strong> reads this same history to work out which changes apply to your page and what to do about each.</p>",
        placement: "bottom",
      }] : []),
    ],
  };
}
