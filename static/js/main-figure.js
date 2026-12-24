/* Main figure: X_t = (1 - t) noise + t reference, drawn as robots.
   Five moments of one sprint, 0.1 s apart, set 1 m from each other like the slots of the paper's figure. Each is a stack of see-through noisy poses that closes into the clean pose as
   t goes to 1. Frames and tone are those of figures/sprint_denoise_fig.py (denoise_v9_5slots), interpolated between its
   five levels. Each see-through pose keeps one random offset, whose size is 1 - t as in the equation, so every joint closes
   in on the clean pose at an even pace up to the end, without turning back. An illustration, not a sample of the model. */
(function () {
  "use strict";
  const $ = function (s) { return document.getElementById(s); };
  const cv = $("mf-canvas"), box = $("mf-stage"), slider = $("mf-t");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = function (x) { return Math.max(0, Math.min(1, x)); };
  let t = still ? 1 : 0, s = t, auto = !still;           // t: the slider; s: what is drawn, which eases after it
  function label() {
    slider.value = Math.round(t * 1000);
    slider.setAttribute("aria-valuetext", t.toFixed(2));
    $("mf-axis").parentNode.style.setProperty("--at", t);
  }
  slider.addEventListener("input", function () { t = slider.value / 1000; auto = false; label(); });
  label();

  const G1 = window.G1, T = window.THREE, F = window.FIGURE;
  let stage;
  try { stage = new G1.Stage(cv, { env: F.env, light: F.light, dist: 9.16, el: 12, height: 0.6, width: 6.4 }); }
  catch (e) { return; }                                  // no WebGL: the poster and the text still work

  /* ---------- the sprint, 50 frames per second ---------- */
  const clip = G1.i16(F.q), LAST = clip.length / 36 - 1;
  function at(frame, k) {
    const f = Math.max(0, Math.min(LAST, frame - F.first)), i = Math.min(LAST - 1, Math.floor(f)), u = f - i;
    return (clip[i * 36 + k] * (1 - u) + clip[(i + 1) * 36 + k] * u) / 5000;
  }

  /* ---------- the five levels of the script ---------- */
  const LEVEL = {
    // opacity of the stack, shared equally by its poses: below the script's 0.6, 0.615, 0.63, 0.777, because here each
    // pose is laid over the others in full, and set so that the mean tone at each level equals the script's picture
    solid: [0.47, 0.51, 0.52, 0.72, 1]
  };
  const GHOSTS = 14, left = function (y) { return GHOSTS * Math.pow(1 - clamp(y), 0.75); };   // see-through poses at t
  const JOINT = 0.6, MOVE = 0.03, TURN = 0.06;           // spread at t = 0: joints in rad, pelvis in m and rad
  const spread = function (y) { return 1 - clamp(y); };
  function level(n, y) {
    const f = clamp(y) * 4, i = Math.min(3, Math.floor(f)), u = f - i;
    return LEVEL[n][i] * (1 - u) + LEVEL[n][i + 1] * u;
  }
  const paint = function () {                            // colours of the robot model; roughness 1, metalness 0
    return [0xb2b2b2, 0x333333].map(function (c) { return new T.MeshStandardMaterial({ color: c, transparent: true }); });
  };
  let seed = 11;
  const rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = function () { return Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(rnd() * 6.2832); };
  const e = new T.Vector3(), dq = new T.Quaternion(), rq = new T.Quaternion();

  const keys = F.frames.map(function (frame, n) {
    const key = { frame: frame, x: n - 2, main: new G1.Robot(paint(), GHOSTS + 1), ghosts: [] };
    key.main.parts.forEach(function (p) { p.castShadow = true; });
    stage.scene.add(key.main.group);
    for (let i = 1; i <= GHOSTS; i++) {
      const g = new G1.Robot(paint(), GHOSTS + 1 - i);   // the last to go lies nearest to the clean pose
      g.noise = [];
      for (let k = 0; k < 35; k++) g.noise.push(gauss());
      stage.scene.add(g.group);
      key.ghosts.push(g);
    }
    return key;
  });
  function fade(robot, a) {
    robot.group.visible = a > 0.002;
    robot.materials.forEach(function (m) { m.opacity = a; });
  }
  function place(key) {
    if (key.off) { fade(key.main, 0); key.ghosts.forEach(function (g) { fade(g, 0); }); return; }
    const y = key.t === undefined ? s : key.t;
    const n = left(y), each = level("solid", y) / (n + 1), size = spread(y);
    const m = key.main, f = key.frame;
    for (let k = 0; k < 36; k++) m.q[k] = at(f, k);
    m.q[0] = key.x;
    const near = Math.pow(clamp((y - 0.75) * 4), 2);     // the clean pose fills in before the last of the others is gone
    m.pose(); fade(m, each + (1 - each) * near);
    key.ghosts.forEach(function (g, i) {
      fade(g, each * clamp(n - i));
      if (!g.group.visible) return;
      const q = g.q, z = g.noise;
      for (let k = 0; k < 7; k++) q[k] = m.q[k] + (k < 3 ? z[29 + k] * MOVE * size : 0);
      e.set(z[32], z[33], z[34]).multiplyScalar(TURN * size);
      const a = e.length();
      if (a > 1e-6) {
        dq.setFromAxisAngle(e.divideScalar(a), a).multiply(rq.set(q[4], q[5], q[6], q[3]));
        q[3] = dq.w; q[4] = dq.x; q[5] = dq.y; q[6] = dq.z;
      }
      for (let k = 0; k < 29; k++) {
        q[7 + k] = Math.max(F.lim[k][0], Math.min(F.lim[k][1], m.q[7 + k] + z[k] * JOINT * size));
      }
      g.pose();
    });
  }
  function draw() { keys.forEach(place); stage.render(); }

  /* ---------- run: draws only while something changes ---------- */
  const WAIT = 0.1;                                      // s
  let clock = 0, last = 0, visible = true, seen = false, raf = 0;
  function tick(now) {
    raf = 0;
    const passed = Math.min(0.25, (now - last) / 1000 || 0), dt = Math.min(0.05, passed);
    last = now;
    if (auto) {                                          // once: 3.8 s up to 1, unless the slider is touched
      clock += passed;
      const x = clamp((clock - WAIT) / 3.8);
      t = x + x * x - x * x * x;                         // moves at full pace at once and slows down only at the end
      auto = x < 1;
      label();
    }
    const from = s;
    s += (t - s) * (1 - Math.exp(-dt * 14));
    if (Math.abs(t - s) < 0.0005) s = t;
    if (s !== from) draw();
    run();
  }
  function run() { if (!raf && visible && (auto && seen || s !== t)) raf = requestAnimationFrame(tick); }
  slider.addEventListener("input", function () {
    if (still) { s = t; draw(); } else if (!raf) { last = performance.now(); run(); }
  });
  new IntersectionObserver(function (o) {
    const e = o[o.length - 1];
    visible = e.isIntersecting;
    if (!raf) last = performance.now();
    run();
  }, { threshold: 0 }).observe(cv);
  new IntersectionObserver(function (o) {                // the opening sweep starts when half of the drawing is on screen
    if (seen || !o[o.length - 1].isIntersecting) return;
    seen = true; last = performance.now(); run();
  }, { threshold: 0.5 }).observe(cv);
  function fit() {                                       // five poses on a wide screen, the last four on a phone
    const wide = cv.clientWidth > 700;
    keys.forEach(function (k, i) { k.off = !wide && i === 0; k.x = i - (wide ? 2 : 2.5); });
    stage.opt.width = wide ? Math.max(6.4, 2 * cv.clientWidth / cv.clientHeight) : 4.6;
    stage.resize(); draw();
  }
  new ResizeObserver(fit).observe(cv);
  fit();
  box.classList.add("is-live");
  // for tests
  window.mainFigure = { stage: stage, keys: keys, draw: draw, state: function () { return { t: t, s: s, auto: auto }; },
    set: function (to) { auto = visible = false; t = s = to; label(); draw(); } };
  run();
})();
