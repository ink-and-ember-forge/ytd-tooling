// Mockup-only behaviour for the block library page: filters and the "view HTML" panels.
(function () {
  function ph(a, colour) {
    var p = a.split("|"),
      l = p[0],
      w = +p[1],
      h = +p[2],
      c = colour;
    return (
      "data:image/svg+xml;utf8," +
      encodeURIComponent(
        "<svg xmlns='http://www.w3.org/2000/svg' width='" +
          w +
          "' height='" +
          h +
          "' viewBox='0 0 " +
          w +
          " " +
          h +
          "'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='" +
          c +
          "'/><stop offset='1' stop-color='" +
          c +
          "' stop-opacity='.55'/></linearGradient></defs><rect width='" +
          w +
          "' height='" +
          h +
          "' fill='url(#g)'/><text x='50%' y='50%' fill='#fff' font-family='sans-serif' font-size='" +
          Math.max(14, Math.floor(h / 9)) +
          "' text-anchor='middle' dominant-baseline='middle' opacity='.9'>" +
          l.replace(/&/g, "&amp;") +
          "</text></svg>",
      )
    );
  }
  function drawPlaceholders() {
    var colour = getComputedStyle(
      document.getElementById("page-container"),
    ).getPropertyValue("--primary-colour");
    [].forEach.call(document.querySelectorAll("img[data-ph]"), function (i) {
      i.src = ph(i.getAttribute("data-ph"), colour.trim());
    });
  }
  drawPlaceholders();
  const bar = document.querySelector(".lib-bar");
  const head = document.querySelector(".mock-site-header");
  const setBarHeight = () => {
    document.documentElement.style.setProperty(
      "--lib-head-h",
      head.offsetHeight + "px",
    );
    document.documentElement.style.setProperty(
      "--lib-bar-h",
      bar.offsetHeight + "px",
    );
  };
  new ResizeObserver(setBarHeight).observe(bar);
  new ResizeObserver(setBarHeight).observe(head);
  setBarHeight();
  if (window.matchMedia("(max-width: 1000px)").matches) {
    document.querySelector(".lib-legend").open = false;
  }
  document.addEventListener("mock-themechange", drawPlaceholders);
  var q = document.getElementById("lib-q"),
    tp = document.getElementById("lib-tpl"),
    st = "all";
  var blks = [].slice.call(document.querySelectorAll(".blk")),
    cats = [].slice.call(document.querySelectorAll(".cat"));
  function apply() {
    var s = q.value.trim().toLowerCase(),
      t = tp.value,
      shown = 0;
    blks.forEach(function (b) {
      var ok =
        (st === "all" || b.dataset.status === st) &&
        (t === "all" || b.dataset.tpl.indexOf(t) > -1) &&
        (!s ||
          b.dataset.name.indexOf(s) > -1 ||
          b.textContent.toLowerCase().indexOf(s) > -1);
      b.hidden = !ok;
      if (ok) shown++;
    });
    cats.forEach(function (c) {
      var n = c.querySelectorAll(".blk:not([hidden])").length;
      c.hidden = !n;
      var k = document.querySelector('.cnt[data-cat="' + c.dataset.cat + '"]');
      if (k) k.textContent = n;
    });
    document.getElementById("lib-count").textContent =
      shown + " of " + blks.length + " blocks";
    document.getElementById("lib-empty").hidden = shown > 0;
  }
  q.addEventListener("input", apply);
  tp.addEventListener("change", apply);
  [].forEach.call(document.querySelectorAll("[data-st]"), function (b) {
    b.addEventListener("click", function () {
      st = b.dataset.st;
      [].forEach.call(document.querySelectorAll("[data-st]"), function (x) {
        x.classList.toggle("is-on", x === b);
      });
      apply();
    });
  });
  [].forEach.call(document.querySelectorAll(".src"), function (b) {
    b.addEventListener("click", function () {
      var a = b.closest(".blk"),
        box = a.querySelector(".srcbox");
      if (box.hidden) {
        var h = a
          .querySelector(".stage")
          .innerHTML.replace(/src="data:[^"]*"/g, 'src="(placeholder image)"')
          .replace(/ style="height:\d+px"/, "");
        box.textContent = h;
        box.hidden = false;
        b.textContent = "Hide HTML";
      } else {
        box.hidden = true;
        b.textContent = "Show HTML";
      }
    });
  });
  apply();
})();
