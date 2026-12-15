/* ==========================================================================
   NM Wireless — aerial fly-in background (assets/js/aerialmap.js)
   A fixed, full-viewport WebGL canvas behind the page. As the visitor scrolls,
   a perspective camera flies from high above Brockville and the St. Lawrence
   down to 92 King St W, pitching up into a tilted view that lands on the store
   in the empty band above the footer columns.

   Imagery: real orthophotos, Digital Raster Acquisition Project Eastern Ontario
   (DRAPE) 2024, © King's Printer for Ontario, 2024, Ontario Ministry of Natural
   Resources, under the Open Government Licence – Ontario (credit in the footer).
   Five nested square levels centred on the store (16 km, 6 km, 2.2 km, 800 m,
   300 m wide, Web Mercator so pixels are linear). They are drawn on one ground
   plane by a single shader that blends from coarse to fine with feathered edges,
   so there are no seams or resolution pops.

   Needs THREE (r128, already on the page). Classic script, no other deps.
   Works from disk: over file:// the browser forbids WebGL from reading local
   image files, so the same images are loaded from assets/aerial/*.js
   (base64 data URIs); over http(s) the .webp files are used directly.
   Opt out per page: <body data-aerial="off">. No WebGL -> static graded image.
   Styles: style.css §25 (.aerialmap).
   ========================================================================== */
