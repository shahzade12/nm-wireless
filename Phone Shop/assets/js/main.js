/* ==========================================================================
   NM Wireless — core site script (no dependencies)
   Modules: config · icons · header/nav · motion · forms · stepper ·
            mail-in packing slip · catalog · modal · utilities ·
            product art · steps timeline · inner-hero 3D · route map
   Public API: NM.config · NM.openModal(id, values) · NM.closeModal() · NM.toast()
               NM.onScroll(fn(y, vh)) — one rAF-throttled scroll/resize bus
               NM.art(key) → decorative SVG string · NM.artKeys
   Events:     'nm:filter' on document, detail {key, value}, fired by catalog filter buttons
   Data attributes (markup contracts are documented next to each module):
     data-reveal[=up|left|right|zoom|flip] + data-delay  → .is-visible, then .is-revealed once settled
     data-tilt="deg" [data-tilt-lift="px"]                 pointer tilt (product cards get it automatically)
     data-hero3d="exploded|orbit|stack" data-brand data-labels data-items data-cards
       data-sync-filter data-tilt-max data-scroll         CSS 3D inner-hero visual (style.css §21)
     data-route-map                                       SVG Canada → Brockville journey (style.css §22)
     data-success-parcel                                  self-sealing 3D box on form success (style.css §24)
     .art-tile[data-art="key"]                            injects NM.art(key) (style.css §20)
     input[name=time_window][data-from][data-to]          booking windows vs. opening hours; [data-day-hours]
     data-catalog-reset                                   clears search + filters (inside [data-no-results])
   ========================================================================== */
