/* DynaFlow+ project page. No dependencies. */
(function () {
  "use strict";

  /* ======================================================================
     Video slots
     <div class="vslot" data-src="static/videos/x.mp4" data-label="..."></div>
     - Loads only when near the viewport, plays only while visible.
     - If the file is missing, shows a placeholder with the expected filename.
     - Slots sharing data-sync="name" are kept time-aligned.
     ====================================================================== */
  const slots = Array.from(document.querySelectorAll(".vslot"));
  const groups = {};

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function renderPlaceholder(slot) {
    const ph = slot._ph;
    ph.replaceChildren();
    const icon = el("i", "ti ti-movie");
    const file = el("code", null, slot.dataset.src.split("/").pop());
    ph.append(icon, file);
    if (slot.dataset.label) ph.append(el("span", null, slot.dataset.label));
  }

  function tryPlay(v) {
    const p = v.play();
    if (p && p.catch) p.catch(function () {});
  }

  function request(slot) {
    if (slot._requested) return;
    slot._requested = true;
    slot._v.src = slot.dataset.src;
    slot._v.load();
  }

  function setSrc(slot, src, label) {
    slot.dataset.src = src;
    if (label !== undefined) slot.dataset.label = label;
    slot.classList.remove("is-loaded", "is-missing");
    renderPlaceholder(slot);
    slot._requested = false;
    if (slot._inview) request(slot);
  }

  function syncLeader(name) {
    return groups[name].find(function (s) { return s.classList.contains("is-loaded"); });
  }

  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      const slot = e.target;
      slot._inview = e.isIntersecting;
      if (e.isIntersecting) {
        request(slot);
        if (slot.classList.contains("is-loaded")) tryPlay(slot._v);
      } else {
        slot._v.pause();
      }
    });
  }, { rootMargin: "250px 0px" });

  slots.forEach(function (slot) {
    const v = document.createElement("video");
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "none";
    v.setAttribute("muted", "");
    v.setAttribute("playsinline", "");
    if (slot.dataset.poster) v.poster = slot.dataset.poster;

    const ph = el("div", "vslot-ph");
    slot.append(v, ph);
    slot._v = v;
    slot._ph = ph;
    renderPlaceholder(slot);

    v.addEventListener("loadeddata", function () {
      slot.classList.add("is-loaded");
      slot.classList.remove("is-missing");
      const g = slot.dataset.sync;
      if (g) {
        const leader = syncLeader(g);
        if (leader && leader !== slot) v.currentTime = leader._v.currentTime % (v.duration || Infinity);
      }
      if (slot._inview) tryPlay(v);
    });
    v.addEventListener("error", function () {
      if (!v.getAttribute("src")) return;
      slot.classList.add("is-missing");
      slot.classList.remove("is-loaded");
    });

    if (slot.dataset.sync) {
      (groups[slot.dataset.sync] = groups[slot.dataset.sync] || []).push(slot);
      v.addEventListener("timeupdate", function () {
        const g = slot.dataset.sync;
        if (syncLeader(g) !== slot) return;
        const t = v.currentTime;
        groups[g].forEach(function (o) {
          if (o === slot || !o.classList.contains("is-loaded")) return;
          const d = o._v.duration;
          if (!d) return;
          const target = t % d;
          if (Math.abs(o._v.currentTime - target) > 0.15) o._v.currentTime = target;
        });
      });
    }

    io.observe(slot);
  });

  /* ======================================================================
     Flow-time slider
     ====================================================================== */
  const ftSlider = document.getElementById("flowtime-slider");
  if (ftSlider) {
    const ftSlots = Array.from(document.querySelectorAll(".flowtime-stage .vslot"));
    const ftCaption = document.getElementById("flowtime-caption");
    const ftMotion = document.getElementById("flowtime-motion");
    const ftN = document.getElementById("flowtime-n");
    const ftLegend = document.getElementById("flowtime-samples-legend");
    let nSamples = "6";
    // per clip, at t0 = 0, 0.25, 0.5, 0.75, 0.95 (mm). one: MPJPE of seed 0;
    // six: MPJPE averaged over seeds 0-5, and their spread (mean pairwise body distance, world frame)
    const stats = {
      "924": { one: [114, 125, 80, 52, 29], six: [113, 107, 80, 51, 31], spread: [165, 272, 161, 128, 56] },
      "864": { one: [78, 85, 56, 41, 28], six: [76, 81, 60, 42, 29], spread: [310, 258, 136, 92, 28] },
      "923": { one: [115, 105, 83, 59, 40], six: [109, 109, 86, 57, 38], spread: [105, 305, 144, 113, 48] },
      "71": { one: [188, 206, 63, 45, 29], six: [187, 166, 65, 44, 28], spread: [1482, 1065, 443, 172, 42] },
    };
    const captions = [
      "t\u2080 = 0: pure noise in. The policy sees nothing of the reference and generates motion of its own",
      "t\u2080 = 0.25: a faint trace of the reference enters through X\u209c, not yet enough to follow it",
      "t\u2080 = 0.5: half noise, half reference. The motion starts to follow the reference",
      "t\u2080 = 0.75: the reference dominates",
      "t\u2080 = 0.95: the reference is all but given, and the policy tracks it",
    ];
    function mm(v) { return v >= 1000 ? (v / 1000).toFixed(1) + " m" : v + " mm"; }
    function ftCaptionText(i) {
      const st = stats[ftMotion.value];
      if (nSamples === "1") return captions[i] + " (MPJPE " + mm(st.one[i]) + ").";
      return captions[i] + " (MPJPE " + mm(st.six[i]) + ", spread " + mm(st.spread[i]) + ").";
    }
    const gen = [0x54, 0xa8, 0x90];
    const trk = [0x3c, 0x6c, 0xc0];

    function updateFlowTime() {
      const i = Number(ftSlider.value);
      ftSlots.forEach(function (s) { s.classList.toggle("is-active", Number(s.dataset.step) === i); });
      ftCaption.textContent = ftCaptionText(i);
      const a = i / 4;
      const c = gen.map(function (g, k) { return Math.round(g + (trk[k] - g) * a); });
      ftSlider.style.setProperty("--thumb", "rgb(" + c.join(",") + ")");
    }
    ftSlider.addEventListener("input", updateFlowTime);
    function loadFlowTime() {
      const ids = ["000", "025", "050", "075", "100"];
      const kind = nSamples === "1" ? "flowtime_" : "flowsamples_";
      ftSlots.forEach(function (s) {
        setSrc(s, "static/videos/flowtime/" + kind + ftMotion.value + "_t" + ids[Number(s.dataset.step)] + ".mp4");
      });
      ftLegend.hidden = nSamples === "1";
      updateFlowTime();
    }
    ftMotion.addEventListener("change", loadFlowTime);
    ftN.querySelectorAll(".seg-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.dataset.n === nSamples) return;
        nSamples = b.dataset.n;
        ftN.querySelectorAll(".seg-btn").forEach(function (o) { o.classList.toggle("is-active", o === b); });
        loadFlowTime();
      });
    });
    updateFlowTime();
  }

  /* ======================================================================
     Control-interface selector
     ====================================================================== */
  const kpFigure = document.getElementById("kp-figure");
  if (kpFigure) {
    const modes = {
      full: {
        sites: ["head", "pelvis", "lhand", "rhand", "lfoot", "rfoot"], dense: true,
        t0: "≈ 1", mask: "all sites",
        desc: "A dense full-body reference enters through Xₜ, with all keypoints from forward kinematics. A single policy evaluation per step suffices.",
        label: "Full-body tracking",
      },
      vr6: {
        sites: ["head", "pelvis", "lhand", "rhand", "lfoot", "rfoot"],
        t0: "0", mask: "6 sites",
        desc: "Head, pelvis, hands, and feet, as streamed by a VR system. This is the real-world teleoperation setting.",
        label: "6-point VR conditioning",
      },
      kp5: {
        sites: ["pelvis", "lhand", "rhand", "lfoot", "rfoot"],
        t0: "0", mask: "5 sites",
        desc: "Pelvis, hands, and feet. The rest of the body is generated.",
        label: "5-point conditioning",
      },
      kp3: {
        sites: ["pelvis", "lhand", "rhand"],
        t0: "0", mask: "3 sites",
        desc: "Pelvis and hands only. The policy decides what the legs do.",
        label: "3-point conditioning",
      },
      kp1: {
        sites: ["pelvis"],
        t0: "0", mask: "1 site",
        desc: "A pelvis trajectory alone. The policy fills in the whole body.",
        label: "1-point (pelvis) conditioning",
      },
      none: {
        sites: [],
        t0: "0", mask: "∅",
        desc: "No condition at all. The policy samples from its learned behavior prior.",
        label: "Unconditional generation",
      },
    };
    const kpSlot = document.getElementById("kp-slot");
    const kpT0 = document.getElementById("kp-t0");
    const kpMask = document.getElementById("kp-mask");
    const kpDesc = document.getElementById("kp-desc");
    const siteEls = kpFigure.querySelectorAll(".sites circle");
    const buttons = document.querySelectorAll(".kp-btn");

    function setMode(name, initial) {
      const m = modes[name];
      buttons.forEach(function (b) { b.classList.toggle("is-active", b.dataset.mode === name); });
      siteEls.forEach(function (c) { c.classList.toggle("on", m.sites.indexOf(c.dataset.site) >= 0); });
      kpFigure.classList.toggle("dense", !!m.dense);
      kpFigure.classList.toggle("empty", m.sites.length === 0);
      kpT0.textContent = m.t0;
      kpMask.textContent = m.mask;
      kpDesc.textContent = m.desc;
      if (!initial) setSrc(kpSlot, "static/videos/interface/interface_" + name + ".mp4", m.label);
    }
    buttons.forEach(function (b) { b.addEventListener("click", function () { setMode(b.dataset.mode); }); });
    setMode("full", true);
  }

  /* ======================================================================
     Sparse comparison tabs
     ====================================================================== */
  const sparseTabs = document.getElementById("sparse-tabs");
  const sparseMotion = document.getElementById("sparse-motion");
  if (sparseTabs && sparseMotion) {
    const hints = { 5: "Pelvis, both hands, and both feet", 3: "Pelvis and both hands", 1: "Pelvis only" };
    const names = { ours: "Ours", ardy_open: "ARDY+SONIC (open)", ardy_closed: "ARDY+SONIC (closed)", maskedmimic: "MaskedMimic (DAgger)", scalebfm: "ScaleBFM-global", scalebfm_local: "ScaleBFM-local" };
    const labels = {
      burpee: "burpee",
      jump: "broad jump",
      cheer: "cheering",
      wave: "two-hand wave",
      knees: "high-knee jog",
      jazz: "jazz cross step",
      reach: "reaching down",
      jog: "sideways jog",
    };
    // per-episode [falls, MPKPE, G-MPKPE] (mm) of each rendered clip; MPKPE is undefined at 1-point (page/cmp_stats.py)
    const stats = {
      burpee: {5: {ours: [0, 81, 103], ardy_open: [1, 117, 557], ardy_closed: [0, 96, 190], maskedmimic: [1, 147, 201], scalebfm: [0, 74, 98], scalebfm_local: [0, 77, 131]}, 3: {ours: [0, 54, 82], ardy_open: [7, 107, 144], ardy_closed: [2, 119, 354], maskedmimic: [2, 131, 308], scalebfm: [0, 51, 70], scalebfm_local: [0, 59, 394]}, 1: {ours: [0, null, 72], ardy_open: [7, null, 214], ardy_closed: [6, null, 122], maskedmimic: [2, null, 158], scalebfm: [0, null, 94], scalebfm_local: [0, null, 309]}},
      jump: {5: {ours: [0, 83, 97], ardy_open: [2, 122, 130], ardy_closed: [1, 107, 116], maskedmimic: [0, 158, 439], scalebfm: [0, 67, 75], scalebfm_local: [0, 73, 263]}, 3: {ours: [0, 97, 110], ardy_open: [4, 146, 164], ardy_closed: [2, 137, 147], maskedmimic: [1, 239, 270], scalebfm: [1, 75, 83], scalebfm_local: [0, 76, 334]}, 1: {ours: [0, null, 88], ardy_open: [3, null, 181], ardy_closed: [2, null, 101], maskedmimic: [1, null, 101], scalebfm: [0, null, 104], scalebfm_local: [0, null, 364]}},
      reach: {5: {ours: [0, 26, 32], ardy_open: [0, 119, 101], ardy_closed: [0, 104, 98], maskedmimic: [0, 88, 87], scalebfm: [0, 42, 50], scalebfm_local: [0, 51, 62]}, 3: {ours: [0, 35, 42], ardy_open: [0, 105, 295], ardy_closed: [0, 100, 154], maskedmimic: [0, 94, 115], scalebfm: [0, 39, 64], scalebfm_local: [0, 36, 91]}, 1: {ours: [0, null, 32], ardy_open: [0, null, 249], ardy_closed: [0, null, 104], maskedmimic: [0, null, 104], scalebfm: [0, null, 62], scalebfm_local: [1, null, 101]}},
      cheer: {5: {ours: [0, 35, 33], ardy_open: [0, 105, 123], ardy_closed: [0, 115, 111], maskedmimic: [0, 80, 52], scalebfm: [0, 37, 37], scalebfm_local: [0, 46, 46]}, 3: {ours: [0, 52, 46], ardy_open: [0, 250, 297], ardy_closed: [0, 185, 196], maskedmimic: [0, 115, 87], scalebfm: [0, 39, 51], scalebfm_local: [0, 38, 63]}, 1: {ours: [0, null, 18], ardy_open: [0, null, 35], ardy_closed: [0, null, 33], maskedmimic: [0, null, 54], scalebfm: [0, null, 70], scalebfm_local: [0, null, 102]}},
      wave: {5: {ours: [0, 30, 27], ardy_open: [0, 86, 114], ardy_closed: [0, 91, 100], maskedmimic: [0, 66, 55], scalebfm: [0, 28, 24], scalebfm_local: [0, 30, 25]}, 3: {ours: [0, 43, 41], ardy_open: [0, 97, 116], ardy_closed: [0, 87, 62], maskedmimic: [0, 115, 84], scalebfm: [0, 40, 30], scalebfm_local: [0, 41, 30]}, 1: {ours: [0, null, 10], ardy_open: [0, null, 23], ardy_closed: [0, null, 10], maskedmimic: [0, null, 13], scalebfm: [0, null, 9], scalebfm_local: [0, null, 12]}},
      knees: {5: {ours: [0, 49, 86], ardy_open: [0, 92, 188], ardy_closed: [0, 100, 361], maskedmimic: [0, 118, 359], scalebfm: [0, 52, 75], scalebfm_local: [0, 51, 234]}, 3: {ours: [0, 53, 57], ardy_open: [0, 114, 625], ardy_closed: [0, 132, 191], maskedmimic: [0, 285, 421], scalebfm: [0, 55, 71], scalebfm_local: [0, 56, 178]}, 1: {ours: [0, null, 104], ardy_open: [0, null, 998], ardy_closed: [0, null, 180], maskedmimic: [0, null, 103], scalebfm: [0, null, 151], scalebfm_local: [0, null, 615]}},
      jazz: {5: {ours: [0, 60, 66], ardy_open: [0, 99, 274], ardy_closed: [0, 104, 164], maskedmimic: [0, 187, 472], scalebfm: [0, 77, 95], scalebfm_local: [0, 74, 443]}, 3: {ours: [0, 59, 55], ardy_open: [0, 130, 875], ardy_closed: [0, 131, 153], maskedmimic: [0, 258, 381], scalebfm: [0, 54, 71], scalebfm_local: [0, 52, 550]}, 1: {ours: [0, null, 37], ardy_open: [0, null, 339], ardy_closed: [0, null, 101], maskedmimic: [0, null, 143], scalebfm: [0, null, 72], scalebfm_local: [0, null, 382]}},
      jog: {5: {ours: [0, 46, 62], ardy_open: [0, 52, 2580], ardy_closed: [0, 99, 1185], maskedmimic: [0, 127, 1323], scalebfm: [0, 50, 108], scalebfm_local: [0, 50, 1319]}, 3: {ours: [0, 44, 71], ardy_open: [0, 56, 2891], ardy_closed: [0, 91, 822], maskedmimic: [0, 250, 1712], scalebfm: [0, 43, 119], scalebfm_local: [0, 41, 1408]}, 1: {ours: [0, null, 92], ardy_open: [0, null, 2438], ardy_closed: [0, null, 453], maskedmimic: [0, null, 2023], scalebfm: [0, null, 132], scalebfm_local: [0, null, 1512]}},
    };
    const statEls = document.querySelectorAll('.cmp-stats[data-method]');
    const cmpSlots = document.querySelectorAll('.vslot[data-sync="sparse"]');
    const hint = document.getElementById("sparse-hint");
    const state = { motion: "burpee", level: "5" };
    function fillStats() {
      const row = stats[state.motion][state.level];
      statEls.forEach(function (el) {
        const v = row[el.dataset.method];
        const cell = function (val, name, bad) {
          return "<span><b" + (bad ? ' class="bad"' : "") + ">" + val + "</b>" + name + "</span>";
        };
        el.innerHTML = cell(v[0], "Falls", v[0] > 0) + (v[1] === null ? "" : cell(v[1], "MPKPE")) + cell(v[2], "G-MPKPE");
      });
    }
    function show() {
      hint.textContent = hints[state.level];
      fillStats();
      cmpSlots.forEach(function (s) {
        const m = s.dataset.method;
        setSrc(s, "static/videos/sparse/compare/sparse_" + state.motion + "_" + state.level + "pt_" + m + ".mp4",
          names[m] + ", " + labels[state.motion] + ", " + state.level + "-point");
      });
    }
    function bind(group, key, attr) {
      group.querySelectorAll(".seg-btn").forEach(function (b) {
        b.addEventListener("click", function () {
          group.querySelectorAll(".seg-btn").forEach(function (o) { o.classList.toggle("is-active", o === b); });
          state[key] = b.dataset[attr];
          show();
        });
      });
    }
    bind(sparseMotion, "motion", "motion");
    bind(sparseTabs, "level", "level");
    fillStats();
  }

  /* ======================================================================
     Carousels
     ====================================================================== */
  document.querySelectorAll(".carousel").forEach(function (car) {
    const track = car.querySelector(".car-track");
    const prev = car.querySelector(".car-btn.prev");
    const next = car.querySelector(".car-btn.next");
    function update() {
      prev.disabled = track.scrollLeft <= 4;
      next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    }
    // one clip per click: a slot's width plus the gap between slots
    function step() {
      const first = track.firstElementChild;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return first ? first.getBoundingClientRect().width + gap : track.clientWidth;
    }
    prev.addEventListener("click", function () { track.scrollBy({ left: -step(), behavior: "smooth" }); });
    next.addEventListener("click", function () { track.scrollBy({ left: step(), behavior: "smooth" }); });
    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  });

  /* ======================================================================
     Lightbox
     ====================================================================== */
  const lb = document.getElementById("lightbox");
  const lbVideo = document.getElementById("lightbox-video");

  function openLightbox(slot) {
    lbVideo.src = slot._v.currentSrc || slot.dataset.src;
    lbVideo.currentTime = slot._v.currentTime;
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    tryPlay(lbVideo);
  }
  function closeLightbox() {
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    lbVideo.pause();
    lbVideo.removeAttribute("src");
    lbVideo.load();
  }
  document.addEventListener("click", function (e) {
    const slot = e.target.closest(".vslot.is-loaded");
    if (slot && (slot.classList.contains("zoomable") || slot.closest(".zoomable"))) openLightbox(slot);
  });
  document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
  lb.addEventListener("click", function (e) { if (e.target === lb) closeLightbox(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeLightbox(); });

  /* ======================================================================
     BibTeX copy
     ====================================================================== */
  const copyBtn = document.getElementById("copy-bibtex");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      const text = document.getElementById("bibtex-text").textContent;
      navigator.clipboard.writeText(text).then(function () {
        copyBtn.querySelector("span").textContent = "Copied!";
        setTimeout(function () { copyBtn.querySelector("span").textContent = "Copy"; }, 1500);
      });
    });
  }
})();
