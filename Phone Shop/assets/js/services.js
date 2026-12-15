/* ==========================================================================
   NM Wireless — services.html only (load after main.js, classic + defer).
   [data-svc-spy] jump bar:
     · scroll-spy: the link for the section under the bar gets .is-active + aria-current="true"
     · progress rail: sets --svc-p (0…1) on the bar as you scroll through the four categories
     · chip row: edge fades (.has-overflow / .at-start / .at-end, styled in style.css)
       and the active chip is centred in the row on narrow screens
   ========================================================================== */
(function () {
  "use strict";
  var nav = document.querySelector("[data-svc-spy]");
  if (!nav) return;
  var row = nav.querySelector(".filter-row");
  var links = Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]'));
  var secs = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
  if (secs.some(function (s) { return !s; })) return;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var current = -2;

  function edges() {
    if (!row) return;
    var over = row.scrollWidth > row.clientWidth + 2;
    row.classList.toggle("has-overflow", over);
    row.classList.toggle("at-start", row.scrollLeft < 4);
    row.classList.toggle("at-end", row.scrollLeft + row.clientWidth >= row.scrollWidth - 4);
  }

  function centre(a) {
    if (!row || row.scrollWidth <= row.clientWidth + 2) return;
    var left = a.offsetLeft - (row.clientWidth - a.offsetWidth) / 2;
    if (row.scrollTo) row.scrollTo({ left: left, behavior: reduce ? "auto" : "smooth" });
    else row.scrollLeft = left;
  }

  function setActive(i) {
    if (i === current) return;
    current = i;
    links.forEach(function (a, k) {
      var on = k === i;
      a.classList.toggle("is-active", on);
      if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    if (i >= 0) centre(links[i]);
  }

  function update(y, vh) {
    vh = vh || window.innerHeight;
    var nr = nav.getBoundingClientRect();
    var probe = nr.bottom + Math.min(160, vh * 0.18);
    var stuck = nr.top <= (parseFloat(getComputedStyle(nav).top) || 0) + nr.height; // docked, or about to dock
    var idx = -1;
    secs.forEach(function (s, k) { if (s.getBoundingClientRect().top <= probe) idx = k; });
    var last = secs[secs.length - 1].getBoundingClientRect();
    if (!stuck || last.bottom < probe - 40) idx = -1; // bar not docked yet, or past the categories
    setActive(idx);
    var first = secs[0].getBoundingClientRect().top;
    var p = (probe - first) / Math.max(1, last.bottom - first);
    nav.style.setProperty("--svc-p", Math.min(1, Math.max(0, p)).toFixed(4));
  }

  if (row) {
    row.addEventListener("scroll", edges, { passive: true });
    window.addEventListener("resize", edges);
    edges();
  }
  if (window.NM && typeof window.NM.onScroll === "function") window.NM.onScroll(update);
  else {
    var ticking = false;
    var kick = function () { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; update(); }); } };
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    update();
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { edges(); update(); });
})();