(function () {
  "use strict";

  /* ---------------------------------------------------------------------
     CONFIG — edit business details here. Used by forms, slips and status.
     formEndpoint: leave '' to send requests through the visitor's email app
     (mailto). Paste a Formspree / Getform / Basin endpoint URL here to have
     forms submit directly in the background instead.
  --------------------------------------------------------------------- */
  var CONFIG = {
    name: "NM Wireless",
    phone: "+16135721015",
    phoneDisplay: "(613) 572-1015",
    email: "nmwirelessinfo@gmail.com",
    address: {
      street: "92 King St West",
      city: "Brockville",
      province: "ON",
      postal: "K6V 3P9", // format "A1A 1A1"; shown in data-address blocks, the copy button and the packing slip
      country: "Canada"
    },
    timezone: "America/Toronto",
    // 0 = Sunday … 6 = Saturday. [open, close] in 24h hours.
    hours: { 0: null, 1: [9, 18], 2: [9, 18], 3: [9, 18], 4: [9, 18], 5: [9, 18], 6: [9, 15] }, // null = closed (Sunday)
    formEndpoint: "https://formspree.io/f/mdezzdlr"
  };

  var NM = (window.NM = window.NM || {});
  NM.config = CONFIG;

  var doc = document;
  var root = doc.documentElement;
  root.classList.remove("no-js");
  root.classList.add("js");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function on(el, ev, fn, opts) { if (el) el.addEventListener(ev, fn, opts || false); }
  function escapeHTML(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fullAddress(sep) {
    var a = CONFIG.address;
    var cityLine = a.city + ", " + a.province + (a.postal ? " " + a.postal : "");
    return [CONFIG.name, a.street, cityLine, a.country].join(sep || "\n");
  }
  NM.fullAddress = fullAddress;

  /* ---------------------------------------------------------------------
     ICONS — SVG sprite injected once; use <svg class="i"><use href="#i-NAME"/></svg>
  --------------------------------------------------------------------- */
  var ICONS = {
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    smartphone: '<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M12 18h.01"/>',
    tablet: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M18 12h.01"/>',
    laptop: '<path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"/>',
    gamepad: '<path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/><rect x="2" y="6" width="20" height="12" rx="3"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
    package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    "arrow-left": '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    star: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
    sparkles: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/><path d="M19 3v4M17 5h4M5 17v4M3 19h4"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    battery: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
    plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    headphones: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    instagram: '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C9 3 12 8 12 8s3-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.56-2.5 5.56-5.55C21.97 6.01 17.46 2 12 2z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    store: '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M2 7h20v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    tag: '<path d="M12 2H2v10l9.29 9.29a1 1 0 0 0 1.41 0l8.59-8.59a1 1 0 0 0 0-1.41Z"/><circle cx="7" cy="7" r="1.5"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    speaker: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    thermo: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
    infinity: '<path d="M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.33-6 4Z"/>',
    external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    navigation: '<path d="m3 11 19-9-9 19-2-8-8-2z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>'
  };
  NM.icons = Object.keys(ICONS);
  NM.icon = function (name, cls) {
    return '<svg class="' + (cls || "i") + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"/></svg>';
  };
  (function injectSprite() {
    var syms = Object.keys(ICONS).map(function (k) {
      return '<symbol id="i-' + k + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[k] + "</symbol>";
    }).join("");
    var holder = doc.createElement("div");
    holder.setAttribute("aria-hidden", "true");
    holder.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    // Shared paint servers for product art (.pm-art) and the route map — defined once, referenced by url(#id).
    var defs = '<defs>' +
      '<linearGradient id="nmg-body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3354"/><stop offset=".55" stop-color="#1a1628"/><stop offset="1" stop-color="#0c0b14"/></linearGradient>' +
      '<linearGradient id="nmg-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="nmg-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eceaf6"/><stop offset=".5" stop-color="#a9a6bc"/><stop offset="1" stop-color="#5d5a70"/></linearGradient>' +
      '<radialGradient id="nmg-lens" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#8ea0ff"/><stop offset=".18" stop-color="#1b1d3a"/><stop offset=".5" stop-color="#050509"/><stop offset=".75" stop-color="#2b2d3d"/><stop offset="1" stop-color="#0d0d16"/></radialGradient>' +
      '<pattern id="rm-dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="2" fill="#b87fff" fill-opacity=".42"/></pattern>' +
      '<linearGradient id="rm-arc-grad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee" stop-opacity=".25"/><stop offset=".6" stop-color="#8b5cf6"/><stop offset="1" stop-color="#c4a1ff"/></linearGradient>' +
      '<linearGradient id="rm-pin-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4a1ff"/><stop offset=".5" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient>' +
      '</defs>';
    holder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg">' + defs + syms + "</svg>";
    doc.body.insertBefore(holder, doc.body.firstChild);
  })();

  /* ---------------------------------------------------------------------
     TOAST
  --------------------------------------------------------------------- */
  var toastWrap;
  NM.toast = function (msg, ms) {
    if (!toastWrap) {
      toastWrap = doc.createElement("div");
      toastWrap.className = "toast-wrap";
      toastWrap.setAttribute("role", "status");
      toastWrap.setAttribute("aria-live", "polite");
      doc.body.appendChild(toastWrap);
    }
    var t = doc.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    toastWrap.appendChild(t);
    setTimeout(function () {
      t.classList.add("is-leaving");
      setTimeout(function () { t.remove(); }, 400);
    }, ms || 2600);
  };

  function copyText(text) {
    function fallback() {
      var ta = doc.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      doc.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = doc.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
      return ok ? Promise.resolve() : Promise.reject();
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }
  NM.copy = copyText;

  /* ---------------------------------------------------------------------
     HEADER / NAV
  --------------------------------------------------------------------- */
  var header = $(".site-header");
  var navToggle = $(".nav-toggle");
  var navLinks = $(".nav-links");
  var mobileBar = $(".mobile-bar");

  // Drawer menu below NAV_BREAKPOINT (keep in sync with the 1100px rule in style.css §16).
  // Open: focus moves to the first link, the rest of the page is inert, Tab wraps inside the header,
  // Escape closes and returns focus to the toggle.
  var NAV_BREAKPOINT = 1100;
  var menuOpen = false;
  function setMenu(open, returnFocus) {
    if (!navToggle || !navLinks) return;
    var was = menuOpen;
    menuOpen = open;
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    navLinks.classList.toggle("is-open", open);
    doc.body.style.overflow = open ? "hidden" : "";
    $$("main, .site-footer, .mobile-bar").forEach(function (el) {
      if (open) el.setAttribute("inert", ""); else el.removeAttribute("inert");
    });
    if (open && !was) { var first = $("a", navLinks); if (first) setTimeout(function () { first.focus(); }, 60); }
    if (!open && was && returnFocus) navToggle.focus();
  }
  on(navToggle, "click", function () { setMenu(navToggle.getAttribute("aria-expanded") !== "true", true); });
  $$(".nav-links a").forEach(function (a) { on(a, "click", function () { setMenu(false); }); });
  on(doc, "keydown", function (e) {
    if (e.key === "Escape") { if (menuOpen) setMenu(false, true); NM.closeModal(); return; }
    if (e.key === "Tab" && menuOpen && header) {
      var f = $$("a[href], button:not([disabled])", header).filter(function (x) { return x.offsetParent !== null || x === navToggle; });
      if (!f.length) return;
      var i = f.indexOf(doc.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
    }
  });
  on(window, "resize", function () { if (window.innerWidth > NAV_BREAKPOINT) setMenu(false); });

  // Highlight current page (aria-current) — matches by file name.
  (function markCurrent() {
    var file = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (!/\.html?$/.test(file)) file = "index.html";
    var section = doc.body.getAttribute("data-section"); // e.g. parts-iphone.html → "parts.html"
    $$(".nav-links a").forEach(function (a) {
      var href = (a.getAttribute("href") || "").split("#")[0].toLowerCase();
      if (href === file || (section && href === section)) a.setAttribute("aria-current", "page");
    });
    // Header CTA + mobile bar: exact page only (e.g. booking.html).
    $$(".nav-cta a.btn, .mobile-bar a").forEach(function (a) {
      var href = (a.getAttribute("href") || "").split("#")[0].toLowerCase();
      if (href === file) a.setAttribute("aria-current", "page");
    });
  })();

  // Scroll-linked: header state, progress bar, mobile action bar.
  var progress = doc.createElement("div");
  progress.className = "scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  doc.body.appendChild(progress);
  var ticking = false;
  var scrollSubs = [];
  // NM.onScroll(fn): fn(scrollY, viewportHeight) runs once per animation frame while scrolling / resizing.
  NM.onScroll = function (fn) { scrollSubs.push(fn); fn(window.scrollY || window.pageYOffset, window.innerHeight); };
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (header) header.classList.toggle("is-scrolled", y > 24);
    if (mobileBar) mobileBar.classList.toggle("is-visible", y > 280);
    var max = doc.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0) + ")";
    for (var i = 0; i < scrollSubs.length; i++) scrollSubs[i](y, window.innerHeight);
    ticking = false;
  }
  function requestScroll() { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }
  on(window, "scroll", requestScroll, { passive: true });
  on(window, "resize", requestScroll);
  onScroll();

  /* ---------------------------------------------------------------------
     MOTION — reveal, split words, counters, tilt, magnetic, spotlight, glow
  --------------------------------------------------------------------- */
  // Split headings into animated words: <h1 data-split>
  $$("[data-split]").forEach(function (el) {
    var i = 0;
    function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = doc.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(doc.createTextNode(part)); return; }
            var w = doc.createElement("span");
            w.className = "w";
            var inner = doc.createElement("span");
            inner.textContent = part;
            inner.style.setProperty("--i", i++);
            w.appendChild(inner);
            frag.appendChild(w);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && child.tagName !== "BR") {
          walk(child);
        }
      });
    }
    walk(el);
    el.classList.add("split-words");
    if (!el.hasAttribute("data-reveal")) el.setAttribute("data-reveal-split", "");
  });

  // Auto stagger: children of [data-stagger] get increasing delays.
  $$("[data-stagger]").forEach(function (group) {
    var step = parseFloat(group.getAttribute("data-stagger")) || 0.08;
    Array.prototype.slice.call(group.children).forEach(function (child, idx) {
      if (!child.hasAttribute("data-reveal")) child.setAttribute("data-reveal", "");
      child.style.setProperty("--delay", (idx * step).toFixed(2) + "s");
    });
  });
  $$("[data-delay]").forEach(function (el) { el.style.setProperty("--delay", el.getAttribute("data-delay") + "s"); });

  function animateCount(el) {
    var target = parseFloat(el.getAttribute("data-count"));
    var decimals = (el.getAttribute("data-count").split(".")[1] || "").length;
    var suffix = el.getAttribute("data-suffix") || "";
    var prefix = el.getAttribute("data-prefix") || "";
    if (reduceMotion) { el.textContent = prefix + target.toFixed(decimals) + suffix; return; }
    var start = null, dur = 1800;
    function frame(ts) {
      if (!start) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - p, 4);
      el.textContent = prefix + (target * eased).toFixed(decimals) + suffix;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // Catalog grids: stagger cards per row (column index) instead of whole rows appearing at once.
  $$(".product-grid").forEach(function (grid) {
    if (grid.hasAttribute("data-stagger")) return;
    var cols = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(" ").length);
    $$(".product-card", grid).forEach(function (card, i) { card.style.setProperty("--delay", ((i % cols) * 0.07).toFixed(2) + "s"); });
  });

  // After the entrance finishes, .is-revealed hands transform/transition back to the component (hover lifts etc.).
  function markRevealed(el) {
    if (!el.hasAttribute("data-reveal")) return;
    var delay = parseFloat(getComputedStyle(el).transitionDelay) || 0;
    setTimeout(function () { el.classList.add("is-revealed"); }, 950 + delay * 1000);
  }
  var revealTargets = $$("[data-reveal], [data-reveal-split], [data-count]");
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        el.classList.add("is-visible");
        markRevealed(el);
        if (el.hasAttribute("data-count")) animateCount(el);
        io.unobserve(el);
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -6% 0px" });
    revealTargets.forEach(function (el) { io.observe(el); });
  } else {
    revealTargets.forEach(function (el) {
      el.classList.add("is-visible");
      if (el.hasAttribute("data-reveal")) el.classList.add("is-revealed");
      if (el.hasAttribute("data-count")) animateCount(el);
    });
  }

  if (finePointer && !reduceMotion) {
    // Catalog cards tilt too (with their hover lift kept): data-tilt="6" data-tilt-lift="6".
    $$(".product-card:not([data-tilt])").forEach(function (c) { c.setAttribute("data-tilt", "6"); c.setAttribute("data-tilt-lift", "6"); });
    // 3D tilt: <div data-tilt="10" [data-tilt-lift="px"]>
    $$("[data-tilt]").forEach(function (el) {
      var max = parseFloat(el.getAttribute("data-tilt")) || 8;
      var lift = parseFloat(el.getAttribute("data-tilt-lift")) || 0;
      var raf = 0;
      on(el, "pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(function () {
          el.style.transition = "transform .12s linear, border-color .3s, box-shadow .4s";
          el.style.transform = "perspective(900px) " + (lift ? "translateY(-" + lift + "px) " : "") + "rotateX(" + (-py * max).toFixed(2) + "deg) rotateY(" + (px * max).toFixed(2) + "deg) translateZ(0)";
        });
      });
      on(el, "pointerleave", function () {
        cancelAnimationFrame(raf);
        el.style.transition = "";
        el.style.transform = "";
      });
    });

    // Magnetic buttons: <a class="btn" data-magnetic>
    $$("[data-magnetic]").forEach(function (el) {
      on(el, "pointermove", function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty("--bx", ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + "px");
        el.style.setProperty("--by", ((e.clientY - r.top - r.height / 2) * 0.32).toFixed(1) + "px");
      });
      on(el, "pointerleave", function () { el.style.setProperty("--bx", "0px"); el.style.setProperty("--by", "0px"); });
    });

    // Card spotlight follows the pointer.
    on(doc, "pointermove", function (e) {
      var card = e.target.closest && e.target.closest(".card, .product-card");
      if (!card) return;
      var r = card.getBoundingClientRect();
      card.style.setProperty("--mx", (e.clientX - r.left) + "px");
      card.style.setProperty("--my", (e.clientY - r.top) + "px");
    }, { passive: true });

    // Soft cursor glow.
    var glow = doc.createElement("div");
    glow.className = "cursor-glow";
    glow.setAttribute("aria-hidden", "true");
    doc.body.appendChild(glow);
    var gx = window.innerWidth / 2, gy = window.innerHeight / 2, tx = gx, ty = gy, glowRunning = false;
    // Runs only while the glow is catching up with the pointer; sleeps when converged.
    function glowLoop() {
      gx += (tx - gx) * 0.12; gy += (ty - gy) * 0.12;
      glow.style.transform = "translate3d(" + gx.toFixed(1) + "px," + gy.toFixed(1) + "px,0)";
      if (Math.abs(tx - gx) + Math.abs(ty - gy) > 0.3) requestAnimationFrame(glowLoop); else glowRunning = false;
    }
    on(doc, "pointermove", function (e) {
      tx = e.clientX; ty = e.clientY;
      if (!glowRunning) { glowRunning = true; requestAnimationFrame(glowLoop); }
    }, { passive: true });
    glowLoop();
  }

  /* ---------------------------------------------------------------------
     PRODUCT ART — premium category illustrations used while product photos are missing.
       NM.art(key) → inline SVG string (class "pm-art"). Keys: phone, screen, protector, battery, port, camera,
       lens-guard, back-glass, cases, chargers, audio, power, accessories.
       Auto-applied to: .product-media with no loaded <img> (icon-only or broken photo), and
       <div class="art-tile" data-art="chargers"></div> anywhere. Key = data-art on the media/tile, else the card's
       data-cat; store "Screen Protectors" / "Camera Protectors" cards get protector / lens-guard art.
       Colours come from CSS (--tint per data-cat, --case per card) — see style.css §20.
  --------------------------------------------------------------------- */
  var PHONE_BODY = '<rect class="t-body" x="33" y="8" width="54" height="104" rx="12"/>';
  var PHONE_SCREEN = '<rect class="t-screen" x="37.5" y="13" width="45" height="94" rx="8.5"/><circle class="t-glow" cx="60" cy="50" r="20"/><rect class="t-dark" x="52" y="17" width="16" height="5" rx="2.5"/>';
  var GLARE = '<path class="t-glass" d="M38 23q0-10 9-10h16L38 68z" opacity=".55"/>';
  var ART = {
    phone: PHONE_BODY + PHONE_SCREEN + GLARE,
    screen: PHONE_BODY + PHONE_SCREEN +
      '<path class="crack" d="M71 28 58 47l6 8-14 19m8-27-14 5m20 3 12 14-4 15"/>' + GLARE,
    protector: PHONE_BODY + PHONE_SCREEN +
      '<g class="slide"><rect x="35.5" y="10.5" width="49" height="99" rx="10.5" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.6)" stroke-width="1.2"/><path d="M42 30 64 12M42 44 76 16" stroke="rgba(255,255,255,.35)" stroke-width="2" stroke-linecap="round"/></g>',
    battery: '<rect class="t-body" x="16" y="37" width="80" height="46" rx="10"/><rect class="t-metal" x="97" y="51" width="7" height="18" rx="2.5"/>' +
      '<rect class="t-fill cell-fill" x="22" y="43" width="68" height="34" rx="6"/><path class="t-white" d="m63 45-15 17h10l-3 13 15-18H60l3-12z" opacity=".92"/>' +
      '<path class="t-glass" d="M19 47q0-7 7-7h32L19 66z" opacity=".5"/>',
    port: '<circle class="t-soft spark" cx="60" cy="60" r="34"/><rect class="t-body" x="18" y="36" width="84" height="48" rx="15"/>' +
      '<rect class="t-metal" x="33" y="48" width="54" height="24" rx="12"/><rect class="t-dark" x="37" y="52" width="46" height="16" rx="8"/>' +
      '<rect class="t-fill" x="46" y="58" width="28" height="4" rx="2"/><path class="t-line spark" d="m64 14-8 11h9l-6 10" stroke-width="3"/>' +
      '<path class="t-glass" d="M21 46q0-7 8-7h30L21 64z" opacity=".45"/>',
    camera: '<rect class="t-body" x="20" y="20" width="80" height="80" rx="24"/><circle class="t-metal" cx="60" cy="60" r="29"/>' +
      '<circle class="t-lens" cx="60" cy="60" r="24"/><polygon class="blades t-line" points="60,49 69.5,54.5 69.5,65.5 60,71 50.5,65.5 50.5,54.5" stroke-width="1.6" opacity=".7"/>' +
      '<circle class="t-white" cx="51" cy="51" r="4" opacity=".85"/><circle cx="86" cy="33" r="4.5" fill="#fff4cc"/>' +
      '<path class="t-glass" d="M23 36q0-13 13-13h26L23 70z" opacity=".45"/>',
    "lens-guard": '<rect class="t-body" x="20" y="20" width="80" height="80" rx="24"/><circle class="t-lens" cx="60" cy="60" r="22"/>' +
      '<circle class="t-white" cx="52" cy="52" r="3.5" opacity=".8"/><g class="slide"><circle cx="60" cy="60" r="28" fill="rgba(255,255,255,.08)" stroke="currentColor" stroke-width="4"/>' +
      '<path d="M44 48a20 20 0 0 1 14-10" stroke="rgba(255,255,255,.7)" stroke-width="2.5" fill="none" stroke-linecap="round"/></g>',
    "back-glass": PHONE_BODY + '<rect x="38" y="13" width="25" height="25" rx="7.5" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.3)" stroke-width="1.2"/>' +
      '<circle class="t-lens" cx="45" cy="20.5" r="4.6"/><circle class="t-lens" cx="56" cy="31" r="4.6"/><circle cx="57" cy="19" r="2" fill="#fff4cc"/>' +
      '<circle class="t-soft" cx="60" cy="66" r="9"/><path class="sheen" d="M46 9h11L41 111H30z" fill="rgba(255,255,255,.2)"/>' +
      '<path class="t-glass" d="M36 24q0-13 13-13h10L36 64z" opacity=".5"/>',
    cases: '<rect class="case" x="29" y="5" width="62" height="110" rx="16"/><rect class="case-hi" x="32.5" y="10" width="7" height="72" rx="3.5"/>' +
      '<rect x="91" y="30" width="3" height="16" rx="1.5" class="case"/><rect x="26" y="36" width="3" height="22" rx="1.5" class="case"/>' +
      '<rect class="t-dark" x="36" y="12" width="27" height="27" rx="8"/><circle class="t-lens" cx="44" cy="20" r="4.6"/><circle class="t-lens" cx="55" cy="31" r="4.6"/>' +
      '<circle cx="66" cy="64" r="10" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"/><path class="t-glass" d="M33 26q0-16 16-16h12L33 70z" opacity=".35"/>',
    chargers: '<rect class="t-white" x="18" y="28" width="46" height="54" rx="10"/><rect x="18" y="70" width="46" height="12" rx="6" fill="#cfcde0"/>' +
      '<rect class="t-dark" x="35" y="44" width="12" height="5" rx="2.5"/><path class="t-line" d="M41 82c0 26 52 26 52-4V50" stroke-width="5"/>' +
      '<rect class="t-metal" x="87" y="36" width="12" height="16" rx="3.5"/><path class="t-fill bob" d="m86 10-9 12h7l-4 10 11-13h-7l4-9z"/>' +
      '<path d="M22 38q0-7 7-7h18L22 58z" fill="#fff" opacity=".6"/>',
    audio: '<path class="t-line spark" d="M88 30a22 22 0 0 1 0 30M96 22a34 34 0 0 1 0 46" stroke-width="3"/>' +
      '<g class="bob"><circle class="t-white" cx="40" cy="44" r="15"/><rect class="t-white" x="34" y="50" width="11" height="44" rx="5.5"/><circle class="t-dark" cx="37" cy="40" r="5.5"/><circle class="t-fill" cx="39.5" cy="90" r="2.5"/></g>' +
      '<g><circle class="t-white" cx="70" cy="54" r="15"/><rect class="t-white" x="65" y="60" width="11" height="44" rx="5.5"/><circle class="t-dark" cx="73" cy="50" r="5.5"/><circle class="t-fill" cx="70.5" cy="100" r="2.5"/></g>',
    power: '<rect class="t-metal" x="47" y="14" width="22" height="8" rx="3"/><rect class="t-body" x="28" y="20" width="60" height="88" rx="13"/>' +
      '<path class="t-white" d="m63 40-14 18h9l-3 14 14-19h-9l3-13z" opacity=".9"/>' +
      '<g><circle class="led t-fill" cx="44" cy="92" r="3"/><circle class="led t-fill" cx="53" cy="92" r="3"/><circle class="led t-fill" cx="62" cy="92" r="3"/><circle class="led t-fill" cx="71" cy="92" r="3"/></g>' +
      '<path class="t-glass" d="M31 33q0-11 11-11h18L31 70z" opacity=".45"/>',
    accessories: '<circle class="t-soft" cx="60" cy="54" r="38"/><circle class="t-line" cx="60" cy="54" r="27" stroke-width="7"/><circle cx="60" cy="54" r="27" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>' +
      '<rect class="t-metal" x="55" y="21" width="10" height="9" rx="2.5"/><g class="bob"><path class="t-line" d="M38 104h44" stroke-width="5"/><path class="t-line" d="M60 81v23" stroke-width="5"/></g>'
  };
  NM.art = function (key) {
    return '<svg class="pm-art" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' + (ART[key] || ART.phone) + "</svg>";
  };
  NM.artKeys = Object.keys(ART);
  var CAT_ART = { screen: "screen", battery: "battery", port: "port", camera: "camera", "back-glass": "back-glass", cases: "cases", chargers: "chargers", audio: "audio", power: "power", accessories: "accessories" };
  function artKeyFor(media, fallbackIcon) {
    if (!media || !media.closest) return "";
    var explicit = media.getAttribute && media.getAttribute("data-art");
    if (explicit) return explicit;
    var card = media.closest(".product-card");
    var cat = card ? card.getAttribute("data-cat") : "";
    var label = card && card.querySelector(".product-cat") ? card.querySelector(".product-cat").textContent : "";
    if (cat === "screen" && /protect/i.test(label)) return "protector";
    if (cat === "camera" && /protect/i.test(label)) return "lens-guard";
    if (CAT_ART[cat]) return CAT_ART[cat];
    return { battery: "battery", camera: "camera", plug: "port", layers: "back-glass", headphones: "audio", zap: "chargers" }[fallbackIcon] || "phone";
  }
  // Icon-only media (no photo at all) and art tiles.
  $$(".product-media").forEach(function (m) {
    if (m.querySelector("img")) return;
    var icon = m.querySelector("svg.i");
    if (!icon) return;
    var use = icon.querySelector("use");
    var name = use ? (use.getAttribute("href") || "").replace("#i-", "") : "";
    // decorative (the card's own text names the product), like the icon it replaces
    icon.insertAdjacentHTML("afterend", NM.art(artKeyFor(m, name)));
    icon.parentNode.removeChild(icon);
  });
  $$(".art-tile[data-art]").forEach(function (t) {
    if (!t.querySelector(".pm-art")) t.insertAdjacentHTML("afterbegin", NM.art(t.getAttribute("data-art")));
  });

  /* ---------------------------------------------------------------------
     SMALL UTILITIES
  --------------------------------------------------------------------- */
  $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });

  // Copy buttons: <button data-copy="text to copy"> or data-copy="address"
  $$("[data-copy]").forEach(function (btn) {
    on(btn, "click", function () {
      var val = btn.getAttribute("data-copy");
      if (val === "address") val = fullAddress("\n");
      copyText(val).then(function () { NM.toast("Copied to clipboard"); }, function () { NM.toast("Couldn't copy — please select and copy manually"); });
    });
  });

  // Fill business address anywhere: <span data-address="inline|block">
  $$("[data-address]").forEach(function (el) {
    var mode = el.getAttribute("data-address");
    if (mode === "block") el.innerHTML = escapeHTML(fullAddress("\n")).replace(/\n/g, "<br>");
    else el.textContent = fullAddress(", ");
  });

  // Broken product photos → premium category art (NM.art, see PRODUCT ART below): <img data-fallback="smartphone">
  function swapImg(img) {
    if (img.getAttribute("data-swapped")) return;
    img.setAttribute("data-swapped", "1");
    var media = img.parentNode;
    var span = doc.createElement("span");
    span.setAttribute("role", "img");
    span.setAttribute("aria-label", img.getAttribute("alt") || "Product");
    var key = artKeyFor(media, img.getAttribute("data-fallback"));
    span.innerHTML = key ? NM.art(key) : NM.icon(img.getAttribute("data-fallback") || "smartphone");
    img.replaceWith(span);
  }
  $$("img[data-fallback]").forEach(function (img) {
    if (img.complete && img.naturalWidth === 0) swapImg(img);
    else on(img, "error", function () { swapImg(img); });
  });

  // Open / closed status (shop time zone): <span class="open-status" data-open-status>
  function shopNow() {
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: CONFIG.timezone, weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
      var map = {};
      parts.forEach(function (p) { map[p.type] = p.value; });
      var day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(map.weekday);
      var hour = parseInt(map.hour, 10) % 24 + parseInt(map.minute, 10) / 60;
      return { day: day, hour: hour };
    } catch (e) {
      var d = new Date();
      return { day: d.getDay(), hour: d.getHours() + d.getMinutes() / 60 };
    }
  }
  function fmtHour(h) {
    var suffix = h >= 12 ? "PM" : "AM";
    var hr = h % 12 || 12;
    return hr + suffix;
  }
  (function openStatus() {
    var now = shopNow();
    $$("[data-open-status]").forEach(function (el) {
      var today = CONFIG.hours[now.day];
      var open = today && now.hour >= today[0] && now.hour < today[1];
      el.classList.add(open ? "is-open" : "is-closed");
      root.classList.add(open ? "is-shop-open" : "is-shop-closed");
      if (open) {
        el.textContent = "Open now · until " + fmtHour(today[1]);
      } else {
        // find next opening
        for (var i = 0; i < 8; i++) {
          var d = (now.day + i) % 7, h = CONFIG.hours[d];
          if (!h) continue;
          if (i === 0 && now.hour >= h[0]) continue;
          var label = i === 0 ? "today" : i === 1 ? "tomorrow" : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d];
          el.textContent = "Closed · opens " + label + " at " + fmtHour(h[0]);
          break;
        }
      }
    });
    // Highlight today in hours lists: <li data-days="1-5">
    $$("[data-days]").forEach(function (li) {
      var spec = li.getAttribute("data-days").split("-").map(Number);
      var a = spec[0], b = spec.length > 1 ? spec[1] : spec[0];
      if (now.day >= a && now.day <= b) li.classList.add("is-today");
    });
  })();

  // Date inputs: earliest selectable = today (shop time). <input type="date" data-min-today>
  (function minDates() {
    var d = new Date();
    var iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    $$("input[type=date][data-min-today]").forEach(function (inp) { inp.min = iso; });
  })();

  // Time windows vs opening hours. In the same form as a date input[data-min-today], radios named time_window
  // (optional data-from / data-to in 24h; defaults: morning 9-12, afternoon 12-16, evening 16-19) are disabled when
  // the chosen day's hours don't overlap them, their <small> shows the real window for that day, and a
  // [data-day-hours] element (created after the chips if missing) shows e.g. "Saturday · open 9AM–3PM".
  (function timeWindows() {
    var DEF = { morning: [9, 12], afternoon: [12, 16], evening: [16, 18] };
    var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    $$("input[type=date][data-min-today]").forEach(function (dateInp) {
      var form = dateInp.form || dateInp.closest("form");
      var radios = form ? $$('input[type=radio][name="time_window"]', form) : [];
      if (!radios.length) return;
      var field = radios[0].closest(".chips-field, .field");
      var out = field && $("[data-day-hours]", field);
      if (field && !out) {
        out = doc.createElement("span");
        out.className = "hint day-hours";
        out.setAttribute("data-day-hours", "");
        out.setAttribute("aria-live", "polite");
        var chips = radios[0].closest(".chips");
        if (chips) chips.insertAdjacentElement("afterend", out); else field.appendChild(out);
      }
      radios.forEach(function (r) {
        var sm = r.closest(".chip") && r.closest(".chip").querySelector("small");
        if (sm) sm.setAttribute("data-orig", sm.textContent);
      });
      function sync() {
        var v = dateInp.value, hrs = null, day = -1;
        if (v) { var p = v.split("-"); day = new Date(+p[0], +p[1] - 1, +p[2]).getDay(); hrs = CONFIG.hours[day]; }
        radios.forEach(function (r) {
          var w = [parseFloat(r.getAttribute("data-from")), parseFloat(r.getAttribute("data-to"))];
          if (isNaN(w[0])) w = DEF[r.value] || [0, 24];
          var ok = day < 0 || (!!hrs && w[0] < hrs[1] && w[1] > hrs[0]);
          var chip = r.closest(".chip");
          r.disabled = !ok;
          if (chip) chip.classList.toggle("is-unavailable", !ok);
          if (!ok && r.checked) r.checked = false;
          var sm = chip && chip.querySelector("small");
          if (sm) sm.textContent = day >= 0 ? (ok ? fmtHour(Math.max(w[0], hrs[0])) + " – " + fmtHour(Math.min(w[1], hrs[1])) : "Closed") : sm.getAttribute("data-orig");
        });
        if (out) out.textContent = day < 0 ? "" : hrs ? DAYS[day] + " · open " + fmtHour(hrs[0]) + "–" + fmtHour(hrs[1]) : DAYS[day] + " · closed — please pick another day";
      }
      on(dateInp, "change", sync);
      on(dateInp, "input", sync);
      sync();
    });
  })();

  /* ---------------------------------------------------------------------
     MODAL — <div class="modal" id="request-modal">…<button data-modal-close>
             open with <button data-modal-open="request-modal"> or NM.openModal(id, values)
  --------------------------------------------------------------------- */
  var lastFocus = null;
  NM.openModal = function (id, values) {
    var modal = doc.getElementById(id);
    if (!modal) return;
    lastFocus = doc.activeElement;
    // Reset first, then prefill — form.reset() would otherwise wipe the prefilled values.
    var form = modal.querySelector("form[data-form]");
    if (form) resetForm(form);
    if (values) {
      Object.keys(values).forEach(function (k) {
        var field = modal.querySelector('[name="' + k + '"]');
        if (field) field.value = values[k];
        var text = modal.querySelector('[data-modal-text="' + k + '"]');
        if (text) text.textContent = values[k];
      });
    }
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    doc.body.classList.add("modal-open");
    var focusable = modal.querySelector('input:not([type=hidden]):not([readonly]):not([tabindex="-1"]):not([name="_gotcha"]), select, textarea, button:not([data-modal-close])');
    setTimeout(function () { if (focusable) focusable.focus(); }, 60);
  };
  NM.closeModal = function () {
    var open = $(".modal.is-open");
    if (!open) return;
    open.classList.remove("is-open");
    open.setAttribute("aria-hidden", "true");
    doc.body.classList.remove("modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  $$("[data-modal-open]").forEach(function (btn) {
    on(btn, "click", function (e) { e.preventDefault(); NM.openModal(btn.getAttribute("data-modal-open")); });
  });
  $$(".modal").forEach(function (m) {
    m.setAttribute("aria-hidden", "true");
    on(m, "click", function (e) {
      if (e.target.closest("[data-modal-close]") || e.target.classList.contains("modal-backdrop")) NM.closeModal();
    });
    // simple focus trap
    on(m, "keydown", function (e) {
      if (e.key !== "Tab") return;
      var f = $$('a[href], button:not([disabled]), input:not([type=hidden]):not([name="_gotcha"]):not([tabindex="-1"]), select, textarea', m).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && doc.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && doc.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
  });

  /* ---------------------------------------------------------------------
     CATALOG — filters, search, tiers, request buttons
     <section data-catalog>
       <button class="filter-btn" data-filter="model" data-value="all">
       <input data-catalog-search>
       <article class="product-card" data-model="iphone-13" data-cat="battery" data-name="…">
         <div class="tier-group"><button class="tier-btn is-active">Original</button>…</div>
         <button data-request="iPhone 13 Battery" data-category="Battery">Request</button>
  --------------------------------------------------------------------- */
  /*  Extras (all automatic, no markup needed):
       · model group headers (.catalog-group) inserted before each run of cards with the same data-model while the
         model filter is "All"; label = that model's filter button (aria-label or text); hidden when empty
       · .filter-row gets .has-overflow/.at-start/.at-end (edge fade) and the active chip scrolls into view
       · .catalog-toolbar gets .is-stuck while pinned; ≤640px a floating "Filters · N items" pill (.catalog-fab)
         appears while the toolbar is off-screen and scrolls back to it
       · [data-no-results] gets an illustration, "Reset filters" and Call / Text actions
  */
  function cssEsc(v) { return window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\\]]/g, "\\$&"); }
  $$("[data-catalog]").forEach(function (cat) {
    var state = {};
    var cards = $$(".product-card", cat);
    var countEl = $("[data-catalog-count]", cat);
    var emptyEl = $("[data-no-results]", cat);
    var search = $("[data-catalog-search]", cat);
    var toolbar = $(".catalog-toolbar", cat);
    var query = "";
    var fabCount = null;

    // Search only the product's own text (not button/tier labels). Cached once.
    cards.forEach(function (card) {
      card._hay = (card.getAttribute("data-name") || $$(".product-cat, .product-model, .product-name, .product-desc", card).map(function (n) { return n.textContent; }).join(" ")).toLowerCase().replace(/\s+/g, " ");
    });

    // Group headers by model.
    var groups = [];
    (function buildGroups() {
      var grid = $(".product-grid", cat);
      if (!grid || !$('[data-filter="model"]', cat)) return;
      var prev = null, g = null;
      cards.forEach(function (card) {
        var m = card.getAttribute("data-model") || "";
        if (!m || m === prev) { if (g) g.cards.push(card); return; }
        prev = m;
        var btn = $('[data-filter="model"][data-value="' + cssEsc(m) + '"]', cat);
        var label = btn ? (btn.getAttribute("aria-label") || btn.textContent).trim() : m;
        var short = btn ? btn.textContent.trim() : m;
        var num = short.length <= 4 ? short : (short.match(/\d+/) || [short.charAt(0)])[0];
        var head = doc.createElement("div");
        head.className = "catalog-group";
        head.setAttribute("aria-hidden", "true");
        head.innerHTML = '<span class="catalog-group__num">' + escapeHTML(num) + '</span><span class="catalog-group__text"><span class="catalog-group__name">' + escapeHTML(label) + '</span><span class="catalog-group__count"></span></span>';
        card.parentNode.insertBefore(head, card);
        g = { el: head, cards: [card], countEl: head.querySelector(".catalog-group__count") };
        groups.push(g);
      });
      if (groups.length < 2) { groups.forEach(function (x) { x.el.remove(); }); groups = []; }
    })();

    function apply() {
      var shown = 0;
      cards.forEach(function (card) {
        var ok = Object.keys(state).every(function (key) {
          var v = state[key];
          if (!v || v === "all") return true;
          var cv = (card.getAttribute("data-" + key) || "").split(/\s+/);
          return cv.indexOf(v) !== -1 || cv.indexOf("all") !== -1;
        });
        if (ok && query) ok = query.split(" ").every(function (q) { return card._hay.indexOf(q) !== -1; });
        card.classList.toggle("is-hidden", !ok);
        if (ok) shown++;
      });
      var showGroups = !state.model || state.model === "all";
      groups.forEach(function (g) {
        var n = g.cards.filter(function (c) { return !c.classList.contains("is-hidden"); }).length;
        g.el.classList.toggle("is-hidden", !showGroups || n === 0);
        g.countEl.textContent = n + (n === 1 ? " item" : " items");
      });
      var label = shown + (shown === 1 ? " item" : " items");
      if (countEl) countEl.textContent = label;
      if (fabCount) fabCount.textContent = label;
      if (emptyEl) emptyEl.hidden = shown !== 0;
    }

    function centerChip(btn) {
      var row = btn.closest(".filter-row");
      if (!row || row.scrollWidth <= row.clientWidth) return;
      var left = btn.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2;
      row.scrollTo({ left: Math.max(0, left), behavior: reduceMotion ? "auto" : "smooth" });
    }

    $$("[data-filter]", cat).forEach(function (btn) {
      var key = btn.getAttribute("data-filter");
      if (btn.classList.contains("is-active")) state[key] = btn.getAttribute("data-value");
      btn.setAttribute("aria-pressed", btn.classList.contains("is-active") ? "true" : "false");
      on(btn, "click", function () {
        $$('[data-filter="' + cssEsc(key) + '"]', cat).forEach(function (b) { b.classList.remove("is-active"); b.setAttribute("aria-pressed", "false"); });
        btn.classList.add("is-active");
        btn.setAttribute("aria-pressed", "true");
        state[key] = btn.getAttribute("data-value");
        centerChip(btn);
        apply();
        cat.dispatchEvent(new CustomEvent("nm:filter", { bubbles: true, detail: { key: key, value: state[key] } }));
      });
    });
    on(search, "input", function () { query = search.value.trim().toLowerCase().replace(/\s+/g, " "); apply(); });

    // Deep link: ?model=iphone-13&cat=battery — each param on its own, so one bad value can't drop the rest.
    try {
      new URLSearchParams(location.search).forEach(function (val, key) {
        try {
          var b = $('[data-filter="' + cssEsc(key) + '"][data-value="' + cssEsc(val) + '"]', cat);
          if (b) b.click();
        } catch (e) { /* ignore this param */ }
      });
    } catch (e) { /* no URLSearchParams */ }

    // Edge fades on scrollable chip rows.
    $$(".filter-row", cat).forEach(function (row) {
      function edges() {
        var over = row.scrollWidth > row.clientWidth + 2;
        row.classList.toggle("has-overflow", over);
        row.classList.toggle("at-start", row.scrollLeft < 4);
        row.classList.toggle("at-end", row.scrollLeft + row.clientWidth >= row.scrollWidth - 4);
      }
      on(row, "scroll", edges, { passive: true });
      on(window, "resize", edges);
      edges();
      var act = $(".filter-btn.is-active", row);
      if (act) centerChip(act);
    });

    // Stuck state + floating Filters pill.
    if (toolbar && "IntersectionObserver" in window) {
      var sentinel = doc.createElement("div");
      sentinel.setAttribute("aria-hidden", "true");
      sentinel.style.cssText = "height:1px;margin-bottom:-1px";
      toolbar.parentNode.insertBefore(sentinel, toolbar);
      new IntersectionObserver(function (en) {
        var e = en[0];
        var stuck = !e.isIntersecting && e.boundingClientRect.top < 0 && getComputedStyle(toolbar).position === "sticky";
        toolbar.classList.toggle("is-stuck", stuck);
      }, { rootMargin: "-" + (parseInt(getComputedStyle(root).getPropertyValue("--header-h"), 10) + 9 || 81) + "px 0px 0px 0px" }).observe(sentinel);

      var fab = doc.createElement("button");
      fab.type = "button";
      fab.className = "catalog-fab";
      fab.innerHTML = NM.icon("search") + "<span>Filters · <span></span></span>";
      fabCount = fab.querySelector("span span");
      doc.body.appendChild(fab);
      on(fab, "click", function () {
        var top = toolbar.getBoundingClientRect().top + window.scrollY - 90;
        window.scrollTo({ top: top, behavior: reduceMotion ? "auto" : "smooth" });
        var first = $(".filter-btn.is-active", toolbar) || $(".filter-btn", toolbar);
        if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, reduceMotion ? 0 : 500);
      });
      NM.onScroll(function (y, vh) {
        var tb = toolbar.getBoundingClientRect(), cr = cat.getBoundingClientRect();
        fab.classList.toggle("is-visible", tb.bottom < 0 && cr.bottom > vh * 0.6);
      });
    }

    // Empty state upgrade.
    if (emptyEl && !emptyEl.hasAttribute("data-upgraded")) {
      emptyEl.setAttribute("data-upgraded", "");
      emptyEl.setAttribute("role", "status");
      emptyEl.insertAdjacentHTML("afterbegin", '<svg class="nr-art" viewBox="0 0 120 96" fill="none" aria-hidden="true"><rect x="38" y="8" width="44" height="80" rx="9" stroke="currentColor" stroke-opacity=".5" stroke-width="2.5"/><path d="M52 16h16" stroke="currentColor" stroke-opacity=".5" stroke-width="2.5" stroke-linecap="round"/><g class="nr-lens"><circle cx="60" cy="46" r="17" fill="rgba(139,92,246,.12)" stroke="#22d3ee" stroke-width="3"/><path d="m72 58 12 12" stroke="#22d3ee" stroke-width="5" stroke-linecap="round"/></g></svg>');
      var actions = doc.createElement("div");
      actions.className = "row";
      actions.innerHTML = '<button type="button" class="btn btn--primary btn--sm" data-catalog-reset>' + NM.icon("refresh") + 'Reset filters</button>' +
        '<a class="btn btn--ghost btn--sm" href="tel:' + CONFIG.phone + '">' + NM.icon("phone") + 'Call us</a>' +
        '<a class="btn btn--ghost btn--sm" href="sms:' + CONFIG.phone + '">' + NM.icon("message") + 'Text us</a>';
      emptyEl.appendChild(actions);
    }
    on(cat, "click", function (e) {
      if (!e.target.closest("[data-catalog-reset]")) return;
      $$('[data-filter][data-value="all"]', cat).forEach(function (b) { if (!b.classList.contains("is-active")) b.click(); });
      if (search) { search.value = ""; query = ""; }
      apply();
      if (search) search.focus();
    });

    apply();
  });

  on(doc, "click", function (e) {
    var tier = e.target.closest(".tier-btn");
    if (tier) {
      var group = tier.closest(".tier-group");
      $$(".tier-btn", group).forEach(function (b) { b.classList.remove("is-active"); b.setAttribute("aria-pressed", "false"); });
      tier.classList.add("is-active");
      tier.setAttribute("aria-pressed", "true");
      return;
    }
    var req = e.target.closest("[data-request]");
    if (req) {
      e.preventDefault();
      var card = req.closest(".product-card");
      var active = card ? $$(".tier-btn.is-active", card).map(function (b) { return b.textContent.trim(); }).join(" · ") : "";
      var modalId = req.getAttribute("data-modal") || "request-modal";
      NM.openModal(modalId, {
        product: req.getAttribute("data-request"),
        category: req.getAttribute("data-category") || "",
        option: active
      });
      // The read-only Part/Option fields are visually hidden; show the chosen option as a chip in the subtitle.
      var sub = $("#" + modalId + ' [data-modal-text="product"]');
      if (sub && active) {
        var chip = doc.createElement("span");
        chip.className = "modal-chip";
        chip.textContent = active;
        sub.appendChild(chip);
      }
    }
  });

  /* ---------------------------------------------------------------------
     FORMS
     <form data-form="contact|booking|mailin|request" data-subject="…" novalidate>
       .field > label + input/select/textarea   (label text is used in the email)
       data-label="…" on an input overrides its label
     Success panel: an element with [data-form-success] that is a sibling of
     the form (inside the same parent). It is shown after submit.
  --------------------------------------------------------------------- */
  function fieldLabel(el) {
    if (el.getAttribute("data-label")) return el.getAttribute("data-label");
    var field = el.closest(".field, .chips-field");
    var lab = field && field.querySelector("label, .field-label");
    if (el.type === "checkbox" && el.closest(".check")) return (el.closest(".check").textContent || el.name).trim().replace(/\s+/g, " ");
    var text = lab ? lab.textContent : el.name;
    return text.replace(/\*/g, "").replace(/\s+/g, " ").trim();
  }

  // Visible label of a chip radio: "Laptop (MacBook, Windows)" — main text, then the <small> sub-label in brackets.
  function chipLabel(input) {
    var chip = input.closest(".chip");
    var span = chip && chip.querySelector("span");
    if (!span) return "";
    var c = span.cloneNode(true);
    var sm = c.querySelector("small");
    var sub = sm ? sm.textContent.replace(/\s+/g, " ").trim() : "";
    $$("small, svg", c).forEach(function (n) { n.parentNode.removeChild(n); });
    var main = c.textContent.replace(/\s+/g, " ").trim();
    return main + (sub ? " (" + sub + ")" : "");
  }

  function collect(form, scope) {
    var out = [];
    var seen = {};
    $$("input, select, textarea", scope || form).forEach(function (el) {
      if (!el.name || el.disabled || el.type === "submit" || el.type === "button" || el.name.charAt(0) === "_") return;
      if (el.type === "radio") {
        if (seen[el.name]) return;
        seen[el.name] = true;
        var checked = form.querySelector('input[name="' + el.name + '"]:checked');
        // Display value: data-text on the radio, else the chip's visible text, else value.
        var shown = "";
        if (checked) shown = checked.getAttribute("data-text") || chipLabel(checked) || checked.value;
        out.push({ name: el.name, label: fieldLabel(el), value: shown });
        return;
      }
      if (el.type === "checkbox") {
        var group = form.querySelectorAll('input[type=checkbox][name="' + el.name + '"]');
        if (group.length > 1) {
          if (seen[el.name]) return;
          seen[el.name] = true;
          var vals = Array.prototype.slice.call(group).filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
          var gl = el.getAttribute("data-group-label") || (el.closest(".field") && el.closest(".field").querySelector(".field-label") ? el.closest(".field").querySelector(".field-label").textContent.trim() : el.name);
          out.push({ name: el.name, label: gl, value: vals.join(", ") });
          return;
        }
        out.push({ name: el.name, label: fieldLabel(el), value: el.checked ? "Yes" : "No" });
        return;
      }
      var value = el.value.trim();
      if (el.name === "postal" && value) value = value.toUpperCase().replace(/^([A-Z]\d[A-Z])\s*(\d[A-Z]\d)$/, "$1 $2");
      if (el.tagName === "SELECT" && el.selectedIndex >= 0 && el.value) value = el.options[el.selectedIndex].text.trim();
      if (el.type === "date" && value) {
        var p = value.split("-");
        var dt = new Date(+p[0], +p[1] - 1, +p[2]);
        value = dt.toLocaleDateString("en-CA", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
      }
      out.push({ name: el.name, label: fieldLabel(el), value: value });
    });
    return out;
  }

  function defaultError(el) {
    if (el.type === "radio") {
      var first = el.form && el.form.querySelector('input[name="' + el.name + '"][data-error]');
      return first ? first.getAttribute("data-error") : "Please choose one of the options above.";
    }
    if (el.type === "checkbox") return "Please tick this box to continue.";
    return el.validationMessage;
  }

  function validate(scope) {
    var firstBad = null;
    $$("input, select, textarea", scope).forEach(function (el) {
      if (el.disabled || el.type === "hidden" || !el.willValidate) return;
      var field = el.closest(".check, .chips-field, .field");
      var ok = el.checkValidity();
      if (field) {
        field.classList.toggle("is-invalid", !ok);
        var isCheck = field.classList.contains("check");
        // consent checkboxes: message right after the label; others: at the end of the field
        var msg = isCheck ? (field.nextElementSibling && field.nextElementSibling.classList.contains("check-error") ? field.nextElementSibling : null) : field.querySelector(":scope > .error-msg");
        if (!ok && !msg) {
          msg = doc.createElement("span");
          msg.className = isCheck ? "error-msg check-error" : "error-msg";
          msg.setAttribute("role", "alert");
          if (isCheck) field.insertAdjacentElement("afterend", msg); else field.appendChild(msg);
        }
        if (msg) msg.textContent = ok ? "" : (el.getAttribute("data-error") || defaultError(el));
      }
      el.setAttribute("aria-invalid", ok ? "false" : "true");
      if (!ok && !firstBad) firstBad = el;
    });
    if (firstBad) {
      firstBad.focus({ preventScroll: true });
      var rect = firstBad.getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + rect.top - 140, behavior: reduceMotion ? "auto" : "smooth" });
      return false;
    }
    return true;
  }
  // Clear error state as the user fixes things.
  on(doc, "input", function (e) {
    var f = e.target.closest && e.target.closest(".is-invalid");
    if (f && e.target.checkValidity && e.target.checkValidity()) { f.classList.remove("is-invalid"); e.target.setAttribute("aria-invalid", "false"); }
  });
  on(doc, "change", function (e) {
    var f = e.target.closest && e.target.closest(".is-invalid");
    if (f && e.target.checkValidity && e.target.checkValidity()) { f.classList.remove("is-invalid"); e.target.setAttribute("aria-invalid", "false"); }
  });

  function makeRef(prefix) {
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var s = "";
    var rnd = window.crypto && window.crypto.getRandomValues ? window.crypto.getRandomValues(new Uint32Array(6)) : null;
    for (var i = 0; i < 6; i++) s += chars[(rnd ? rnd[i] : Math.floor(Math.random() * 4294967295)) % chars.length];
    return prefix + "-" + s;
  }

  var REF_PREFIX = { mailin: "MI", booking: "AP", contact: "MSG", request: "RQ" };

  function buildBody(form, rows, ref) {
    var title = form.getAttribute("data-subject") || "Website request";
    var lines = [title.toUpperCase(), "Reference: " + ref, ""];
    rows.forEach(function (r) {
      if (!r.value) return;
      lines.push(r.label + ": " + r.value);
    });
    lines.push("", "— Sent from the NM Wireless website");
    return lines.join("\n");
  }

  function clearErrors(scope) {
    if (scope.classList) scope.classList.remove("is-invalid");
    $$(".is-invalid", scope).forEach(function (f) { f.classList.remove("is-invalid"); });
    $$('[aria-invalid="true"]', scope).forEach(function (i) { i.setAttribute("aria-invalid", "false"); });
    $$(".error-msg", scope).forEach(function (m) { m.textContent = ""; });
  }

  function resetForm(form) {
    var parent = form.parentElement;
    var success = parent && parent.querySelector("[data-form-success]");
    form.hidden = false;
    if (success) success.hidden = true;
    form.reset();
    clearErrors(form);
    if (form.hasAttribute("data-stepper")) goToStep(form, 0);
    if ($("[data-show-when]", form)) syncConditionals(form);
  }
  NM.resetForm = resetForm;

  function showSuccess(form, ref, body, rows, viaMail) {
    var parent = form.parentElement;
    var success = parent && parent.querySelector("[data-form-success]");
    if (!success) { NM.toast("Thanks! Your request is ready to send."); return; }
    $$("[data-ref]", success).forEach(function (el) {
      el.textContent = ref;
      var b = doc.createElement("button");
      b.type = "button";
      b.className = "ref-copy";
      b.setAttribute("aria-label", "Copy reference number " + ref);
      b.innerHTML = NM.icon("copy");
      b.onclick = function () { copyText(ref).then(function () { NM.toast("Reference " + ref + " copied"); }, function () { NM.toast("Couldn't copy — please write it down"); }); };
      el.appendChild(b);
    });
    $$("[data-success-parcel]", success).forEach(function (el) { buildSealingParcel(el, ref); success.classList.add("has-parcel"); });
    $$("[data-success-mode]", success).forEach(function (el) {
      el.hidden = el.getAttribute("data-success-mode") !== (viaMail ? "mail" : "sent");
    });
    $$("[data-copy-details]", success).forEach(function (btn) {
      btn.onclick = function () {
        copyText(body).then(function () { NM.toast("Details copied — paste them into an email to " + CONFIG.email); }, function () { NM.toast("Couldn't copy automatically"); });
      };
    });
    $$("[data-resend]", success).forEach(function (btn) {
      btn.onclick = function () { openMail(form.getAttribute("data-subject") + " · " + ref, body); };
    });
    $$("[data-print-slip]", success).forEach(function (btn) {
      btn.onclick = function () { printSlip(ref, rows); };
    });
    $$("[data-form-reset]", success).forEach(function (btn) {
      btn.onclick = function () { resetForm(form); };
    });
    form.hidden = true;
    success.hidden = false;
    var top = success.getBoundingClientRect().top + window.scrollY - 120;
    if (!form.closest(".modal")) window.scrollTo({ top: top, behavior: reduceMotion ? "auto" : "smooth" });
    var h = success.querySelector("h3, h2");
    if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
  }

  function openMail(subject, body) {
    var href = "mailto:" + CONFIG.email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    window.location.href = href;
  }

  $$("form[data-form]").forEach(function (form) {
    form.setAttribute("novalidate", "");
    on(form, "submit", function (e) {
      e.preventDefault();
      if (form.hasAttribute("data-stepper")) {
        var steps = $$(".form-step", form);
        var idx = steps.indexOf($(".form-step.is-active", form));
        if (idx < steps.length - 1) { nextStep(form); return; }
      }
      if (!validate(form)) return;
      // Honeypot
      var hp = form.querySelector('[name="_gotcha"]');
      if (hp && hp.value) return;

      var kind = form.getAttribute("data-form") || "request";
      var ref = makeRef(REF_PREFIX[kind] || "RQ");
      var rows = collect(form);
      var body = buildBody(form, rows, ref);
      var subject = (form.getAttribute("data-subject") || "Website request") + " · " + ref;
      var submitBtn = form.querySelector('[type="submit"]');

      if (CONFIG.formEndpoint) {
        if (submitBtn) { submitBtn.disabled = true; submitBtn.setAttribute("data-label-orig", submitBtn.innerHTML); submitBtn.textContent = "Sending…"; }
        var fd = new FormData();
        fd.append("_subject", subject);
        fd.append("reference", ref);
        rows.forEach(function (r) { fd.append(r.label, r.value); });
        var emailRow = rows.filter(function (r) { return r.name === "email"; })[0];
        if (emailRow) fd.append("_replyto", emailRow.value);
        fetch(CONFIG.formEndpoint, { method: "POST", body: fd, headers: { Accept: "application/json" } })
          .then(function (res) { if (!res.ok) throw new Error("bad status"); showSuccess(form, ref, body, rows, false); })
          .catch(function () { openMail(subject, body); showSuccess(form, ref, body, rows, true); })
          .then(function () { if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = submitBtn.getAttribute("data-label-orig"); } });
      } else {
        openMail(subject, body);
        showSuccess(form, ref, body, rows, true);
      }
    });
  });

  /* ---------------------------------------------------------------------
     STEPPER — <form data-form data-stepper>
       <ol class="form-progress"><li>Device</li><li>Details</li>…</ol>
       <div class="form-step">… <button type="button" data-step-next>
       <div class="form-step">… <button type="button" data-step-prev>
       last step may include <ul class="summary-list" data-summary></ul>
  --------------------------------------------------------------------- */
  function goToStep(form, i) {
    var steps = $$(".form-step", form);
    var bars = $$(".form-progress li", form);
    steps.forEach(function (s, k) { s.classList.toggle("is-active", k === i); s.setAttribute("aria-hidden", k === i ? "false" : "true"); });
    bars.forEach(function (b, k) {
      b.classList.toggle("is-active", k === i);
      b.classList.toggle("is-done", k < i);
      if (k === i) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
    });
    if (i === steps.length - 1) fillSummary(form);
    form.setAttribute("data-step", i);
  }
  function nextStep(form) {
    var steps = $$(".form-step", form);
    var cur = $(".form-step.is-active", form);
    var idx = steps.indexOf(cur);
    if (!validate(cur)) return;
    if (idx < steps.length - 1) {
      goToStep(form, idx + 1);
      scrollToForm(form);
    }
  }
  function prevStep(form) {
    var steps = $$(".form-step", form);
    var idx = steps.indexOf($(".form-step.is-active", form));
    if (idx > 0) { goToStep(form, idx - 1); scrollToForm(form); }
  }
  function scrollToForm(form) {
    var card = form.closest(".form-card") || form;
    var top = card.getBoundingClientRect().top + window.scrollY - 110;
    if (top < window.scrollY) window.scrollTo({ top: top, behavior: reduceMotion ? "auto" : "smooth" });
    var first = $('.form-step.is-active input:not([type=hidden]):not([tabindex="-1"]), .form-step.is-active select, .form-step.is-active textarea', form);
    var target = first || $(".form-step.is-active .form-step-title", form);
    if (target) {
      if (!first) target.setAttribute("tabindex", "-1");
      setTimeout(function () { target.focus({ preventScroll: true }); }, 350);
    }
  }
  // Review step: one card per earlier step (title = its .form-progress label) with an Edit button.
  // Falls back to a flat list when the form has no steps/progress labels.
  function fillSummary(form) {
    var steps = $$(".form-step", form);
    var labels = $$(".form-progress li", form).map(function (li) { return li.textContent.trim(); });
    $$("[data-summary]", form).forEach(function (list) {
      var keep = function (r) { return r.value && r.value !== "No"; };
      if (steps.length > 1 && labels.length) {
        var html = "";
        steps.slice(0, -1).forEach(function (step, k) {
          var rows = collect(form, step).filter(keep);
          if (!rows.length) return;
          html += '<li class="summary-card"><div class="summary-card__head"><h4><span>' + (k + 1) + "</span>" + escapeHTML(labels[k] || ("Step " + (k + 1))) + '</h4>' +
            '<button type="button" class="summary-card__edit" data-step-goto="' + k + '" aria-label="Edit ' + escapeHTML(labels[k] || "") + '">Edit</button></div><dl>' +
            rows.map(function (r) { return "<div><dt>" + escapeHTML(r.label) + "</dt><dd>" + escapeHTML(r.value) + "</dd></div>"; }).join("") + "</dl></li>";
        });
        list.classList.add("is-grouped");
        list.innerHTML = html;
      } else {
        list.innerHTML = collect(form).filter(keep).map(function (r) {
          return "<li><span>" + escapeHTML(r.label) + "</span><span>" + escapeHTML(r.value) + "</span></li>";
        }).join("");
      }
    });
  }
  $$("form[data-stepper]").forEach(function (form) {
    goToStep(form, 0);
    on(form, "click", function (e) {
      if (e.target.closest("[data-step-next]")) { e.preventDefault(); nextStep(form); }
      else if (e.target.closest("[data-step-prev]")) { e.preventDefault(); prevStep(form); }
      else {
        var jump = e.target.closest("[data-step-goto]");
        if (jump) { e.preventDefault(); goToStep(form, parseInt(jump.getAttribute("data-step-goto"), 10)); scrollToForm(form); }
      }
    });
    // Enter key inside a step advances rather than submitting early.
    on(form, "keydown", function (e) {
      if (e.key !== "Enter" || e.target.tagName === "TEXTAREA" || e.target.type === "submit") return;
      var steps = $$(".form-step", form);
      var idx = steps.indexOf($(".form-step.is-active", form));
      if (idx < steps.length - 1) { e.preventDefault(); nextStep(form); }
    });
  });

  // Show/hide dependent fields: <div data-show-when="device=laptop|console">
  function syncConditionals(form) {
    $$("[data-show-when]", form).forEach(function (box) {
      var spec = box.getAttribute("data-show-when").split("=");
      var name = spec[0], allowed = spec[1].split("|");
      var checked = form.querySelector('[name="' + name + '"]:checked');
      var el = form.querySelector('[name="' + name + '"]');
      var val = checked ? checked.value : (el && el.type !== "radio" ? el.value : "");
      var show = allowed.indexOf(val) !== -1;
      box.hidden = !show;
      $$("input, select, textarea", box).forEach(function (i) { i.disabled = !show; });
      if (!show) clearErrors(box);
    });
  }
  $$("form").forEach(function (form) {
    if (!$("[data-show-when]", form)) return;
    on(form, "change", function () { syncConditionals(form); });
    syncConditionals(form);
  });

  /* ---------------------------------------------------------------------
     MAIL-IN PACKING SLIP — printable, generated from the submitted form
  --------------------------------------------------------------------- */
  function printSlip(ref, rows) {
    var slip = $(".packing-slip");
    if (!slip) {
      slip = doc.createElement("div");
      slip.className = "packing-slip";
      doc.body.appendChild(slip);
    }
    var get = function (n) { var r = rows.filter(function (x) { return x.name === n; })[0]; return r ? r.value : ""; };
    var cityLine = [get("city"), get("province")].filter(Boolean).join(", ") + (get("postal") ? "  " + get("postal") : "");
    var customer = [get("first_name") + " " + get("last_name"), get("street"), cityLine, get("country")].filter(function (s) { return s && s.trim(); });
    var table = rows.filter(function (r) { return r.value && ["street", "city", "province", "postal", "country", "agree_terms", "agree_backup"].indexOf(r.name) === -1; })
      .map(function (r) { return "<tr><td>" + escapeHTML(r.label) + "</td><td>" + escapeHTML(r.value) + "</td></tr>"; }).join("");
    slip.innerHTML =
      "<h1>" + escapeHTML(CONFIG.name) + " — Mail-In Repair Packing Slip</h1>" +
      "<p>Print this page and place it <b>inside</b> the box with your device. Write the reference number on the outside of the box too.</p>" +
      '<div class="ps-ref">' + escapeHTML(ref) + "</div>" +
      '<div class="ps-addr">' +
      '<div class="ps-box"><b>SHIP TO</b>' + escapeHTML(fullAddress("\n")).replace(/\n/g, "<br>") + "<br>Ref: " + escapeHTML(ref) + "</div>" +
      '<div class="ps-box"><b>RETURN TO (CUSTOMER)</b>' + customer.map(escapeHTML).join("<br>") + "</div>" +
      "</div>" +
      "<table>" + table + "</table>" +
      "<p><b>Before you seal the box:</b></p><ul>" +
      "<li>Back up your data and remove your SIM card, memory card and case.</li>" +
      "<li>Wrap the device in bubble wrap with at least 5 cm of padding on every side.</li>" +
      "<li>Keep your carrier tracking number until your device is returned.</li></ul>" +
      '<div class="ps-cut">Questions? Call or text ' + escapeHTML(CONFIG.phoneDisplay) + " · " + escapeHTML(CONFIG.email) + "</div>";
    doc.body.classList.add("printing-slip");
    var cleanup = function () { doc.body.classList.remove("printing-slip"); window.removeEventListener("afterprint", cleanup); };
    window.addEventListener("afterprint", cleanup);
    window.print();
  }
  NM.printSlip = printSlip;

  /* ---------------------------------------------------------------------
     STEPS TIMELINE — every .steps gets a scroll-driven fill bar (.steps-progress), a mini 3D parcel rider
     (.steps-rider) and .is-lit on each .step as the fill reaches it. Axis comes from CSS (--steps-axis x|y).
  --------------------------------------------------------------------- */
  var BOX_FACES = '<div class="box3d__face box3d__face--front"></div><div class="box3d__face box3d__face--back"></div><div class="box3d__face box3d__face--right"></div><div class="box3d__face box3d__face--left"></div><div class="box3d__face box3d__face--top"></div><div class="box3d__face box3d__face--bottom"></div>';
  $$(".steps").forEach(function (steps) {
    var items = $$(":scope > .step", steps);
    if (items.length < 2) return;
    var bar = doc.createElement("div");
    bar.className = "steps-progress";
    bar.setAttribute("aria-hidden", "true");
    var rider = doc.createElement("div");
    rider.className = "steps-rider";
    rider.setAttribute("aria-hidden", "true");
    rider.innerHTML = '<div class="box3d box3d--mini">' + BOX_FACES + "</div>";
    steps.appendChild(bar);
    steps.appendChild(rider);
    if (reduceMotion) { items.forEach(function (s) { s.classList.add("is-lit"); }); return; }
    steps.classList.add("is-live");
    var n = items.length;
    NM.onScroll(function (y, vh) {
      var r = steps.getBoundingClientRect();
      if (r.bottom < -300 || r.top > vh + 300) return;
      var axis = getComputedStyle(steps).getPropertyValue("--steps-axis").trim();
      var p;
      if (axis === "y") {
        var nums = items.map(function (s) { return (s.querySelector(".step-num") || s).getBoundingClientRect(); });
        var top0 = nums[0].top + nums[0].height / 2, len = Math.max(1, nums[n - 1].top - nums[0].top);
        var line = vh * 0.62;
        steps.style.setProperty("--steps-len", len.toFixed(1) + "px");
        p = Math.min(1, Math.max(0, (line - top0) / len));
        items.forEach(function (s, i) { s.classList.toggle("is-lit", nums[i].top + nums[i].height / 2 <= line + 1); });
      } else {
        steps.style.removeProperty("--steps-len");
        p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height * 0.9 + vh * 0.35)));
        items.forEach(function (s, i) { s.classList.toggle("is-lit", p >= ((i + 0.5) / n - 0.08) / 0.84 - 0.02); });
      }
      steps.style.setProperty("--p", p.toFixed(4));
    });
  });

  /* ---------------------------------------------------------------------
     INNER-HERO 3D — [data-hero3d="exploded|orbit|stack"] (markup contract in style.css §21)
  --------------------------------------------------------------------- */
  function parsePairs(str, sep) {
    return (str || "").split(sep || "|").map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) {
      var i = x.indexOf(":");
      return i === -1 ? [x, x] : [x.slice(0, i).trim(), x.slice(i + 1).trim()];
    });
  }
  $$("[data-hero3d]").forEach(function (el) {
    var kind = el.getAttribute("data-hero3d") || "exploded";
    var brand = el.getAttribute("data-brand");
    el.classList.add("hero3d", "hero3d--" + kind);
    if (brand) el.classList.add("hero3d--" + brand);
    if (!el.hasAttribute("aria-label") && !el.hasAttribute("aria-hidden")) el.setAttribute("aria-hidden", "true");
    var inner = "";
    if (!$(".hero3d__float", el)) {
      if (kind === "orbit") {
        var items = parsePairs(el.getAttribute("data-items") || "smartphone:Phones|laptop:Laptops|gamepad:Consoles|database:Data");
        inner = '<div class="hero3d__float"><div class="hero3d__ring" style="--n:' + items.length + '">' +
          '<div class="hero3d__core">NM</div>' +
          items.map(function (it, i) { return '<div class="hero3d__slot" style="--i:' + i + '"><div class="hero3d__tile">' + NM.icon(it[0]) + "<b>" + escapeHTML(it[1]) + "</b></div></div>"; }).join("") +
          "</div></div>";
      } else if (kind === "stack") {
        var own = $$(".hero3d__card", el);
        var deck = doc.createElement("div");
        deck.className = "hero3d__deck";
        if (own.length) own.forEach(function (c) { deck.appendChild(c); });
        else deck.innerHTML = (el.getAttribute("data-cards") || "NM Wireless|Repair studio").split(";").map(function (c) {
          var p = c.split("|");
          return '<div class="hero3d__card"><b>' + escapeHTML(p[0] || "") + "</b><small>" + escapeHTML(p[1] || "") + "</small></div>";
        }).join("");
        $$(".hero3d__card", deck).forEach(function (c, i) { c.style.setProperty("--i", i); });
        var flt = doc.createElement("div");
        flt.className = "hero3d__float";
        flt.appendChild(deck);
        el.insertBefore(flt, el.firstChild);
      } else {
        var labels = {};
        parsePairs(el.getAttribute("data-labels") || "screen:Screen|battery:Battery|port:Charging port|camera:Camera|back-glass:Back glass").forEach(function (p) { labels[p[0]] = p[1]; });
        var cam = '<span class="hero3d__cam"><i></i><i></i><i></i></span>';
        var layers = [
          ["back-glass", "back", cam + '<span class="hero3d__logo">NM</span>'],
          ["camera", "camera", cam],
          ["battery", "battery", '<span class="hero3d__cell"><b></b></span>'],
          ["port", "board", '<span class="hero3d__port"></span>'],
          ["screen", "screen", '<span class="hero3d__screen"><b>NM</b></span>']
        ];
        inner = '<div class="hero3d__float"><div class="hero3d__stage">' +
          layers.map(function (l, i) { return '<div class="hero3d__layer hero3d__layer--' + l[1] + '" data-layer="' + l[0] + '" style="--i:' + i + '">' + l[2] + "</div>"; }).join("") +
          '</div></div><div class="hero3d__tags">' +
          layers.map(function (l, i) { return labels[l[0]] ? '<span class="hero3d__tag" data-layer="' + l[0] + '" style="--i:' + i + '"><i></i>' + escapeHTML(labels[l[0]]) + "</span>" : ""; }).join("") +
          "</div>";
      }
      if (inner) el.insertAdjacentHTML("afterbegin", inner);
      if (!$(".hero3d__shadow", el)) el.insertAdjacentHTML("beforeend", '<div class="hero3d__shadow"></div>');
    }

    // Catalog filter sync: highlight the layer matching the active [data-filter=<key>] value.
    var syncKey = el.getAttribute("data-sync-filter");
    function setActive(v) {
      $$("[data-layer]", el).forEach(function (n) { n.classList.toggle("is-active", !!v && v !== "all" && n.getAttribute("data-layer") === v); });
    }
    if (syncKey) {
      var act = $('[data-filter="' + syncKey + '"].is-active');
      if (act) setActive(act.getAttribute("data-value"));
      on(doc, "nm:filter", function (e) { if (e.detail && e.detail.key === syncKey) setActive(e.detail.value); });
    }

    if (reduceMotion) { el.classList.add("is-ready"); return; }
    // Load-in: --explode 0 → 1 (CSS transition), then the scroll link takes over.
    var ready = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("is-ready"); setTimeout(function () { ready = true; requestScroll(); }, 1400); }); });
    if (kind !== "orbit" && el.getAttribute("data-scroll") !== "off") {
      NM.onScroll(function (y, vh) {
        if (!ready) return;
        var r = el.getBoundingClientRect();
        var p = Math.min(1, Math.max(0, (vh * 0.22 - r.top) / (r.height * 0.85)));
        el.style.setProperty("--explode", (1 - 0.7 * p).toFixed(3));
      });
    }
    // Pointer parallax (smoothed; sleeps when settled).
    if (finePointer) {
      var max = parseFloat(el.getAttribute("data-tilt-max")) || 10;
      var cx = 0, cy = 0, tx = 0, ty = 0, running = false;
      var tick = function () {
        cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
        el.style.setProperty("--tx", cx.toFixed(2) + "deg");
        el.style.setProperty("--ty", cy.toFixed(2) + "deg");
        if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.02) requestAnimationFrame(tick); else running = false;
      };
      var kick = function () { if (!running) { running = true; requestAnimationFrame(tick); } };
      on(el, "pointermove", function (e) {
        var r = el.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 2 * max;
        ty = -((e.clientY - r.top) / r.height - 0.5) * 1.6 * max;
        kick();
      });
      on(el, "pointerleave", function () { tx = 0; ty = 0; kick(); });
    }
  });

  /* ---------------------------------------------------------------------
     ROUTE MAP — [data-route-map] (contract in style.css §22). Abstract, not an exact outline of Canada.
  --------------------------------------------------------------------- */
  $$("[data-route-map]").forEach(function (fig) {
    if ($(".route-map__svg", fig)) return;
    fig.classList.add("route-map");
    var pin = [548, 282];
    var origins = [[88, 226], [196, 206], [318, 242], [438, 212], [688, 236], [752, 206]];
    var land = "M38 178C70 124 150 106 226 118c56-48 150-60 222-30 52-32 112-24 142 16 50-22 110-12 150 26 40 30 52 92 22 122-36 32-78 40-118 42-30 28-82 30-122 12-50-10-92-20-142-10-82 12-162 6-232-6C70 282 28 242 38 178z";
    var arcs = origins.map(function (o) {
      var mx = (o[0] + pin[0]) / 2, my = Math.min(o[1], pin[1]) - 70 - Math.abs(o[0] - pin[0]) * 0.12;
      return "M" + o[0] + " " + o[1] + "Q" + mx.toFixed(0) + " " + my.toFixed(0) + " " + pin[0] + " " + pin[1];
    });
    var svg = '<svg class="route-map__svg" viewBox="20 70 770 262" aria-hidden="true" focusable="false">' +
      '<path class="rm-land" d="' + land + '"/>' +
      arcs.map(function (d, i) { return '<path class="rm-arc" pathLength="1" style="--d:' + (i * 0.18).toFixed(2) + 's" d="' + d + '"/>'; }).join("") +
      origins.map(function (o, i) { return '<circle class="rm-origin' + (i % 2 ? " is-cyan" : "") + '" cx="' + o[0] + '" cy="' + o[1] + '" r="5.5"/>'; }).join("") +
      (reduceMotion ? "" : arcs.map(function (d, i) {
        var dur = (5.2 + i * 0.55).toFixed(2) + "s", begin = (-i * 1.3).toFixed(1) + "s";
        return '<g class="rm-parcel"><g><rect x="-8" y="-6.5" width="16" height="13" rx="2.5"/><path d="M0 -6.5v13M-8 0h16"/>' +
          '<animateMotion dur="' + dur + '" begin="' + begin + '" repeatCount="indefinite" path="' + d + '" calcMode="spline" keyTimes="0;1" keySplines=".45 0 .3 1"/>' +
          '<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.86;1" dur="' + dur + '" begin="' + begin + '" repeatCount="indefinite"/></g></g>';
      }).join("")) +
      '<circle class="rm-pin-ring" cx="' + pin[0] + '" cy="' + pin[1] + '" r="12"/><circle class="rm-pin-ring is-late" cx="' + pin[0] + '" cy="' + pin[1] + '" r="12"/>' +
      '<path class="rm-pin" d="M' + pin[0] + " " + (pin[1] + 2) + 's-15-14-15-26a15 15 0 0 1 30 0c0 12-15 26-15 26z"/><circle cx="' + pin[0] + '" cy="' + (pin[1] - 24) + '" r="5.5" fill="#07070d"/>' +
      '<rect class="rm-label-bg" x="' + (pin[0] + 24) + '" y="' + (pin[1] - 30) + '" width="204" height="54" rx="14"/>' +
      '<text class="rm-pin-label" x="' + (pin[0] + 40) + '" y="' + (pin[1] - 6) + '">Brockville, ON</text>' +
      '<text class="rm-pin-sub" x="' + (pin[0] + 40) + '" y="' + (pin[1] + 12) + '">NM WIRELESS STUDIO</text>' +
      "</svg>";
    fig.insertAdjacentHTML("afterbegin", svg);
    if (reduceMotion || !("IntersectionObserver" in window)) { fig.classList.add("is-drawn"); return; }
    var rio = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting) { fig.classList.add("is-drawn"); rio.disconnect(); }
    }, { threshold: 0.3 });
    rio.observe(fig);
  });

  /* ---------------------------------------------------------------------
     MAP — fade the Google iframe in over the designed placeholder once it has loaded.
  --------------------------------------------------------------------- */
  $$(".map-frame iframe").forEach(function (f) {
    on(f, "load", function () { f.closest(".map-frame").classList.add("is-loaded"); });
  });

  /* Section light sources: .section-glow gets --sy (-1…1) for a slight parallax. */
  if (!reduceMotion) {
    $$(".section-glow").forEach(function (sec) {
      NM.onScroll(function (y, vh) {
        var r = sec.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        sec.style.setProperty("--sy", Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh)).toFixed(3));
      });
    });
  }

  /* Success parcel: a 3D box that seals itself and receives the reference number (see style.css §24). */
  function buildSealingParcel(el, ref) {
    el.innerHTML = '<div class="box3d box3d--sealing">' +
      '<div class="box3d__face box3d__face--front"><div class="box3d__label">NM WIRELESS<br>MAIL-IN REPAIR<b>' + escapeHTML(ref) + "</b><i></i></div></div>" +
      '<div class="box3d__face box3d__face--back"></div><div class="box3d__face box3d__face--right"></div><div class="box3d__face box3d__face--left"></div>' +
      '<div class="box3d__face box3d__face--top"><span class="box3d__tape"></span></div><div class="box3d__face box3d__face--bottom"></div>' +
      '</div><div class="box3d-shadow"></div>';
  }
})();
