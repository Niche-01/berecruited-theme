/* ==========================================================================
   Be Recruited - hero scene.

   A steel structure drawn as a live blueprint: ink lines on paper, receding
   into the page, with a weld arc travelling the frames and sparks showering
   off it. Light theme, so the arc is brick and gold ink rather than a glow.

   Built from Three.js primitives: no model licence to clear, every part is
   tuneable from theme settings.

   Loads only when motion is allowed, Three.js is present, the hero is on
   screen, and the connection is not hinting save-data. Never blocks LCP.
   ========================================================================== */
(function () {
  'use strict';

  var canvas = document.querySelector('[data-hero-canvas]');
  if (!canvas || !window.THREE) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (navigator.connection && navigator.connection.saveData) return;

  var THREE = window.THREE;
  var host = canvas.parentElement;
  var DENSITY = parseFloat(canvas.dataset.density || '80') / 100;
  var MOBILE = window.matchMedia('(max-width: 767px)').matches;

  var PAPER = 0xf7f8f5;
  var INK = 0x9aa79b;      // drafting line
  var INK_SOFT = 0xc3ccbf; // secondary line
  var BRICK = 0x881a1a;
  var GOLD = 0xb8952a;

  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !MOBILE, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOBILE ? 1.5 : 2));

  var scene = new THREE.Scene();
  // fog to paper, so the run dissolves into the page instead of ending
  scene.fog = new THREE.Fog(PAPER, 18, 86);

  var camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  var CAM = { x: 2.2, y: 2.6, z: 14 };
  camera.position.set(CAM.x, CAM.y, CAM.z);

  var world = new THREE.Group();
  scene.add(world);

  /* ---- a soft round sprite, so points read as marks and not as squares ---- */
  function dot(inner, mid) {
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, inner);
    g.addColorStop(0.4, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  var sparkTex = dot('rgba(136,26,26,1)', 'rgba(184,149,42,0.8)');
  var arcTex = dot('rgba(136,26,26,1)', 'rgba(184,149,42,0.9)');

  /* ---- the deck grid: the drawing's ground plane ---- */
  var RUN = 160;
  var deck = new THREE.GridHelper(RUN, 48, INK, INK_SOFT);
  deck.material.transparent = true;
  deck.material.opacity = 0.5;
  deck.position.set(0, -3.6, -RUN / 2 + 14);
  world.add(deck);

  /* ---- portal frames: two columns, a header beam, knee braces ---- */
  var steel = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.95 });
  var BAYS = Math.max(8, Math.round(18 * DENSITY));
  var SPACING = 6.2;
  var frames = [];

  function portal(z) {
    var w = 6.4, h = 7.2, foot = -3.6;
    var p = [];
    p.push(new THREE.Vector3(-w, foot, 0), new THREE.Vector3(-w, foot + h, 0));
    p.push(new THREE.Vector3(w, foot, 0), new THREE.Vector3(w, foot + h, 0));
    p.push(new THREE.Vector3(-w, foot + h, 0), new THREE.Vector3(w, foot + h, 0));
    p.push(new THREE.Vector3(-w, foot + h * 0.52, 0), new THREE.Vector3(w, foot + h * 0.52, 0));
    p.push(new THREE.Vector3(-w, foot + h * 0.78, 0), new THREE.Vector3(-w + 1.5, foot + h, 0));
    p.push(new THREE.Vector3(w, foot + h * 0.78, 0), new THREE.Vector3(w - 1.5, foot + h, 0));
    var g = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), steel);
    g.position.z = z;
    return g;
  }
  for (var i = 0; i < BAYS; i++) {
    var f = portal(-i * SPACING + 6);
    world.add(f);
    frames.push(f);
  }

  /* ---- stringers tying the frames into one structure ---- */
  var soft = new THREE.LineBasicMaterial({ color: INK_SOFT, transparent: true, opacity: 0.85 });
  var sp = [];
  [[-6.4, 3.6], [6.4, 3.6], [-6.4, 0.14], [6.4, 0.14]].forEach(function (c) {
    sp.push(new THREE.Vector3(c[0], c[1], 8), new THREE.Vector3(c[0], c[1], -BAYS * SPACING));
  });
  world.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(sp), soft));

  /* ---- the arc: the one hot mark on the drawing ---- */
  var arcGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]);
  var arcMat = new THREE.PointsMaterial({ map: arcTex, size: 2.4, transparent: true, depthWrite: false, sizeAttenuation: true });
  var arc = new THREE.Points(arcGeo, arcMat);
  world.add(arc);

  var haloMat = new THREE.PointsMaterial({
    map: arcTex, color: GOLD, size: 9, transparent: true, opacity: 0.18,
    depthWrite: false, sizeAttenuation: true,
  });
  var halo = new THREE.Points(arcGeo.clone(), haloMat);
  world.add(halo);

  /* ---- sparks ---- */
  var SPARKS = Math.round((MOBILE ? 220 : 900) * DENSITY);
  var sPos = new Float32Array(SPARKS * 3);
  var sVel = new Float32Array(SPARKS * 3);
  var sLife = new Float32Array(SPARKS);
  for (var z0 = 0; z0 < SPARKS; z0++) sPos[z0 * 3 + 1] = 9999;
  var sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  world.add(new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    map: sparkTex, size: MOBILE ? 0.3 : 0.22, transparent: true, opacity: 0.85,
    depthWrite: false, sizeAttenuation: true,
  })));

  function emit(k, x, y, z) {
    sPos[k * 3] = x; sPos[k * 3 + 1] = y; sPos[k * 3 + 2] = z;
    var a = Math.random() * Math.PI * 2;
    var v = 0.05 + Math.random() * 0.13;
    sVel[k * 3] = Math.cos(a) * v;
    sVel[k * 3 + 1] = Math.random() * 0.1 + 0.02;
    sVel[k * 3 + 2] = Math.sin(a) * v * 0.6;
    sLife[k] = 1;
  }

  /* ---- interaction ---- */
  var ptr = { x: 0, y: 0 }, eased = { x: 0, y: 0 }, scrollT = 0;
  if (!window.matchMedia('(pointer: coarse)').matches) {
    window.addEventListener('pointermove', function (e) {
      ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
      ptr.y = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }
  var queued = false;
  window.addEventListener('scroll', function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      scrollT = Math.min(Math.max(window.scrollY / (host.offsetHeight || 1), 0), 1);
      queued = false;
    });
  }, { passive: true });

  function resize() {
    var w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  var ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  /* ---- loop, paused offscreen and when the tab is hidden ---- */
  var onScreen = true, awake = true, raf = 0, t = 0, cursor = 0;

  function tick() {
    raf = requestAnimationFrame(tick);
    if (!onScreen || !awake) return;
    t += 0.016;

    eased.x += (ptr.x - eased.x) * 0.045;
    eased.y += (ptr.y - eased.y) * 0.045;

    // the welder works a column, then runs the beam: a real weld sequence
    var cycle = (t * 0.2) % 1;
    var ax, ay;
    if (cycle < 0.5) { ax = -4.4; ay = -2.4 + (cycle / 0.5) * 5.6; }
    else { ax = -4.4 + ((cycle - 0.5) / 0.5) * 8.8; ay = 3.2; }
    var az = -2 - ((t * 1.5) % (BAYS * SPACING));
    arc.position.set(ax, ay, az);
    halo.position.set(ax, ay, az);

    var flick = 0.5 + Math.abs(Math.sin(t * 23)) * 0.5;
    arcMat.size = 1.5 + flick * 1.7;
    haloMat.opacity = 0.1 + flick * 0.14;

    var born = MOBILE ? 2 : 5;
    for (var n = 0; n < born; n++) { emit(cursor, ax, ay, az); cursor = (cursor + 1) % SPARKS; }
    for (var k = 0; k < SPARKS; k++) {
      if (sLife[k] <= 0) continue;
      sLife[k] -= 0.0115;
      sVel[k * 3 + 1] -= 0.0036;
      sPos[k * 3] += sVel[k * 3];
      sPos[k * 3 + 1] += sVel[k * 3 + 1];
      sPos[k * 3 + 2] += sVel[k * 3 + 2];
      if (sPos[k * 3 + 1] < -3.5) { sVel[k * 3 + 1] *= -0.28; sPos[k * 3 + 1] = -3.5; }
      if (sLife[k] <= 0) sPos[k * 3 + 1] = 9999;
    }
    sparkGeo.attributes.position.needsUpdate = true;

    frames.forEach(function (fr) {
      fr.position.z += 0.03;
      if (fr.position.z > 8) fr.position.z -= BAYS * SPACING;
    });

    world.rotation.y = -0.07 + eased.x * 0.055;
    camera.position.x = CAM.x + eased.x * 1.4;
    camera.position.y = CAM.y - eased.y * 0.9 - scrollT * 2.2;
    camera.position.z = CAM.z - scrollT * 6;
    camera.lookAt(-1.2, 0.6 - scrollT * 1.2, -18);

    renderer.render(scene, camera);
  }

  var io = new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; }, { rootMargin: '140px' });
  io.observe(host);
  document.addEventListener('visibilitychange', function () { awake = !document.hidden; });

  canvas.classList.add('is-live');
  raf = requestAnimationFrame(tick);

  window.addEventListener('pagehide', function () {
    cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); renderer.dispose();
  });
})();
