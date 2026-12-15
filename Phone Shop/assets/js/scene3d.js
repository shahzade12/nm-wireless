/* ==========================================================================
   NM Wireless — 3D hero scene (Three.js r128, classic script)
   Mount: <div class="hero-stage" data-scene="phone"><canvas></canvas>
            <div class="phone-fallback">…</div></div>
   Falls back to the CSS phone when WebGL / Three.js is unavailable.
   ========================================================================== */
(function () {
  "use strict";

  var stages = Array.prototype.slice.call(document.querySelectorAll('[data-scene="phone"]'));
  if (!stages.length) return;

  function webglOK() {
    try {
      var c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (e) { return false; }
  }
  if (!window.THREE || !webglOK()) {
    stages.forEach(function (s) { s.classList.add("no-webgl"); });
    return;
  }

  var THREE = window.THREE;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isSmall = window.matchMedia("(max-width: 760px)").matches;

  stages.forEach(function (stage) {
    try { mount(stage); } catch (err) {
      if (window.console) console.warn("3D scene disabled:", err);
      stage.classList.add("no-webgl");
    }
  });

  function roundedRectShape(w, h, r) {
    var s = new THREE.Shape();
    var x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r);
    s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h);
    s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r);
    s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }

  // ShapeGeometry has raw-coordinate UVs; normalise them to 0..1 for textures.
  function planarUV(geo, w, h) {
    var pos = geo.attributes.position, uv = geo.attributes.uv;
    for (var i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    uv.needsUpdate = true;
  }

  function mount(stage) {
    var canvas = stage.querySelector("canvas");
    if (!canvas) { canvas = document.createElement("canvas"); stage.appendChild(canvas); }
    canvas.setAttribute("aria-hidden", "true");

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    function pixelRatio() { return Math.min(window.devicePixelRatio || 1, isSmall ? 2 : 2.5); }
    renderer.setPixelRatio(pixelRatio());
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0, 16);

    /* Environment map built from a tiny procedural studio (for metal reflections) */
    var pmrem = new THREE.PMREMGenerator(renderer);
    var envScene = new THREE.Scene();
    var envSphere = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0a0814, side: THREE.BackSide }));
    envScene.add(envSphere);
    [
      { c: 0x8a8a9a, p: [0, 10, 6], s: [14, 2, 8] },
      { c: 0x9b6bff, p: [-12, 2, 4], s: [2, 14, 10] },
      { c: 0x22d3ee, p: [12, -2, 2], s: [2, 12, 10] },
      { c: 0xf472b6, p: [0, -10, -4], s: [12, 2, 8] }
    ].forEach(function (l) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(l.s[0], l.s[1], l.s[2]), new THREE.MeshBasicMaterial({ color: l.c }));
      m.position.set(l.p[0], l.p[1], l.p[2]);
      envScene.add(m);
    });
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;

    /* Lights */
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    var key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(5, 6, 8); scene.add(key);
    var violet = new THREE.PointLight(0x9b6bff, 2.2, 40); violet.position.set(-6, 3, 5); scene.add(violet);
    var cyan = new THREE.PointLight(0x22d3ee, 1.6, 40); cyan.position.set(6, -4, 4); scene.add(cyan);

    /* ---------------- Phone ---------------- */
    var W = 3.1, H = 6.4, D = 0.34, R = 0.52;
    var phone = new THREE.Group();
    var rig = new THREE.Group(); // receives parallax/scroll; phone receives spin
    rig.add(phone);
    scene.add(rig);

    var bodyGeo = new THREE.ExtrudeGeometry(roundedRectShape(W, H, R), { depth: D, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 8, curveSegments: 32 });
    bodyGeo.center();
    var bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x2a2140, metalness: 0.9, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.3 });
    phone.add(new THREE.Mesh(bodyGeo, bodyMat));
    var front = D / 2 + 0.072;

    // Screen (animated canvas texture)
    var SW = W - 0.2, SH = H - 0.2;
    var scr = document.createElement("canvas");
    // Drawn in 512-wide logical units, rendered at 2x on desktop for a crisp, high-res screen
    var SCR_W = 512, SCR_H = Math.round(512 * SH / SW), SCR_S = isSmall ? 1.5 : 2;
    scr.width = Math.round(SCR_W * SCR_S); scr.height = Math.round(SCR_H * SCR_S);
    var ctx = scr.getContext("2d");
    var screenTex = new THREE.CanvasTexture(scr);
    screenTex.encoding = THREE.sRGBEncoding;
    screenTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    var screenGeo = new THREE.ShapeGeometry(roundedRectShape(SW, SH, R - 0.08), 24);
    planarUV(screenGeo, SW, SH);
    var screen = new THREE.Mesh(screenGeo, new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
    screen.position.z = front + 0.002;
    phone.add(screen);

    // Glass layer (reflections)
    var glass = new THREE.Mesh(
      new THREE.ShapeGeometry(roundedRectShape(W - 0.04, H - 0.04, R), 24),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.08, clearcoat: 1, envMapIntensity: 2.2 })
    );
    glass.position.z = front + 0.006;
    phone.add(glass);

    // Back panel (frosted glass) + logo ring
    var back = new THREE.Mesh(
      new THREE.ShapeGeometry(roundedRectShape(W - 0.06, H - 0.06, R), 24),
      new THREE.MeshPhysicalMaterial({ color: 0x2b1d4d, metalness: 0.55, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.4, envMapIntensity: 0.55 })
    );
    back.position.z = -front - 0.002;
    back.rotation.y = Math.PI;
    phone.add(back);

    var logo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 16, 64), new THREE.MeshPhysicalMaterial({ color: 0xc4a1ff, metalness: 1, roughness: 0.15, emissive: 0x5b21b6, emissiveIntensity: 0.6 }));
    logo.position.set(0, -0.3, -front - 0.03);
    phone.add(logo);

    // Camera bump with three lenses
    var bump = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedRectShape(1.38, 1.38, 0.34), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 16 }),
      new THREE.MeshPhysicalMaterial({ color: 0x241b3a, metalness: 0.8, roughness: 0.3, clearcoat: 1 })
    );
    bump.position.set(W / 2 - 0.95, H / 2 - 0.95, -front - 0.12);
    phone.add(bump);
    var lensRing = new THREE.MeshPhysicalMaterial({ color: 0x9aa0b5, metalness: 1, roughness: 0.2 });
    var lensGlass = new THREE.MeshPhysicalMaterial({ color: 0x05050c, metalness: 0.2, roughness: 0.05, clearcoat: 1, envMapIntensity: 2.5 });
    [[-0.3, 0.3], [-0.3, -0.3], [0.32, 0]].forEach(function (p) {
      var ring = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 40), lensRing);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(bump.position.x + p[0], bump.position.y + p[1], -front - 0.2);
      phone.add(ring);
      var lens = new THREE.Mesh(new THREE.CircleGeometry(0.18, 40), lensGlass);
      lens.position.set(ring.position.x, ring.position.y, -front - 0.255);
      lens.rotation.y = Math.PI;
      phone.add(lens);
    });

    // Side buttons
    var btnMat = new THREE.MeshPhysicalMaterial({ color: 0x3a2d5c, metalness: 0.95, roughness: 0.25 });
    [[W / 2 + 0.08, 1.1, 0.9], [-W / 2 - 0.08, 1.5, 0.5], [-W / 2 - 0.08, 0.75, 0.5]].forEach(function (b) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(0.06, b[2], 0.16), btnMat);
      m.position.set(b[0], b[1], 0);
      phone.add(m);
    });

    /* ---------------- Orbit rings + particles + floating parts ---------------- */
    var ringGroup = new THREE.Group();
    scene.add(ringGroup);
    var ring1 = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.012, 8, 200), new THREE.MeshBasicMaterial({ color: 0xb87fff, transparent: true, opacity: 0.55 }));
    ring1.rotation.set(Math.PI / 2.4, 0.2, 0);
    var ring2 = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.008, 8, 200), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.35 }));
    ring2.rotation.set(Math.PI / 1.9, -0.4, 0.3);
    ringGroup.add(ring1, ring2);
    // Satellites riding the rings
    var satMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var sat1 = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 16), satMat);
    var sat2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 16), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    ring1.add(sat1); ring2.add(sat2);

    var count = isSmall ? 260 : 620;
    var pGeo = new THREE.BufferGeometry();
    var pPos = new Float32Array(count * 3);
    var pCol = new Float32Array(count * 3);
    var cA = new THREE.Color(0xb87fff), cB = new THREE.Color(0x22d3ee), tmp = new THREE.Color();
    for (var i = 0; i < count; i++) {
      var rad = 5 + Math.random() * 7;
      var th = Math.random() * Math.PI * 2;
      var ph = Math.acos(2 * Math.random() - 1);
      pPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
      pPos[i * 3 + 1] = rad * Math.sin(ph) * Math.sin(th) * 0.7;
      pPos[i * 3 + 2] = rad * Math.cos(ph) - 3;
      tmp.copy(cA).lerp(cB, Math.random());
      pCol[i * 3] = tmp.r; pCol[i * 3 + 1] = tmp.g; pCol[i * 3 + 2] = tmp.b;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
    var dot = document.createElement("canvas"); dot.width = dot.height = 64;
    var dctx = dot.getContext("2d");
    var grd = dctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.3, "rgba(255,255,255,.6)"); grd.addColorStop(1, "rgba(255,255,255,0)");
    dctx.fillStyle = grd; dctx.fillRect(0, 0, 64, 64);
    var particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
    scene.add(particles);

    // Floating "repair parts": screws, chips, gems
    var bits = [];
    var bitDefs = [
      { g: new THREE.OctahedronGeometry(0.26), c: 0xb87fff, p: [-3.6, 2.4, 1] },
      { g: new THREE.TorusGeometry(0.2, 0.07, 12, 32), c: 0x22d3ee, p: [3.5, 2.8, 0.5] },
      { g: new THREE.BoxGeometry(0.42, 0.42, 0.08), c: 0x6d28d9, p: [3.2, -2.6, 1.2] },
      { g: new THREE.IcosahedronGeometry(0.22), c: 0xf472b6, p: [-3.3, -2.9, 0.4] },
      { g: new THREE.CylinderGeometry(0.1, 0.1, 0.5, 6), c: 0xc4a1ff, p: [-1.8, 3.9, -1] }
    ];
    if (!isSmall) bitDefs.forEach(function (b, k) {
      var m = new THREE.Mesh(b.g, new THREE.MeshPhysicalMaterial({ color: b.c, metalness: 0.7, roughness: 0.2, clearcoat: 1, emissive: b.c, emissiveIntensity: 0.15, flatShading: true }));
      m.position.set(b.p[0], b.p[1], b.p[2]);
      m.userData = { base: m.position.clone(), speed: 0.6 + k * 0.17, phase: k * 1.3 };
      scene.add(m);
      bits.push(m);
    });

    /* ---------------- Screen UI (redrawn only when its content changes) ---------------- */
    var checks = ["Display", "Battery", "Charging port", "Cameras", "Speakers"];
    function rr(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    var screenKey = -1;
    function drawScreen(t, force) {
      var w = SCR_W, h = SCR_H;
      var cycle = 7.5, p = (t % cycle) / cycle; // 0..1 diagnostic cycle
      var key = Math.round(Math.min(1, p / 0.78) * 100); // the percentage drives everything on screen
      if (key === screenKey && !force) return; // nothing visible changed: skip the canvas draw and GPU upload
      screenKey = key;
      ctx.setTransform(SCR_S, 0, 0, SCR_S, 0, 0);
      // background
      var bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#1b0f3a"); bg.addColorStop(0.55, "#0b0820"); bg.addColorStop(1, "#04040b");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      var glow = ctx.createRadialGradient(w / 2, h * 0.32, 10, w / 2, h * 0.32, w * 0.75);
      glow.addColorStop(0, "rgba(139,92,246,.55)"); glow.addColorStop(1, "rgba(139,92,246,0)");
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
      // status bar + island
      ctx.fillStyle = "#fff"; ctx.font = "600 26px Inter, system-ui, sans-serif"; ctx.textBaseline = "middle";
      ctx.fillText("9:41", 40, 52);
      ctx.fillStyle = "#000"; rr(w / 2 - 80, 30, 160, 46, 23); ctx.fill();
      ctx.fillStyle = "#fff"; rr(w - 96, 42, 48, 22, 6); ctx.globalAlpha = .9; ctx.fill(); ctx.globalAlpha = 1;
      // title
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.font = "600 22px Inter, system-ui, sans-serif";
      ctx.fillText("NM WIRELESS", w / 2, 140);
      // progress ring
      var cx = w / 2, cy = h * 0.33, rad = 120;
      var prog = Math.min(1, p / 0.78);
      ctx.lineWidth = 16; ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(255,255,255,.08)";
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      var rg = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
      rg.addColorStop(0, "#c4a1ff"); rg.addColorStop(0.5, "#8b5cf6"); rg.addColorStop(1, "#22d3ee");
      ctx.strokeStyle = rg;
      ctx.beginPath(); ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "700 76px 'Space Grotesk', Inter, sans-serif";
      ctx.fillText(Math.round(prog * 100) + "%", cx, cy - 6);
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.font = "500 22px Inter, sans-serif";
      ctx.fillText(prog < 1 ? "Running diagnostics" : "Repair complete", cx, cy + 52);
      // checklist
      ctx.textAlign = "left";
      var top = h * 0.55;
      checks.forEach(function (label, k) {
        var y = top + k * 74;
        var done = prog > (k + 1) / (checks.length + 0.4);
        ctx.fillStyle = "rgba(255,255,255,.05)"; rr(40, y - 30, w - 80, 60, 16); ctx.fill();
        ctx.fillStyle = done ? "#34d399" : "rgba(255,255,255,.18)";
        ctx.beginPath(); ctx.arc(78, y, 15, 0, Math.PI * 2); ctx.fill();
        if (done) {
          ctx.strokeStyle = "#04130d"; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(70, y); ctx.lineTo(76, y + 6); ctx.lineTo(87, y - 6); ctx.stroke();
        }
        ctx.fillStyle = done ? "#fff" : "rgba(255,255,255,.5)"; ctx.font = "500 24px Inter, sans-serif";
        ctx.fillText(label, 110, y + 1);
        ctx.textAlign = "right"; ctx.fillStyle = done ? "#34d399" : "rgba(255,255,255,.35)"; ctx.font = "600 20px Inter, sans-serif";
        ctx.fillText(done ? "OK" : "…", w - 64, y + 1); ctx.textAlign = "left";
      });
      // bottom pill
      ctx.textAlign = "center";
      var by = h - 120;
      var pill = ctx.createLinearGradient(60, 0, w - 60, 0);
      pill.addColorStop(0, "#9b6bff"); pill.addColorStop(1, "#0ea5c6");
      ctx.fillStyle = prog >= 1 ? pill : "rgba(255,255,255,.08)"; rr(60, by - 34, w - 120, 68, 34); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "600 24px Inter, sans-serif";
      ctx.fillText(prog >= 1 ? "Ready for pickup ✓" : "Fixing it right…", w / 2, by + 1);
      ctx.fillStyle = "rgba(255,255,255,.35)"; rr(w / 2 - 70, h - 34, 140, 8, 4); ctx.fill();
      screenTex.needsUpdate = true;
    }

    /* ---------------- Interaction ---------------- */
    var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    var drag = { on: false, lastX: 0, vel: 0, spin: 0 };
    var scrollP = 0;

    function onPointerMove(e) {
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
      if (drag.on) {
        var dx = e.clientX - drag.lastX;
        drag.lastX = e.clientX;
        drag.vel = dx * 0.012;
        drag.spin += drag.vel;
      }
    }
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.style.touchAction = "pan-y";
    canvas.style.cursor = "grab";
    function endDrag() { drag.on = false; canvas.style.cursor = "grab"; }
    canvas.addEventListener("pointerdown", function (e) {
      drag.on = true; drag.lastX = e.clientX; canvas.style.cursor = "grabbing";
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
    });
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("lostpointercapture", endDrag);
    window.addEventListener("blur", endDrag);
    window.addEventListener("scroll", function () {
      var r = stage.getBoundingClientRect();
      scrollP = Math.max(0, Math.min(1, -r.top / Math.max(1, r.height)));
    }, { passive: true });

    /* ---------------- Resize / visibility ---------------- */
    function resize() {
      var w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(pixelRatio());
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // keep the phone comfortably framed on narrow stages
      camera.position.z = w / h < 0.8 ? 19 : 16;
      camera.updateProjectionMatrix();
      if (reduceMotion && stillReady && !contextLost) renderer.render(scene, camera);
    }
    var stillReady = false, contextLost = false;
    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(stage);
    else window.addEventListener("resize", resize);
    resize();

    var visible = true;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; if (visible) start(); }, { threshold: 0 }).observe(stage);
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) start(); });

    /* ---------------- Loop ---------------- */
    var clock = new THREE.Clock();
    var running = false;
    var intro = 0;
    var introStart = -1;
    var lastDraw = -1;

    function frame() {
      if (!visible || document.hidden || contextLost) { running = false; return; }
      requestAnimationFrame(frame);
      var t = clock.getElapsedTime();
      if (introStart < 0) introStart = t;
      intro = Math.min(1, (t - introStart) / 1.6);
      var e = 1 - Math.pow(1 - intro, 3);

      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;
      if (!drag.on) { drag.vel *= 0.94; drag.spin += drag.vel; }

      // Phone choreography
      phone.rotation.y = -0.32 + Math.sin(t * 0.45) * 0.34 + drag.spin + scrollP * Math.PI * 1.1 + (1 - e) * -2.2;
      phone.rotation.x = 0.08 + Math.sin(t * 0.6) * 0.05;
      phone.rotation.z = Math.sin(t * 0.35) * 0.04;
      phone.position.y = Math.sin(t * 1.1) * 0.16 + (1 - e) * -3;
      rig.rotation.y = mouse.x * 0.35;
      rig.rotation.x = mouse.y * 0.18;
      rig.position.y = scrollP * 1.8;
      rig.scale.setScalar(0.8 + e * 0.2 - scrollP * 0.12);

      ringGroup.rotation.y = t * 0.12 + mouse.x * 0.2;
      ringGroup.rotation.x = mouse.y * 0.1;
      ring1.rotation.z = t * 0.25;
      ring2.rotation.z = -t * 0.18;
      sat1.position.set(Math.cos(t * 0.9) * 4.6, Math.sin(t * 0.9) * 4.6, 0);
      sat2.position.set(Math.cos(-t * 0.6 + 2) * 5.4, Math.sin(-t * 0.6 + 2) * 5.4, 0);
      particles.rotation.y = t * 0.03;
      particles.rotation.x = Math.sin(t * 0.1) * 0.05;
      bits.forEach(function (b) {
        var u = b.userData;
        b.position.y = u.base.y + Math.sin(t * u.speed + u.phase) * 0.3;
        b.position.x = u.base.x + mouse.x * 0.4 * (u.speed - 0.5);
        b.rotation.x = t * u.speed * 0.8;
        b.rotation.y = t * u.speed * 0.6;
      });
      violet.position.x = -6 + Math.sin(t * 0.5) * 2;
      cyan.position.y = -4 + Math.cos(t * 0.4) * 2;

      if (t - lastDraw > 1 / 30) { drawScreen(t); lastDraw = t; } // checked at most 30x/s, uploaded only on change
      renderer.render(scene, camera);
    }
    function start() {
      if (running || reduceMotion) return;
      running = true;
      requestAnimationFrame(frame);
    }

    function renderStill() {
      phone.rotation.set(0.06, -0.35, 0);
      drawScreen(6.5, true);
      renderer.render(scene, camera);
    }
    // GPU reset / driver hiccup: stop drawing, then rebuild the screen texture once three.js restores the context.
    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); contextLost = true; running = false; }, false);
    canvas.addEventListener("webglcontextrestored", function () {
      contextLost = false; screenKey = -1; screenTex.needsUpdate = true;
      if (reduceMotion) renderStill(); else start();
    }, false);
    // Canvas text uses the web fonts: redraw the screen once they have loaded.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () {
      screenKey = -1;
      if (reduceMotion && !contextLost) renderStill();
    });

    if (reduceMotion) {
      // One still, composed frame (re-rendered on resize via resize()).
      renderStill();
      stillReady = true;
    } else {
      start();
    }
    stage.classList.add("is-3d-ready");
  }
})();
