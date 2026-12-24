/* DynaFlow+ project page. No dependencies. */
(function () {
  "use strict";
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.from((r || document).querySelectorAll(s)); };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  // one active button per group; fn(button) runs on change
  function pick(group, fn) {
    const bs = $$("button", group);
    const mark = function (b) {
      bs.forEach(function (o) {
        o.classList.toggle("is-active", o === b);
        o.setAttribute(o.getAttribute("role") === "tab" ? "aria-selected" : "aria-pressed", o === b);
      });
    };
    bs.forEach(function (b) {
      b.addEventListener("click", function () { mark(b); fn(b); });
    });
    mark($(".is-active", group) || bs[0]);
    return mark;
  }

  /* ======================================================================
     Video slots
     <div class="vslot" data-src="static/videos/x.mp4" data-label="..."></div>
     - Loads only when near the viewport, plays only while visible.
     - If the file is missing, shows a placeholder with the expected filename.
     - Slots sharing data-sync="name" are kept time-aligned.
     ====================================================================== */
  const groups = {};

  function tryPlay(slot) {
    if (slot._paused || !slot._inview) return;
    const p = slot._v.play();
    if (p && p.catch) p.catch(function () {});
  }
  function request(slot) {
    if (slot._requested) return;
    slot._requested = true;
    slot._v.preload = "auto";
    slot._v.src = slot.dataset.src;
    slot._v.load();
  }
  // Seeking needs a server with range requests; without them, play from a downloaded copy.
  function ensureSeekable(slot) {
    const v = slot._v, src = slot.dataset.src, r = v.seekable;
    if (slot._blob || !v.duration || (r.length && r.end(r.length - 1) > v.duration - 0.2)) return;
    slot._blob = true;
    fetch(src).then(function (x) { if (!x.ok) throw 0; return x.blob(); }).then(function (b) {
      if (slot.dataset.src !== src) return;
      if (slot._url) URL.revokeObjectURL(slot._url);
      v.src = slot._url = URL.createObjectURL(b);
    }).catch(function () {});
  }
  // the two result sets show the clip's first frame until its video is ready, so a switch never uncovers an empty box
  function poster(slot) {
    if (/videos\/(tracking|unconditional)\/[^/]*$/.test(slot.dataset.src)) slot.style.backgroundImage = 'url("static/images/posters/' + slot.dataset.src.split("/").pop().replace(".mp4", ".webp") + '")';
  }
  function setSrc(slot, src, label) {
    slot.dataset.src = src;
    poster(slot);
    if (label !== undefined) slot.dataset.label = label;
    slot._v.setAttribute("aria-label", slot.dataset.label || "");
    slot.classList.remove("is-loaded", "is-missing");
    slot._requested = slot._blob = false;
    if (slot._inview) request(slot);
  }
  function leaderOf(list) {
    return list.find(function (s) { return s.classList.contains("is-active") && s.classList.contains("is-loaded"); }) ||
      list.find(function (s) { return s.classList.contains("is-loaded"); });
  }

  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      const slot = e.target;
      slot._inview = e.isIntersecting;
      if (e.isIntersecting) {
        request(slot);
        if (slot.classList.contains("is-loaded")) tryPlay(slot);
      } else {
        slot._v.pause();
      }
    });
  }, { rootMargin: "250px 0px" });

  function initSlot(slot) {
    const v = document.createElement("video");
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = "none";
    v.setAttribute("muted", "");
    v.setAttribute("playsinline", "");
    v.setAttribute("aria-label", slot.dataset.label || "");
    slot._v = v;
    slot._paused = still;
    slot.prepend(v);
    poster(slot);

    v.addEventListener("loadeddata", function () {
      slot.classList.add("is-loaded");
      slot.classList.remove("is-missing");
      if (slot._seekable) ensureSeekable(slot);
      const g = slot.dataset.sync;
      if (g) {
        const leader = leaderOf(groups[g].filter(function (s) { return s !== slot; }));
        if (leader) v.currentTime = leader._v.currentTime % (v.duration || Infinity);
      }
      tryPlay(slot);
    });
    v.addEventListener("error", function () {
      if (!v.getAttribute("src")) return;
      slot.classList.add("is-missing");
      slot.classList.remove("is-loaded");
      let ph = $(".vslot-ph", slot);
      if (!ph) slot.append(ph = el("div", "vslot-ph"));
      ph.replaceChildren(el("code", null, slot.dataset.src.split("/").pop()), el("span", null, slot.dataset.label));
    });

    const g = slot.dataset.sync;
    if (g) {
      (groups[g] = groups[g] || []).push(slot);
      v.addEventListener("timeupdate", function () {
        if (leaderOf(groups[g]) !== slot || slot._paused) return;
        groups[g].forEach(function (o) {
          if (o === slot || !o.classList.contains("is-loaded") || !o._v.duration) return;
          const target = v.currentTime % o._v.duration;
          if (Math.abs(o._v.currentTime - target) > 0.15) o._v.currentTime = target;
        });
      });
    }
    io.observe(slot);
  }
  function makeSlot(ar, src, label) {
    const s = el("div", "vslot");
    s.style.setProperty("--ar", ar);
    s.dataset.src = src;
    s.dataset.label = label;
    initSlot(s);
    return s;
  }
  $$(".vslot").forEach(initSlot);

  /* ======================================================================
     Transport: play/pause for one slot or a synced group
     <div class="transport" data-for="#target" [data-mark="2" data-mark-label="Push"]></div>
     ====================================================================== */
  $$(".transport").forEach(function (box) {
    const root = $(box.dataset.for);
    const slots = root.classList.contains("vslot") ? [root] : $$(".vslot", root);
    slots.forEach(function (s) { s._seekable = true; });
    const btn = el("button", "round");
    btn.type = "button";
    const icon = el("i");
    btn.append(icon);
    box.append(btn);
    const mark = parseFloat(box.dataset.mark);
    if (mark) {
      const markBtn = el("button", "textlink", box.dataset.markLabel);
      markBtn.type = "button";
      box.append(markBtn);
      markBtn.addEventListener("click", function () { seek(mark - 0.4); setPaused(false); });
    }

    function paint() {
      const paused = slots[0]._paused;
      icon.className = "ti ti-player-" + (paused ? "play" : "pause");
      btn.setAttribute("aria-label", paused ? "Play" : "Pause");
    }
    function setPaused(p) {
      slots.forEach(function (s) {
        s._paused = p;
        if (p) s._v.pause(); else if (s.classList.contains("is-loaded")) tryPlay(s);
      });
      paint();
    }
    function seek(t) {
      slots.forEach(function (s) { if (s._v.duration) s._v.currentTime = Math.min(Math.max(0, t), s._v.duration - 0.03); });
    }
    btn.addEventListener("click", function () { setPaused(!slots[0]._paused); });
    root._transport = { seek: seek, setPaused: setPaused };
    paint();
  });

  /* ======================================================================
     Navigation
     ====================================================================== */
  const links = $$("#nav-links a");
  const menu = $("#nav-menu");
  const nav = $(".nav");
  function setMenu(open) { nav.classList.toggle("is-open", open); menu.setAttribute("aria-expanded", open); }
  menu.addEventListener("click", function () { setMenu(!nav.classList.contains("is-open")); });
  links.forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
  // The section at 45% of the window's height, read from the layout after every scroll or change of size. It does not
  // count sections coming and going, so a turn right at a border cannot leave the menu on the wrong one.
  const spied = $$("section[id], header[id]");
  const conds = $$("#conditional .cond");                // keypoints, terrain, language
  let spyRaf = 0;
  function spy() {
    spyRaf = 0;
    const line = innerHeight * 0.45;
    let at = spied[0], cond = conds[0];
    conds.forEach(function (s) { if (s.getBoundingClientRect().top <= line) cond = s; });
    if (nav.dataset.cond !== cond.id) nav.dataset.cond = cond.id;
    spied.forEach(function (s) { if (s.offsetHeight && s.getBoundingClientRect().top <= line) at = s; });
    if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) at = spied[spied.length - 1];   // a short last section on a tall screen
    if (nav.dataset.at === at.id) return;
    nav.dataset.at = at.id;
    const word = at.id === "conditional" ? "#unconditional" : "#" + at.id;                 // both are Generation
    links.forEach(function (a) { a.classList.toggle("is-active", a.hash === word); });
  }
  const spySoon = function () { if (!spyRaf) spyRaf = requestAnimationFrame(spy); };
  addEventListener("scroll", spySoon, { passive: true });
  new ResizeObserver(spySoon).observe(document.body);
  // The menu turns into the slider while the results pass: its words Generation and Tracking glide to the two ends of
  // the line. --gx and --tx are how far their places in the menu are.
  function measureNav() {
    const at = nav.dataset.at || "top";
    nav.classList.add("is-still");
    nav.dataset.at = "top";
    [["--gx", "#unconditional"], ["--tx", "#tracking"]].forEach(function (w) {
      const a = $('#nav-links a[href="' + w[1] + '"]'), b = $('.nav-t a[href="' + w[1] + '"]');
      nav.style.setProperty(w[0], "0px");
      const x = innerWidth > 1020 ? a.getBoundingClientRect().left + parseFloat(getComputedStyle(a).paddingLeft) - b.getBoundingClientRect().left : 0;
      nav.style.setProperty(w[0], x.toFixed(1) + "px");
    });
    nav.dataset.at = at;
    void nav.offsetWidth;                                // the state is back before anything may move
    nav.classList.remove("is-still");
  }
  spy();
  measureNav();
  if (document.fonts) document.fonts.ready.then(measureNav);
  let navW = innerWidth;
  addEventListener("resize", function () { if (innerWidth !== navW) { navW = innerWidth; measureNav(); } spySoon(); });

  /* ======================================================================
     Results along the main slider: all of them are on the page, tracking (t0 near 1) first, then generation (t0 = 0).
     While they pass, the menu shows where the section in view stands (.nav-flow): the slider, or the condition c where
     one is given. The main slider never moves the page.
     ====================================================================== */
  const tSlider = $("#mf-t");
  $$(".mf-end").forEach(function (b) {
    b.addEventListener("click", function () {
      tSlider.value = b.dataset.mode === "gen" ? 0 : tSlider.max;
      tSlider.dispatchEvent(new Event("input"));
    });
  });
  // Links inside the page scroll without leaving "#section" in the address: with it, a reload would jump back there.
  $$('a[href^="#"]').forEach(function (a) {
    const to = a.hash.length > 1 && document.getElementById(a.hash.slice(1));
    if (!to) return;
    a.addEventListener("click", function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;   // opened in another tab
      e.preventDefault();
      to.scrollIntoView();
      if (!to.hasAttribute("tabindex")) to.tabIndex = -1;  // the keyboard goes on from there
      to.focus({ preventScroll: true });
    });
  });
  // An address that came with "#section" opens there once, then drops it for the same reason.
  if (location.hash) window.addEventListener("load", function () {
    setTimeout(function () { window.dropHash(); }, 1500);
  });

  /* ======================================================================
     Flow-time dial
     ====================================================================== */
  const ftSteps = $("#flowtime-steps");
  if (ftSteps) {
    const ftSlots = $$(".flowtime-stage .vslot");
    const chart = $("#ft-chart");
    const T = [0, 0.25, 0.5, 0.75, 0.95];
    let motion = "924", nSamples = "6", sweep = 0, step = 0;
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
    const mm = function (v) { return v >= 1000 ? (v / 1000).toFixed(1) + " m" : v + " mm"; };

    function drawChart(i) {
      const st = stats[motion], six = nSamples === "6";
      const a = six ? st.six : st.one, b = six ? st.spread : [];
      const max = Math.max.apply(null, a.concat(b)) * 1.12;
      const X = function (k) { return 34 + (T[k] / 0.95) * 392; }, Y = function (v) { return 156 - (v / max) * 140; };
      const line = function (d, cls) {
        return '<polyline class="' + cls + '" points="' + d.map(function (v, k) { return X(k) + "," + Y(v); }).join(" ") + '"/>' +
          d.map(function (v, k) { return '<circle class="' + cls + (k === i ? " on" : "") + '" cx="' + X(k) + '" cy="' + Y(v) + '" r="' + (k === i ? 7 : 4) + '"/>'; }).join("");
      };
      chart.innerHTML = '<path class="axis" d="M14 156H446"/><path class="cursor" d="M' + X(i) + ' 8V156"/>' +
        (six ? line(b, "b") : "") + line(a, "a") +
        T.map(function (t, k) {
          return '<text x="' + X(k) + '" y="178"' + (k === i ? ' class="on"' : "") + ">" + t + "</text>" +
            '<rect data-k="' + k + '" x="' + (X(k) - 45) + '" y="0" width="90" height="190"/>';
        }).join("");
    }
    function update() {
      const i = step, st = stats[motion];
      ftSlots.forEach(function (s) { s.classList.toggle("is-active", Number(s.dataset.step) === i); });
      $("#flowtime-caption").textContent = captions[i] + ".";
      $("#ft-mpjpe").textContent = mm((nSamples === "6" ? st.six : st.one)[i]);
      $("#ft-spread").textContent = mm(st.spread[i]);
      $("#ft-spread-box").hidden = $("#flowtime-samples-legend").hidden = nSamples === "1";
      $$("button", ftSteps).forEach(function (b, k) { b.classList.toggle("is-active", k === i); });
      drawChart(i);
    }
    function load() {
      const ids = ["000", "025", "050", "075", "100"];
      ftSlots.forEach(function (s) {
        setSrc(s, "static/videos/flowtime/" + (nSamples === "1" ? "flowtime_" : "flowsamples_") + motion + "_t" + ids[Number(s.dataset.step)] + ".mp4");
      });
      update();
    }
    const stop = function () { clearInterval(sweep); sweep = 0; };
    $$("button", ftSteps).forEach(function (b, k) { b.addEventListener("click", function () { stop(); step = k; update(); }); });
    chart.addEventListener("click", function (e) {
      const k = e.target.dataset.k;
      if (k !== undefined) { stop(); step = Number(k); update(); }
    });
    $("#flowtime-sweep").addEventListener("click", function () {
      stop();
      step = 0; update();
      sweep = setInterval(function () {
        step += 1; update();
        if (step === 4) stop();
      }, 1800);
    });
    pick($("#flowtime-motion"), function (b) { motion = b.dataset.motion; load(); });
    pick($("#flowtime-n"), function (b) { nSamples = b.dataset.n; load(); });
    update();
  }

  /* ======================================================================
     Control-interface selector
     ====================================================================== */
  const kpFigure = $("#kp-figure");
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
    const kpSlot = $("#kp-slot");
    const sites = $$(".sites circle", kpFigure);
    const btns = $$(".kp-btn");
    // rendered modes are nested: pelvis, + hands, + feet, + head
    const chain = ["none", "kp1", "kp3", "kp5", "vr6"], order = ["pelvis", "hands", "feet", "head"];
    let current = "full";

    function setMode(name, initial) {
      const m = modes[name];
      current = name;
      btns.forEach(function (b) { b.classList.toggle("is-active", b.dataset.mode === name); b.setAttribute("aria-pressed", b.dataset.mode === name); });
      sites.forEach(function (c) {
        const on = m.sites.indexOf(c.dataset.site) >= 0;
        c.classList.toggle("on", on);
        c.setAttribute("aria-pressed", on);
      });
      kpFigure.classList.toggle("dense", !!m.dense);
      $("#kp-t0").textContent = m.t0;
      $("#kp-mask").textContent = m.mask;
      $("#kp-desc").textContent = m.desc;
      if (!initial) setSrc(kpSlot, "static/videos/interface/teal/interface_" + name + ".mp4", m.label);
    }
    btns.forEach(function (b) { b.addEventListener("click", function () { setMode(b.dataset.mode); }); });
    sites.forEach(function (c) {
      const lvl = order.indexOf(c.dataset.group) + 1;
      const go = function () {
        const at = current === "full" ? 4 : chain.indexOf(current);
        setMode(chain[at >= lvl ? lvl - 1 : lvl]);
      };
      c.setAttribute("role", "button");
      c.setAttribute("tabindex", "0");
      c.setAttribute("aria-label", c.dataset.group);
      c.addEventListener("click", go);
      c.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
    setMode("full", true);
  }

  /* ======================================================================
     Approaches: the scroll position draws the schematic, down brings it in and up takes it back.
     Without this script, or with reduced motion, everything is simply there.
     ====================================================================== */
  const ap = $("#ap");
  if (ap && !still) {
    const cards = $$(".ap-card", ap).map(function (c) { return { el: c, ours: c.classList.contains("ours"), p: -1 }; });
    let vh = innerHeight, vw = innerWidth, raf = 0;
    // on a wide screen: the two others move left and DynaFlow comes in at their right, over `hold` px of scrolling from `start`
    const wide = matchMedia("(min-width: 900px)"), sec = ap.closest("section"), wrap = ap.parentNode;
    const row = { m: -1, start: 0, hold: 1 };
    const aimRow = function () {
      const x = Math.max(0, Math.min(1, ((scrollY - row.start) / row.hold - 0.12) / 0.7));
      return x * x * (3 - 2 * x);
    };
    const measureRow = function () {
      const H = wrap.offsetHeight, room = vh - H - 12;   // the section stays below the menu if it fits, else its title may go under it
      const top = Math.round(Math.min(Math.max(84, (vh + 64 - H) / 2), room));
      const pin = wide.matches && top + $(".head p", sec).offsetTop - $(".head", sec).offsetTop > 72;
      const y = sec.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(sec).paddingTop);
      row.hold = Math.round(vh * 0.65);
      row.start = pin ? y - top : y + ap.offsetTop - wrap.offsetTop - vh * 0.5;   // a low window: no holding, just while passing by
      sec.style.setProperty("--top", top + "px");
      sec.style.setProperty("--hold", row.hold + "px");
      sec.classList.toggle("is-pin", pin);
    };
    const aim = function (c) {                           // 0 to 1 while the card's top moves from line a up to line b
      const top = c.y - scrollY;
      const b = vh * (c.ours ? 0.64 : 0.68);
      const a = Math.max(b + 100, vh * (c.ours ? 0.92 : 0.96));
      return Math.max(0, Math.min(1, (a - top) / (a - b)));
    };
    const step = function () {                           // eases after the scroll, so a flick does not jump
      raf = 0;
      let more = false;
      cards.forEach(function (c) {
        const to = aim(c), from = c.p;
        c.p = from < 0 || Math.abs(to - from) < 0.002 ? to : from + (to - from) * 0.22;
        if (c.p !== from) c.el.style.setProperty("--p", c.p.toFixed(4));
        more = more || c.p !== to;
      });
      const to = aimRow(), from = row.m;
      row.m = from < 0 || Math.abs(to - from) < 0.002 ? to : from + (to - from) * 0.22;
      if (row.m !== from) ap.style.setProperty("--m", row.m.toFixed(4));
      if (more || row.m !== to) wake();
    };
    const wake = function () { if (!raf) raf = requestAnimationFrame(step); };
    const measure = function () {                        // layout position, which the cards' own movement does not change
      if (innerWidth !== vw || Math.abs(innerHeight - vh) > 120) { vw = innerWidth; vh = innerHeight; }   // not for a phone's address bar
      measureRow();
      const base = sec.getBoundingClientRect().top + scrollY + ap.offsetTop - wrap.offsetTop + parseFloat(getComputedStyle(sec).paddingTop) - ap.offsetTop;
      cards.forEach(function (c) { c.y = base + c.el.offsetTop; c.h = c.el.offsetHeight; });
      wake();
    };
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", measure);
    new ResizeObserver(measure).observe(document.body);  // content above may change height
    measure();
  }

  // table rows as { name, ours, ablation, cells: [{ v, seen }] }
  function readTable(card) {
    return $$("tbody tr", card).map(function (tr) {
      const td = Array.from(tr.cells);
      return {
        name: td[0].textContent.trim(), ours: tr.classList.contains("ours"), ablation: tr.classList.contains("ablation"),
        root: td[1].textContent.trim(),
        cells: td.slice(1).filter(function (c) { return /\d/.test(c.textContent); }).map(function (c) {
          return { v: parseFloat(c.textContent), s: c.textContent.trim(), seen: c.classList.contains("seen") };
        }),
      };
    });
  }
  const trackRows = readTable($('[data-chart="tracking"]'));

  /* ======================================================================
     Clip carousels
     ====================================================================== */
  const clips = {
    hard: [["flip360", "Flip (360°)"], ["getup_prone", "Get up from prone"], ["dance", "Dance"], ["high_jump_turn", "High jump with yaw turn"],
      ["flip090", "Flip (90°)"], ["one_leg_hop", "One-leg hop"], ["flip180", "Flip (180°)"], ["hero_landing", "Hero landing"]],
    lafan: [["sprint", "Sprint"], ["getup", "Fall and get up"], ["dance", "Dance"], ["fight", "Fight and sports"], ["hop", "Hopping turns"]],
  };
  const reels = [["jogspin_1pt", "Jog with a spin", "1-point"], ["boxing_3pt", "Shadow boxing", "3-point"], ["dance_5pt", "Dance", "5-point"],
    ["getup_3pt", "Fall and get up", "3-point"], ["flip360_1pt", "Flip (360°)", "1-point"], ["onelegjump_5pt", "One-leg jumps", "5-point"]];

  function tile(src, label, tag) {                       // the motion's name is only read out, not shown
    const f = el("figure", "car-item");
    f.append(makeSlot("8/9", src, tag ? label + ", " + tag : label));
    if (tag) f.append(el("figcaption", null, tag));
    return f;
  }
  function fill(track, items) {
    $$(".vslot", track).forEach(function (s) { io.unobserve(s); s._v.pause(); s._v.removeAttribute("src"); s._v.load(); });
    track.replaceChildren.apply(track, items);
    track.scrollLeft = 0;
    track.dispatchEvent(new Event("scroll"));
  }
  const trackList = $("#track-list");
  function showTrack(set) {
    fill(trackList, clips[set].map(function (c) { return tile("static/videos/tracking/tracking_" + set + "_" + c[0] + ".mp4", c[1]); }));
  }

  $$(".carousel").forEach(function (car) {
    const track = $(".car-track", car), prev = $(".prev", car), next = $(".next", car);
    function update() {
      prev.disabled = track.scrollLeft <= 4;
      next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    }
    function step(dir) {
      const first = track.firstElementChild;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      track.scrollBy({ left: dir * (first.getBoundingClientRect().width + gap), behavior: still ? "auto" : "smooth" });
    }
    prev.addEventListener("click", function () { step(-1); });
    next.addEventListener("click", function () { step(1); });
    track.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); }
    });
    track.addEventListener("scroll", update, { passive: true });
    new ResizeObserver(update).observe(track);
  });
  pick($("#track-set"), function (b) { showTrack(b.dataset.set); });
  showTrack("hard");
  fill($("#reel-list"), reels.map(function (r) { return tile("static/videos/sparse/reel/sparse_reel_" + r[0] + ".mp4", r[1], r[2]); }));

  /* ======================================================================
     Benchmark bars, read from the table in the same card
     ====================================================================== */
  $$(".chart-card").forEach(function (card) {
    const track = card.dataset.chart === "tracking";
    const rows = (track ? trackRows : readTable(card)).filter(function (r) { return !r.ablation; });
    const box = $(".bars", card), note = $(".chart-note", card);
    const g = $('[data-key="group"]', card), m = $('[data-key="metric"]', card);
    const st = { group: 0, metric: track ? 1 : 2 };
    const names = track ? ["Success rate", "MPJPE", "G-MPJPE"] : ["Success rate", "MPKPE", "G-MPKPE"];
    const els = rows.map(function (r) {
      const e = el("div", "bar-row" + (r.ours ? " ours" : ""));
      e.append(el("span", "bar-name", r.name.replace(" (ours)", "")), el("div", "track"), el("b"));
      e.children[1].append(el("i"));
      box.append(e);
      return e;
    });
    function show() {
      // 1-point has no pelvis-relative error
      const noRel = !track && st.group === 2;
      const rel = $$("button", m)[1];
      rel.disabled = noRel;
      if (noRel && st.metric === 1) { st.metric = 2; markM($$("button", m)[2]); }
      const col = track ? st.group * 3 + st.metric : (st.group < 2 ? st.group * 3 + st.metric : 6 + (st.metric ? 1 : 0));
      const v = rows.map(function (r) { return r.cells[col]; });
      const max = st.metric ? Math.max.apply(null, v.map(function (c) { return c.v; })) : 100;
      const rank = v.map(function (_, i) { return i; }).sort(function (a, b) {
        return (st.metric ? v[a].v - v[b].v : v[b].v - v[a].v) || (rows[b].ours - rows[a].ours);
      });
      els.forEach(function (e, i) {
        e.style.transform = "translateY(calc(var(--row) * " + rank.indexOf(i) + "))";
        e.children[1].firstChild.style.width = Math.max(0.4, (v[i].v / max) * 100) + "%";
        e.children[2].textContent = v[i].s + (st.metric ? " mm" : "%");
        e.classList.toggle("unseen", track && !v[i].seen);
        e.children[0].dataset.root = track && st.metric === 2 && rows[i].root === "✗" ? "no global root" : "";
      });
      box.style.setProperty("--n", rows.length);
      note.textContent = names[st.metric] + (st.metric ? ", lower is better." : ", higher is better.") + (track
        ? (st.metric === 2 ? " Some trackers do not observe their world-frame root position, as marked." : "")
        : " 10% subset of BONES-SEED." + (noRel ? " MPKPE is pelvis-relative, so it is undefined here." : ""));
      if (track && v.some(function (c) { return !c.seen; })) {
        const k = el("span", "unseen-key", "Unseen");
        k.title = "The dataset was not in that method's training data.";
        note.prepend(k);
      }
    }
    pick(g, function (b) { st.group = Number(b.dataset.v); show(); });
    const markM = pick(m, function (b) { st.metric = Number(b.dataset.v); show(); });
    show();
  });

  /* ======================================================================
     Sparse comparison
     ====================================================================== */
  const cmp = $("#cmp");
  if (cmp) {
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
    const state = { motion: "burpee", level: "5" };
    function fillStats() {
      const row = stats[state.motion][state.level];
      $$(".cmp-stats", cmp).forEach(function (box) {
        const v = row[box.dataset.method];
        const cell = function (val, name, bad) { return "<span><b" + (bad ? ' class="bad"' : "") + ">" + val + "</b>" + name + "</span>"; };
        box.innerHTML = cell(v[0], "Falls", v[0] > 0) + (v[1] === null ? "" : cell(v[1], "MPKPE")) + cell(v[2], "G-MPKPE");
      });
      $("#sparse-hint").textContent = hints[state.level];
    }
    function show() {
      fillStats();
      $$(".vslot", cmp).forEach(function (s) {
        const m = s.dataset.method;
        setSrc(s, "static/videos/sparse/compare/sparse_" + state.motion + "_" + state.level + "pt_" + m + ".mp4",
          names[m] + ", " + labels[state.motion] + ", " + state.level + "-point");
      });
    }
    pick($("#sparse-motion"), function (b) { state.motion = b.dataset.motion; show(); });
    pick($("#sparse-tabs"), function (b) { state.level = b.dataset.level; show(); });
    fillStats();
  }

  /* ======================================================================
     Lightbox
     ====================================================================== */
  const lb = $("#lightbox"), lbVideo = $("#lightbox-video");
  let back = null;
  function openLightbox(slot) {
    back = document.activeElement;
    lbVideo.src = slot._v.currentSrc || slot.dataset.src;
    lbVideo.currentTime = slot._v.currentTime;
    lb.classList.add("is-open");
    lb.setAttribute("aria-hidden", "false");
    $("#lightbox-close").focus();
    const p = lbVideo.play();
    if (p && p.catch) p.catch(function () {});
  }
  function closeLightbox() {
    if (!lb.classList.contains("is-open")) return;
    lb.classList.remove("is-open");
    lb.setAttribute("aria-hidden", "true");
    lbVideo.pause();
    lbVideo.removeAttribute("src");
    lbVideo.load();
    if (back) back.focus({ preventScroll: true });
  }
  document.addEventListener("click", function (e) {
    const slot = e.target.closest(".vslot.is-loaded");
    if (slot && slot.closest(".zoomable")) openLightbox(slot);
  });
  $("#lightbox-close").addEventListener("click", closeLightbox);
  lb.addEventListener("click", function (e) { if (e.target === lb) closeLightbox(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeLightbox(); setMenu(false); } });

  /* ======================================================================
     BibTeX copy
     ====================================================================== */
  const copyBtn = $("#copy-bibtex");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      navigator.clipboard.writeText($("#bibtex-text").textContent).then(function () {
        $("span", copyBtn).textContent = "Copied";
        setTimeout(function () { $("span", copyBtn).textContent = "Copy"; }, 1500);
      }).catch(function () {});
    });
  }

  /* ======================================================================
     Reload and back: stay at the same place. The browser's own way looks for an element it remembered,
     finds another one while the galleries are still being built, and lands in a different section.
     ====================================================================== */
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
    const KEY = "place:" + location.pathname;
    const parts = $$("header[id], section[id]").filter(function (s) { return s.offsetHeight; });
    const topOf = function (e) { return e.getBoundingClientRect().top + scrollY; };
    addEventListener("pagehide", function () {
      const at = parts.filter(function (s) { return topOf(s) <= scrollY + 1; }).pop();
      try { sessionStorage.setItem(KEY, JSON.stringify(at ? [at.id, scrollY - topOf(at), Date.now()] : null)); } catch (e) { /* storage is off */ }
    });
    const visit = performance.getEntriesByType("navigation")[0];
    let place = null;
    try { place = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { /* storage is off */ }
    // inside a frame a reload of the outer page counts as a new visit, so there the time since the page was left decides
    const again = self !== top ? place && Date.now() - place[2] < 20000 : visit && visit.type !== "navigate";
    if (!again) place = null;
    const at = place && document.getElementById(place[0]);
    if (at) {
      let put = null;                                    // only while the page is still where this put it
      const back = function () {
        if (put !== null && Math.abs(scrollY - put) > 2) return;
        scrollTo({ top: Math.round(topOf(at) + place[1]), behavior: "instant" });
        put = scrollY;
      };
      back();
      addEventListener("load", back);                    // equations and fonts may still change heights
      if (document.fonts) document.fonts.ready.then(back);
    }
  }
})();