(function () {
  "use strict";

  var W = window, doc = document;
  var noop = function () {};
  var api = { refresh: noop, setEnabled: noop };
  W.NM_AERIAL = api;

  var LABEL = "NM Wireless · 92 King St W";
  var LEVELS = [16000, 6000, 2200, 800, 300];     // ground width (m) of each level, centred on the store
  var me = doc.currentScript;
  var BASE = (me && me.src ? me.src.replace(/js\/aerialmap\.js(\?.*)?$/, "") : "assets/") + "aerial/";
  var FILE = location.protocol === "file:";

  /* ------------------------------------------------------------------ boot */
  function boot() {
    var body = doc.body;
    if (!body || body.getAttribute("data-aerial") === "off" || doc.querySelector(".aerialmap")) return;
    var small = Math.min(W.innerWidth, W.innerHeight) < 700 || W.innerWidth < 760;
    var conn = navigator.connection || {};
    var tier = (small || conn.saveData) ? "m" : "d";

    var wrap = doc.createElement("div");
    wrap.className = "aerialmap";
    wrap.setAttribute("aria-hidden", "true");
    body.insertBefore(wrap, body.firstChild);
    body.classList.add("has-aerial");

    var gl = null, cv = null;
    if (W.THREE && W.WebGLRenderingContext && (+(W.THREE.REVISION) || 0) >= 118) {
      cv = doc.createElement("canvas");
      cv.className = "aerialmap__gl";
      try {
        var opts = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "default", failIfMajorPerformanceCaveat: true };
        gl = cv.getContext("webgl2", opts) || cv.getContext("webgl", opts) || cv.getContext("experimental-webgl", opts);
      } catch (e) { gl = null; }
    }
    if (!gl) { staticMode(wrap, tier); return; }
    wrap.appendChild(cv);
    try { start(wrap, cv, gl, tier, small); } catch (err) {
      if (W.console) console.warn("aerial map: static fallback", err);
      if (cv.parentNode) cv.parentNode.removeChild(cv);
      staticMode(wrap, tier);
    }
  }

  function staticMode(wrap, tier) {
    wrap.classList.add("is-static", "is-ready");
    wrap.setAttribute("data-tier", tier);
  }

  /* ---------------------------------------------------------------- loader */
  var pending = {};
  W.NM_AERIAL_IMG = function (key, uri) {
    var cb = pending[key];
    if (!cb) return;
    delete pending[key];
    var im = new Image();
    im.onload = function () { cb(im); };
    im.onerror = function () { cb(null); };
    im.src = uri;
  };
  function loadImage(key, cb) {
    if (FILE) {
      pending[key] = cb;
      var s = doc.createElement("script");
      s.src = BASE + "aerial-" + key + ".js";
      s.async = true;
      s.onload = function () { if (s.parentNode) s.parentNode.removeChild(s); };
      s.onerror = function () { delete pending[key]; cb(null); };
      doc.head.appendChild(s);
    } else {
      var im = new Image();
      im.decoding = "async";
      im.onload = function () { cb(im); };
      im.onerror = function () { cb(null); };
      im.src = BASE + "aerial-" + key + ".webp";
    }
  }

  /* ---------------------------------------------------------------- shader */
  var VERT = [
    "varying vec2 vP;",
    "void main(){",
    "  vec4 wp = modelMatrix * vec4(position, 1.0);",
    "  vP = wp.xz;",
    "  gl_Position = projectionMatrix * viewMatrix * wp;",
    "}"
  ].join("\n");

  var FRAG = [
    "uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2; uniform sampler2D t3; uniform sampler2D t4;",
    "uniform sampler2D uMask; uniform sampler2D uNoise; uniform vec4 uMaskM;",
    "uniform vec4 uHalf; uniform float uHalf4;",      // half widths of levels 0-3 and 4 (m)
    "uniform vec4 uLoad; uniform float uLoad4;",      // 0..1 fade-in of each level as it arrives
    "uniform vec3 uCam;",                              // camera position (m)
    "uniform vec4 uFogR;",                             // fog near, fog far, depth-of-field start, dof strength
    "uniform vec3 uFog;",
    "uniform vec2 uRes;",                              // drawing buffer px
    "uniform float uDpr, uTime, uAnim, uBright, uHero, uFootY, uMaskAmt, uPin, uPulseR, uDot, uCloud;",
    "varying vec2 vP;",
    "vec2 luv(float h){ return vec2(vP.x, -vP.y) / (2.0 * h) + 0.5; }",
    "float wgt(vec2 uv, float feather, float load){ vec2 e2 = min(uv, 1.0 - uv); return smoothstep(0.0, feather, min(e2.x, e2.y)) * load; }",
    "void main(){",
    "  vec3 d3 = vec3(vP.x - uCam.x, -uCam.y, vP.y - uCam.z);",
    "  float dist = length(d3);",
    "  float bias = clamp((dist - uFogR.z) / max(uFogR.z, 1.0), 0.0, 1.0) * uFogR.w;",
    "  vec3 c;",
    "#ifdef HAS_GRAD",
    // fine -> coarse with explicit gradients: most pixels need only one or two texture reads
    "  vec2 gx = dFdx(vP), gy = dFdy(vP);",
    "  gx = vec2(gx.x, -gx.y) * exp2(bias); gy = vec2(gy.x, -gy.y) * exp2(bias);",
    "  vec3 acc = vec3(0.0); float rem = 1.0; vec2 uv; float w, k;",
    "  k = 0.5 / uHalf4; uv = luv(uHalf4); w = wgt(uv, 0.10, uLoad4);",
    "  if (w > 0.0) { acc += w * TGRAD(t4, uv, gx * k, gy * k).rgb; rem = 1.0 - w; }",
    "  if (rem > 0.004) { k = 0.5 / uHalf.w; uv = luv(uHalf.w); w = wgt(uv, 0.08, uLoad.w); if (w > 0.0) { acc += rem * w * TGRAD(t3, uv, gx * k, gy * k).rgb; rem *= 1.0 - w; } }",
    "  if (rem > 0.004) { k = 0.5 / uHalf.z; uv = luv(uHalf.z); w = wgt(uv, 0.08, uLoad.z); if (w > 0.0) { acc += rem * w * TGRAD(t2, uv, gx * k, gy * k).rgb; rem *= 1.0 - w; } }",
    "  if (rem > 0.004) { k = 0.5 / uHalf.y; uv = luv(uHalf.y); w = wgt(uv, 0.08, uLoad.y); if (w > 0.0) { acc += rem * w * TGRAD(t1, uv, gx * k, gy * k).rgb; rem *= 1.0 - w; } }",
    "  if (rem > 0.004) { k = 0.5 / uHalf.x; uv = luv(uHalf.x); w = wgt(uv, 0.14, uLoad.x); if (w > 0.0) { acc += rem * w * TGRAD(t0, uv, gx * k, gy * k).rgb; rem *= 1.0 - w; } }",
    "  c = acc + rem * uFog;",
    "#else",
    "  c = uFog; vec2 uv;",
    "  uv = luv(uHalf.x); c = mix(c, texture2D(t0, uv, bias).rgb, wgt(uv, 0.14, uLoad.x));",
    "  uv = luv(uHalf.y); c = mix(c, texture2D(t1, uv, bias).rgb, wgt(uv, 0.08, uLoad.y));",
    "  uv = luv(uHalf.z); c = mix(c, texture2D(t2, uv, bias).rgb, wgt(uv, 0.08, uLoad.z));",
    "  uv = luv(uHalf.w); c = mix(c, texture2D(t3, uv, bias).rgb, wgt(uv, 0.08, uLoad.w));",
    "  uv = luv(uHalf4); c = mix(c, texture2D(t4, uv, bias).rgb, wgt(uv, 0.10, uLoad4));",
    "#endif",
    // water: dark + blue-dominant pixels get a faint moving sheen (alive, but subtle)
    "  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));",
    "  float water = smoothstep(0.015, 0.06, c.b - c.r) * (1.0 - smoothstep(0.2, 0.34, lum));",
    "  float sheen = texture2D(uNoise, vP / 700.0 + vec2(uTime * 0.0042, uTime * 0.002)).b * texture2D(uNoise, vP / 1900.0 - vec2(uTime * 0.0016, 0.0)).a;",
    "  c += vec3(0.42, 0.62, 0.78) * pow(sheen, 3.0) * water * 0.5 * uAnim;",
    // drifting cloud shadows (two scales so they still read when we are close to the ground)
    "  vec2 wind = vec2(uTime * 13.0, uTime * 6.0);",
    "  float cl = texture2D(uNoise, (vP + wind) / 6400.0).r * 0.65 + texture2D(uNoise, (vP + wind * 1.3) / 1600.0).g * 0.35;",
    "  c *= 1.0 - smoothstep(0.5, 0.74, cl) * 0.26 * uCloud;",
    "  c *= 1.0 + (1.0 - smoothstep(0.28, 0.46, cl)) * 0.05 * uCloud;",
    // haze toward the horizon
    "  float fog = smoothstep(uFogR.x, uFogR.y, dist);",
    "  c = mix(c, uFog, fog * 0.9);",
    // cinematic grade: slightly restrained, cool violet shadows; overall darkening for legibility
    "  lum = dot(c, vec3(0.2126, 0.7152, 0.0722));",
    "  c = mix(vec3(lum), c, 0.94);",
    "  c = c * vec3(0.93, 0.94, 1.07) + vec3(0.006, 0.0, 0.016) * (1.0 - lum);",
    "  c *= uBright * (1.0 - 0.1 * uHero);",
    "  vec2 s = gl_FragCoord.xy / uRes;",
    "  float vig = smoothstep(1.02, 0.28, length((s - vec2(0.5, 0.52)) * vec2(1.2, 1.0)));",
    "  c *= mix(0.5, 1.0, vig);",
    "  c *= mix(0.72, 1.0, smoothstep(1.0, 0.86, s.y));",                     // under the fixed header
    // ambient site glow (mirrors body::before so the palette stays violet/cyan)
    "  c += vec3(0.30, 0.18, 0.55) * 0.06 * smoothstep(0.75, 0.0, length((s - vec2(0.88, 1.05)) * vec2(1.0, 1.4)));",
    "  c += vec3(0.08, 0.45, 0.55) * 0.035 * smoothstep(0.65, 0.0, length((s - vec2(-0.05, 0.62)) * vec2(1.0, 1.3)));",
    // text-aware dimming + footer scrim
    "  vec2 css = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;",
    "  float m = texture2D(uMask, vec2(css.x * uMaskM.x, 1.0 - (css.y + uMaskM.z) * uMaskM.y)).r;",
    "  c *= 1.0 - uMaskAmt * m;",
    "  float yTop = uRes.y - gl_FragCoord.y;",
    "  float foot = smoothstep(uFootY, uFootY + 120.0 * uDpr, yTop);",
    "  c *= 1.0 - 0.8 * foot;",
    // destination: soft violet glow + two cyan pulse rings on the ground, a small beacon dot all the way down
    "  float dS = length(vP);",
    "  float R = uPulseR;",
    "  vec3 add = vec3(0.55, 0.36, 1.0) * exp(-dS * dS / (R * R * 0.06)) * 0.42 * uPin;",
    "  if (uPin > 0.0 && dS < R * 1.4) {",
    "    for (int q = 0; q < 2; q++){",
    "      float ph = uAnim > 0.5 ? fract(uTime * 0.42 + float(q) * 0.5) : 0.5 + float(q) * 0.2;",
    "      float rr = R * (0.12 + ph * 0.95);",
    "      float x = (dS - rr) / (R * 0.03 + 0.4);",
    "      add += vec3(0.13, 0.83, 0.93) * exp(-x * x) * (1.0 - ph) * (1.0 - ph) * 0.85 * uPin;",
    "    }",
    "  }",
    "  float dr = uDot;",
    "  add += vec3(0.4, 0.92, 1.0) * (smoothstep(dr, dr * 0.35, dS) * 0.9 + exp(-dS * dS / (dr * dr * 9.0)) * 0.35) * (1.0 - uPin);",
    "  c += add * (1.0 - 0.6 * foot) * (1.0 - 0.75 * m);",
    "  gl_FragColor = vec4(c, 1.0);",
    "}"
  ].join("\n");

  /* tileable value-noise fbm (RGBA = four independent fields), built once; replaces per-pixel procedural noise */
  function noiseData(N) {
    var out = new Uint8Array(N * N * 4), seed = 1;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var ch = 0; ch < 4; ch++) {
      var base = ch < 2 ? 4 : 8, oct = ch < 2 ? 5 : 3, acc = new Float32Array(N * N), norm = 0, amp = 1;
      for (var o = 0; o < oct; o++) {
        var P = base << o, g = new Float32Array(P * P), i, x, y;
        for (i = 0; i < P * P; i++) g[i] = rnd();
        for (y = 0; y < N; y++) {
          var fy = y / N * P, iy = Math.floor(fy), ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
          var y0 = iy % P, y1 = (iy + 1) % P;
          for (x = 0; x < N; x++) {
            var fx = x / N * P, ix = Math.floor(fx), tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
            var x0 = ix % P, x1 = (ix + 1) % P;
            var a = g[y0 * P + x0] + (g[y0 * P + x1] - g[y0 * P + x0]) * tx;
            var b = g[y1 * P + x0] + (g[y1 * P + x1] - g[y1 * P + x0]) * tx;
            acc[y * N + x] += (a + (b - a) * ty) * amp;
          }
        }
        norm += amp; amp *= 0.5;
      }
      for (i = 0; i < N * N; i++) out[i * 4 + ch] = Math.round(acc[i] / norm * 255);
    }
    return out;
  }

  /* ---------------------------------------------------------------- engine */
  function start(wrap, cv, gl, tier, small) {
    var T = W.THREE, body = doc.body, root = doc.documentElement;
    var mqReduce = W.matchMedia ? W.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var reduce = !!(mqReduce && mqReduce.matches);

    var renderer = new T.WebGLRenderer({ canvas: cv, context: gl, antialias: false, alpha: false, depth: false, stencil: false });
    renderer.setClearColor(0x09090f, 1);
    var maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;
    var scene = new T.Scene();
    var cam = new T.PerspectiveCamera(42, 1, 5, 80000);

    var blank = new T.DataTexture(new Uint8Array([9, 9, 18, 255]), 1, 1, T.RGBAFormat);
    blank.needsUpdate = true;
    // text mask: a tiny canvas (1 cell = MS css px), blurred, sampled in screen space by the shader
    var MS = 8, mk1 = doc.createElement("canvas"), mk2 = doc.createElement("canvas");
    var m1 = mk1.getContext("2d"), m2 = mk2.getContext("2d");
    mk1.width = mk2.width = mk1.height = mk2.height = 4;
    var maskTex = new T.CanvasTexture(mk2);
    maskTex.minFilter = T.LinearFilter; maskTex.magFilter = T.LinearFilter; maskTex.generateMipmaps = false;

    var U = {
      t0: { value: blank }, t1: { value: blank }, t2: { value: blank }, t3: { value: blank }, t4: { value: blank },
      uMask: { value: maskTex }, uMaskM: { value: new T.Vector4(1, 1, 0, 0) },
      uHalf: { value: new T.Vector4(LEVELS[0] / 2, LEVELS[1] / 2, LEVELS[2] / 2, LEVELS[3] / 2) },
      uHalf4: { value: LEVELS[4] / 2 },
      uLoad: { value: new T.Vector4(0, 0, 0, 0) }, uLoad4: { value: 0 },
      uCam: { value: new T.Vector3() },
      uFogR: { value: new T.Vector4(1e4, 2e4, 1e4, 0) },
      uFog: { value: new T.Color(0x14122a) },
      uRes: { value: new T.Vector2(1, 1) },
      uDpr: { value: 1 }, uTime: { value: 0 }, uAnim: { value: reduce ? 0 : 1 }, uBright: { value: 0.6 }, uHero: { value: 1 },
      uFootY: { value: 1e5 }, uMaskAmt: { value: 0.5 }, uPin: { value: 0 }, uPulseR: { value: 60 }, uDot: { value: 20 }, uCloud: { value: 1 }
    };
    var isGL2 = !!renderer.capabilities.isWebGL2, defs = {};
    if (isGL2) { defs.HAS_GRAD = 1; defs["TGRAD(t,uv,dx,dy)"] = "textureGrad(t,uv,dx,dy)"; }
    else if (renderer.extensions.get("EXT_shader_texture_lod") && renderer.extensions.get("OES_standard_derivatives")) { defs.HAS_GRAD = 1; defs["TGRAD(t,uv,dx,dy)"] = "texture2DGradEXT(t,uv,dx,dy)"; }
    var noise = new T.DataTexture(noiseData(256), 256, 256, T.RGBAFormat);
    noise.wrapS = noise.wrapT = T.RepeatWrapping;
    noise.magFilter = T.LinearFilter; noise.minFilter = T.LinearMipmapLinearFilter; noise.generateMipmaps = true;
    noise.needsUpdate = true;
    U.uNoise = { value: noise };
    var mat = new T.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, defines: defs, depthTest: false, depthWrite: false });
    mat.extensions.derivatives = true; mat.extensions.shaderTextureLOD = true;
    var ground = new T.Mesh(new T.PlaneGeometry(60000, 60000, 1, 1), mat);
    ground.rotation.x = -Math.PI / 2;
    ground.frustumCulled = false;
    scene.add(ground);

    /* ---- pin (DOM, crisp at any DPR) */
    var pin = doc.createElement("div");
    pin.className = "aerialmap__pin";
    pin.innerHTML = '<i class="aerialmap__beam"></i><b class="aerialmap__head"></b><span class="aerialmap__label">' + LABEL + "</span>";
    wrap.appendChild(pin);
    var pinLabel = pin.lastChild, labelW = 0;

    /* ---- level loading: coarse first, each level fades in when ready */
    var load = [0, 0, 0, 0, 0], loadT = [0, 0, 0, 0, 0], have = 0;
    function makeTex(img) {
      var t = new T.Texture(img);
      t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
      t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = Math.min(8, maxAniso);
      t.needsUpdate = true;
      return t;
    }
    function next(i) {
      if (i >= LEVELS.length) return;
      loadImage(tier + i, function (img) {
        if (img) {
          var tex = makeTex(img);
          try { renderer.initTexture ? renderer.initTexture(tex) : 0; } catch (e) { /* uploads on first draw instead */ }
          U["t" + i].value = tex;
          loadT[i] = -1; have++;              // stamped with the frame clock on the next draw
          dirty = true; kick();
        }
        next(i + 1);
      });
    }

    /* ---- camera path. p 0..1 (top of page -> arrival). dist = camera-target
       distance (m), pitch = degrees from straight down, bearing = view direction
       (deg from north), tx/tz = target offset from the store (m, x east, z south). */
    var KF = [
      // p     dist   pitch bearing  tx     tz
      [0.00, 10500, 26, 298, -760, -1020],
      [0.20, 6200, 28, 303, -430, -560],
      [0.42, 2900, 31, 310, -150, -190],
      [0.62, 1250, 36, 317, -30, -40],
      [0.80, 560, 46, 322, 0, 0],
      [0.92, 330, 54, 325, 0, 0],
      [1.00, 255, 58, 326, 0, 0]
    ];
    var CAM = { d: 0, pitch: 0, bear: 0, tx: 0, tz: 0 };
    function sstep(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
    function cr(a, b, c, d, t) { var t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); }
    function kf(p, idx, lg) {
      var n = KF.length, k = 0;
      while (k < n - 2 && p > KF[k + 1][0]) k++;
      var t = Math.max(0, Math.min(1, (p - KF[k][0]) / (KF[k + 1][0] - KF[k][0])));
      function v(j) { j = Math.max(0, Math.min(n - 1, j)); return lg ? Math.log(KF[j][idx]) : KF[j][idx]; }
      var r = cr(v(k - 1), v(k), v(k + 1), v(k + 2), t);
      return lg ? Math.exp(r) : r;
    }
    function camAt(p, time) {
      CAM.d = kf(p, 1, true); CAM.pitch = kf(p, 2); CAM.bear = kf(p, 3); CAM.tx = kf(p, 4); CAM.tz = kf(p, 5);
      if (time) { // very slow drift (a few degrees, a few % of the distance)
        var s = time / 1000, k = 1 - 0.75 * sstep(0.85, 1, p);
        CAM.bear += Math.sin(s * 0.045) * 2.2 * k;
        CAM.pitch += Math.sin(s * 0.061 + 1.3) * 0.9 * k;
        CAM.tx += Math.sin(s * 0.037) * CAM.d * 0.012 * k;
        CAM.tz += Math.cos(s * 0.029) * CAM.d * 0.01 * k;
      }
    }
    var D2R = Math.PI / 180, aspectK = 1, vh = 1, vw = 1;
    var tmpV = new T.Vector3();
    function setCam(anchorY) {
      var d = CAM.d * aspectK, ph = CAM.pitch * D2R, br = CAM.bear * D2R;
      var dx = Math.sin(br), dz = -Math.cos(br);
      cam.position.set(CAM.tx - dx * d * Math.sin(ph), d * Math.cos(ph), CAM.tz - dz * d * Math.sin(ph));
      cam.up.set(0, 1, 0);
      cam.lookAt(CAM.tx, 0, CAM.tz);
      cam.near = Math.max(2, d * 0.05);
      cam.far = d * 12 + 30000;
      cam.updateProjectionMatrix();
      cam.projectionMatrix.elements[9] = -(1 - 2 * anchorY); // lens shift: the target lands at anchorY (0 top .. 1 bottom)
      if (cam.projectionMatrixInverse) cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      cam.updateMatrixWorld();
      U.uCam.value.copy(cam.position);
      U.uFogR.value.set(d * 1.35, d * 3.4, d * 1.2, sstep(30, 56, CAM.pitch) * 2.0);
      U.uPulseR.value = d * 0.16;
      U.uDot.value = d * 0.0042;
    }

    /* ---- page layout: arrival band above the footer columns (from citymap) */
    var FOOT = null, yArrive = 1, maxScroll = 1, VH = 1;
    function docTop(el) { var y = 0; while (el) { y += el.offsetTop || 0; el = el.offsetParent; } return y; }
    function painted(el) {
      var st = W.getComputedStyle(el);
      return st.backgroundImage !== "none" || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(st.backgroundColor) || parseFloat(st.borderBottomWidth) > 0;
    }
    function measureFoot() {
      FOOT = null;
      var f = doc.querySelector(".site-footer") || doc.querySelector("body > footer");
      if (!f || !f.offsetHeight) return;
      var content = f.querySelector(".footer-grid") || (f.firstElementChild && f.firstElementChild.firstElementChild) || f.firstElementChild;
      var cTop = content ? docTop(content) : docTop(f) + (parseFloat(W.getComputedStyle(f).paddingTop) || 0);
      var e = f.previousElementSibling, gTop = docTop(f), guard = 0;
      while (e && e.offsetHeight === 0) e = e.previousElementSibling;
      while (e && guard++ < 12) {
        var bot = docTop(e) + e.offsetHeight;
        if (painted(e) || !e.lastElementChild) { gTop = bot; break; }
        gTop = bot - (parseFloat(W.getComputedStyle(e).paddingBottom) || 0);
        var ch = e.lastElementChild;
        while (ch && (ch.offsetHeight === 0 || /^(SCRIPT|STYLE|TEMPLATE)$/.test(ch.tagName))) ch = ch.previousElementSibling;
        e = ch;
      }
      FOOT = { content: cTop, gapTop: Math.min(gTop, cTop - 60) };
    }
    var TEXT = [];
    var TEXT_SEL = "h1,h2,h3,h4,h5,p,li,label,dt,dd,blockquote,figcaption,address,td,th,summary,.eyebrow,.lead,.btn,[class*=\"card\"],.stat";
    function measureText() {
      TEXT.length = 0;
      var els = doc.querySelectorAll(TEXT_SEL), sy = scrollY(), sx = W.pageXOffset || 0, rg = doc.createRange();
      for (var i = 0; i < els.length && TEXT.length < 4800; i++) {
        var el = els[i];
        if (el.closest && el.closest("header, nav, footer, .site-header, .site-footer, [aria-hidden='true'], .aerialmap")) continue;
        rg.selectNodeContents(el);
        var r = rg.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) continue;
        TEXT.push(r.left + sx, r.top + sy, r.width, r.height);
      }
    }
    /* the text mask covers the whole document (1 cell = MS css px) and is redrawn only when the layout
       changes; the shader offsets it by the scroll position, so scrolling costs no canvas work or uploads */
    var maskDirty = true;
    function drawMask() {
      var docH = Math.max(vh, root.scrollHeight || body.scrollHeight || vh);
      MS = Math.max(8, Math.ceil(docH / 4000));
      var cw = Math.ceil(vw / MS) + 2, ch = Math.ceil(docH / MS) + 2, k = 1 / MS;
      if (mk1.width !== cw || mk1.height !== ch) { mk1.width = mk2.width = cw; mk1.height = mk2.height = ch; maskTex.dispose(); }
      m1.clearRect(0, 0, cw, ch); m1.fillStyle = "#fff";
      for (var i = 0; i < TEXT.length; i += 4) m1.fillRect((TEXT[i] - 18) * k, (TEXT[i + 1] - 14) * k, (TEXT[i + 2] + 36) * k, (TEXT[i + 3] + 28) * k);
      m2.fillStyle = "#000"; m2.fillRect(0, 0, cw, ch);
      if ("filter" in m2) m2.filter = "blur(1.6px)";
      m2.drawImage(mk1, 0, 0);
      if ("filter" in m2) m2.filter = "none";
      maskTex.needsUpdate = true;
      U.uMaskM.value.set(1 / (MS * cw), 1 / (MS * ch), 0, 0);
      maskDirty = false;
    }
    var mTimer = 0;
    function measureSoon() { clearTimeout(mTimer); mTimer = setTimeout(function () { measure(); dirty = true; kick(); }, 150); }
    function measure() {
      VH = W.innerHeight || 1;
      maxScroll = Math.max(0, (root.scrollHeight || body.scrollHeight) - VH);
      try { measureFoot(); } catch (e) { FOOT = null; }
      try { measureText(); } catch (e) { TEXT.length = 0; }
      maskDirty = true; labelW = 0;
      yArrive = maxScroll;
      if (FOOT) {
        var gap = FOOT.content - FOOT.gapTop;
        FOOT.ground = FOOT.content - Math.min(52, gap * 0.22);     // store ground point (doc px)
        yArrive = Math.max(maxScroll * 0.5, Math.min(maxScroll, FOOT.ground - VH * 0.58));
        FOOT.arriveView = FOOT.ground - yArrive;                     // where the store sits on screen when we land
        FOOT.fit = Math.max(0.45, Math.min(1, (FOOT.ground - FOOT.gapTop - 12) / 190));
      }
    }
    function scrollY() { return W.pageYOffset || root.scrollTop || 0; }
    function scrollP() {
      if (maxScroll < 4 || yArrive < 4) return 1;
      return Math.max(0, Math.min(1, scrollY() / yArrive));
    }

    /* ---- size */
    var DPR = 1, QUALITY = 1, Wpx = 1, Hpx = 1;
    function resize() {
      vw = Math.max(1, W.innerWidth || root.clientWidth);
      vh = Math.max(1, Math.round(cv.getBoundingClientRect().height) || W.innerHeight);
      DPR = Math.min(2, W.devicePixelRatio || 1) * QUALITY;
      renderer.setPixelRatio(DPR);
      renderer.setSize(vw, vh, false);
      Wpx = Math.round(vw * DPR); Hpx = Math.round(vh * DPR);
      U.uRes.value.set(renderer.domElement.width, renderer.domElement.height);
      U.uDpr.value = DPR;
      var aspect = vw / vh, want = Math.tan(31.5 * D2R);            // keep ~63 deg of horizontal view
      var vf = 2 * Math.atan(want / aspect) / D2R;
      vf = Math.max(40, Math.min(62, vf));
      cam.fov = vf; cam.aspect = aspect;
      aspectK = Math.pow(Math.max(1, (want / aspect) / Math.tan(vf * D2R / 2)), 0.6);
      measure();
      dirty = true; kick();
    }

    /* ---- frame loop */
    var enabled = true, dirty = true, raf = 0, lastT = 0, lastDraw = 0, lastActive = performance.now();
    var target = 0, cur = -1, ready = false, lastKey = "", slowN = 0, fastN = 0;
    var IDLE_MS = 30000;                                    // clouds / water / pulses run this long after the last interaction
    var stats = { ms: 0, frames: 0 };
    api._stats = stats;
    function animating(now) { return !reduce && !doc.hidden && now - lastActive < IDLE_MS; }

    function layoutAt(p, sy) { // anchor (0 top .. 1 bottom), pin weight, label weight, footer y
      var o = { anchor: 0.5, arr: 0, fit: 1, foot: 1e5, view: 0 };
      var early = 0.5 + 0.04 * sstep(0.3, 0.8, p);
      if (FOOT) {
        var view = FOOT.ground - sy;
        o.arr = 1 - sstep(0, VH * 0.9, view - FOOT.arriveView);
        o.anchor = early + (view / vh - early) * o.arr;
        o.fit = FOOT.fit; o.view = view;
        o.foot = (FOOT.content - sy - 30);
      } else {
        o.anchor = early + (0.6 - early) * sstep(0.8, 1, p);
        o.arr = sstep(0.85, 1, p);
      }
      return o;
    }

    function draw(p, now, sy) {
      var anim = animating(now);
      var time = anim ? now : 0;
      var L = layoutAt(p, sy);
      camAt(p, time && p < 0.995 ? time : 0);
      setCam(L.anchor);
      var t = performance.now();
      for (var i = 0; i < 5; i++) {
        if (loadT[i] === -1) loadT[i] = now;
        if (loadT[i]) load[i] = Math.max(0, Math.min(1, (now - loadT[i]) / 700));
      }
      U.uLoad.value.set(load[0], load[1], load[2], load[3]); U.uLoad4.value = load[4];
      U.uTime.value = (anim ? now : lastActive) / 1000 % 10000;
      U.uAnim.value = anim ? 1 : 0;
      U.uHero.value = 1 - sstep(0, vh * 0.85, sy);
      U.uBright.value = 0.64 + 0.05 * sstep(0.85, 1, p);
      U.uMaskAmt.value = small ? 0.42 : 0.5;
      U.uFootY.value = L.foot * DPR;
      U.uPin.value = sstep(0.62, 0.9, p);
      U.uCloud.value = reduce ? 0.6 : 1;
      if (maskDirty) drawMask();
      U.uMaskM.value.z = sy;
      renderer.render(scene, cam);
      stats.ms = performance.now() - t; stats.frames++;
      placePin(p, L, time);
    }

    function placePin(p, L, time) {
      tmpV.set(0, 0, 0).project(cam);
      var x = (tmpV.x * 0.5 + 0.5) * vw, y = (-tmpV.y * 0.5 + 0.5) * vh;
      var show = FOOT ? sstep(0.04, 0.5, L.arr) : sstep(0.7, 0.93, p);
      if (show < 0.01 || tmpV.z > 1) { pin.style.opacity = "0"; return; }
      var k = (small ? 0.78 : 1) * (0.75 + 0.25 * show);
      k += (Math.min(k, L.fit) - k) * L.arr;
      var bob = time ? Math.sin(time * 0.0024) * 3 : 0;
      pin.style.opacity = show.toFixed(3);
      pin.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) scale(" + k.toFixed(3) + ")";
      pin.style.setProperty("--bob", bob.toFixed(2) + "px");
      var la = FOOT ? sstep(0.45, 1, L.arr) : sstep(0.85, 1, p);
      pinLabel.style.opacity = la.toFixed(3);
      // keep the label inside the viewport (width cached on layout changes: no forced reflow per frame)
      if (!labelW && la > 0) labelW = pinLabel.offsetWidth || 220;
      var half = (labelW || 220) * k / 2, shift = 0;
      if (x - half < 10) shift = (10 - (x - half)) / k; else if (x + half > vw - 10) shift = (vw - 10 - (x + half)) / k;
      pinLabel.style.setProperty("--lx", shift.toFixed(1) + "px");
    }

    function frame(now) {
      raf = 0;
      if (!enabled || doc.hidden) return;
      var dt = Math.min(100, now - (lastT || now)); lastT = now;
      target = scrollP();
      if (cur < 0 || reduce) cur = target;
      else {
        cur += (target - cur) * (1 - Math.exp(-dt / 240));
        if (Math.abs(target - cur) < 0.00025) cur = target;
      }
      var anim = animating(now), moving = cur !== target, sy = scrollY();
      var fading = load.some(function (v, i) { return loadT[i] && v < 1; });
      var key = cur.toFixed(5) + "|" + sy + "|" + Wpx + "x" + Hpx;
      var need = dirty || moving || fading || key !== lastKey || (anim && now - lastDraw >= 32); // idle animation capped near 30 fps
      if (need && have) {
        draw(cur, now, sy);
        lastKey = key; dirty = false;
        if (moving && lastDraw && now - lastDraw < 60) { // adaptive resolution if the GPU can't keep up while scrolling
          var gap = now - lastDraw;
          if (gap > 26) { fastN = 0; if (++slowN > 40 && QUALITY > 0.6) { QUALITY = QUALITY > 0.8 ? 0.75 : 0.6; slowN = 0; resize(); } }
          else if (gap < 18) { slowN = Math.max(0, slowN - 1); }
        }
        lastDraw = now;
        if (!ready) { ready = true; wrap.classList.add("is-ready"); }
      }
      if (moving || fading || anim || dirty) kick();
    }
    function kick() { if (!raf && enabled) raf = W.requestAnimationFrame(frame); }
    function activity() { lastActive = performance.now(); kick(); }

    W.addEventListener("scroll", activity, { passive: true });
    W.addEventListener("pointermove", function () { if (performance.now() - lastActive > 2000) activity(); }, { passive: true });
    W.addEventListener("resize", resize);
    doc.addEventListener("visibilitychange", function () { if (!doc.hidden) { lastT = 0; dirty = true; activity(); } });
    if (mqReduce) {
      var onMq = function () { reduce = mqReduce.matches; dirty = true; kick(); };
      if (mqReduce.addEventListener) mqReduce.addEventListener("change", onMq); else if (mqReduce.addListener) mqReduce.addListener(onMq);
    }
    if (W.ResizeObserver) new ResizeObserver(measureSoon).observe(body);
    W.addEventListener("load", function () { measure(); dirty = true; kick(); setTimeout(measureSoon, 1600); setTimeout(measureSoon, 4000); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(measureSoon);
    cv.addEventListener("webglcontextlost", function (e) {
      e.preventDefault(); enabled = false;
      if (cv.parentNode) cv.parentNode.removeChild(cv);
      if (pin.parentNode) pin.parentNode.removeChild(pin);
      staticMode(wrap, tier);
    });

    api.refresh = function () { resize(); };
    api.setEnabled = function (on) {
      enabled = !!on; wrap.hidden = !enabled;
      if (enabled) { dirty = true; lastT = 0; activity(); } else if (raf) { W.cancelAnimationFrame(raf); raf = 0; }
    };
    // test / tuning hooks (harmless in production)
    api._layout = function () { return { foot: FOOT, yArrive: yArrive, maxScroll: maxScroll, tier: tier, dpr: DPR, have: have, file: FILE }; };
    api._render = function (p, time) { // draw a given progress synchronously; returns GPU-inclusive ms
      var t0 = performance.now();
      draw(p, time || performance.now(), scrollY());
      var px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return performance.now() - t0;
    };
    api._loaded = function () { return load.slice(); };
    api._internals = function () { return { U: U, mat: mat, renderer: renderer, T: T }; };

    resize();
    next(0);
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
