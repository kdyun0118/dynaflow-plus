/* Hero: flow-matching illustration. Particles follow X_t = (1 - t) * noise + t * motion.
   Robot frames come from the policy's unconditional rollouts, recolored (hero-data.js, hero_*.webp). */
(function () {
  "use strict";
  const cv = document.getElementById("hero-canvas");
  const data = window.HERO_MOTIONS;
  if (!cv || !data) return;
  const ctx = cv.getContext("2d");
  const slider = document.getElementById("hero-t");
  const out = document.getElementById("hero-t-out");
  const play = document.getElementById("hero-play");
  const tabs = Array.from(document.querySelectorAll("#hero-motion .seg-btn"));
  const names = tabs.map(function (b) { return b.dataset.motion; });
  const N = 1100, CELL = 480;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  names.forEach(function (n) {
    const m = data[n];
    const s = atob(m.pts);
    m.p = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) m.p[i] = s.charCodeAt(i);
    m.img = new Image();
    m.img.src = "static/images/hero_" + n + ".webp";
  });

  // fixed noise sample, one per particle
  const noise = new Float32Array(N * 2);
  for (let i = 0; i < N * 2; i += 2) {
    const r = Math.sqrt(-2 * Math.log(1 - Math.random())), a = Math.random() * 6.2832;
    noise[i] = r * Math.cos(a);
    noise[i + 1] = r * Math.sin(a);
  }

  let cur = "run", t = still ? 1 : 0, clock = 0, frame = 0, auto = !still, phase = 0, last = 0, visible = true, raf = 0;
  let W = 0, H = 0;
  function resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * d; cv.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    draw();
  }
  const mix = function (a, b, u) { return a + (b - a) * u; };
  const clamp = function (x) { return Math.max(0, Math.min(1, x)); };

  function sprite(m, f, x, y, s, alpha) {
    if (!m.img.complete || !m.img.naturalWidth || alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(m.img, (f % m.cols) * CELL, Math.floor(f / m.cols) * CELL, CELL, CELL, x, y, s, s);
  }
  function draw() {
    const m = data[cur], f = Math.floor(frame) % m.frames;
    const s = H * 1.02, gap = Math.min(s * 0.36, W * 0.2);
    const cx = W / 2 - (cur === "roll" || W < 700 ? 0 : gap * 0.8);  // leave room for the trail
    const x0 = cx - s / 2, y0 = H - s;
    ctx.clearRect(0, 0, W, H);

    // floor shadow
    const sh = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    sh.addColorStop(0, "rgba(16,60,58,.20)");
    sh.addColorStop(1, "rgba(16,60,58,0)");
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * t;
    ctx.translate(mix(W / 2, cx, t), H - s * 0.05);
    ctx.scale(mix(s * 0.6, s * 0.3, t), s * 0.045);
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, 6.2832); ctx.fill();
    ctx.restore();

    const solid = clamp((t - 0.8) / 0.2);
    // earlier poses trail behind the traveling motions
    if (cur !== "roll") {
      for (let k = 3; k >= 1; k--) {
        const g = f - k * 4;
        if (g >= 0) sprite(m, g, x0 + k * gap, y0, s, solid * [0, 0.34, 0.18, 0.08][k]);
      }
    }
    sprite(m, f, x0, y0, s, solid);

    const base = f * N * 2, k = 1 - t;
    const nx = Math.min(W * 0.17, s * 0.42), ny = s * 0.17;
    const size = mix(3, 2.2, t);
    ctx.globalAlpha = (1 - solid) * 0.85;
    if (solid < 1) {
      for (let c = 0; c < 4; c++) {
        const u = clamp(t * 0.8 + c * 0.09);
        ctx.fillStyle = "rgb(" + [mix(74, 20, u), mix(188, 98, u), mix(164, 98, u)].map(Math.round).join(",") + ")";
        for (let i = c; i < N; i += 4) {
          const px = x0 + (m.p[base + i * 2] / 255) * s, py = y0 + (m.p[base + i * 2 + 1] / 255) * s;
          const ex = W / 2 + noise[i * 2] * nx, ey = H * 0.52 + noise[i * 2 + 1] * ny;
          ctx.fillRect(ex * k + px * t, ey * k + py * t, size, size);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  function show() {
    slider.value = Math.round(t * 100);
    slider.style.setProperty("--fill", t * 100 + "%");
    out.textContent = t.toFixed(2);
  }
  function setMotion(n) {
    cur = n; frame = 0; clock = 0;
    tabs.forEach(function (b) {
      const on = b.dataset.motion === n;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", on);
    });
  }
  function setAuto(on) {
    auto = on;
    play.setAttribute("aria-label", on ? "Pause" : "Play");
    play.firstElementChild.className = "ti ti-player-" + (on ? "pause" : "play");
  }
  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const m = data[cur], len = m.frames / m.fps;
    if (auto) {
      clock += dt;
      const up = 2, hold = Math.max(2.4, len * (cur === "roll" ? 0.75 : 1)), down = 0.9;
      if (phase === 0) { t = clamp(clock / up); t = t * t * (3 - 2 * t); if (clock >= up) { phase = 1; clock = 0; } }
      else if (phase === 1) { t = 1; if (clock >= hold) { phase = 2; clock = 0; } }
      else { t = 1 - clamp(clock / down); if (clock >= down) { phase = 0; setMotion(names[(names.indexOf(cur) + 1) % names.length]); t = 0; } }
      show();
    }
    if (!still) {
      frame = (frame + dt * m.fps * (cur === "roll" ? 1 : 0.8)) % m.frames;
    }
    draw();
    run();
  }
  function run() { if (!raf && visible && !still) raf = requestAnimationFrame(tick); }

  slider.addEventListener("input", function () {
    setAuto(false);
    t = slider.value / 100;
    show(); draw();
  });
  play.addEventListener("click", function () {
    if (!auto) { phase = t > 0.98 ? 1 : 0; clock = phase ? 0 : t * 2; }
    setAuto(!auto);
  });
  tabs.forEach(function (b) {
    b.addEventListener("click", function () {
      setMotion(b.dataset.motion);
      if (auto) { phase = 0; t = 0; }
      show(); draw();
    });
    data[b.dataset.motion].img.onload = draw;
  });
  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; last = performance.now(); run(); }).observe(cv);
  new ResizeObserver(resize).observe(cv);
  if (still) play.hidden = true;
  show();
  run();
})();
