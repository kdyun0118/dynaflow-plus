/* Real-time G1 viewer (three.js r159, classic script so the page also opens from disk).
   Geometry: static/data/g1.js. A pose is qpos: root position, root quaternion (wxyz), 29 joint angles. */
(function () {
  "use strict";
  const M = window.G1_MODEL, T = window.THREE;
  if (!M || !T) return;
  const bytes = function (s) {
    const b = atob(s), a = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  };
  const i16 = function (s) { return new Int16Array(bytes(s).buffer); };
  const NB = M.parent.length;

  /* ---------- geometry: one buffer per part of the robot model ---------- */
  let partCache;
  function parts() {
    if (partCache) return partCache;
    const L = M.mesh, p = i16(L.pos), nrm = new Int8Array(bytes(L.nrm).buffer), idx = new Uint16Array(bytes(L.idx).buffer);
    const pos = Float32Array.from(p, function (x) { return x * L.scale; });
    let v = 0, i = 0;
    return (partCache = L.parts.map(function (d) {
      const g = new T.BufferGeometry(), nv = d[5], ni = d[6];
      g.setAttribute("position", new T.BufferAttribute(pos.subarray(v * 3, (v + nv) * 3), 3));
      g.setAttribute("normal", new T.BufferAttribute(nrm.subarray(v * 3, (v + nv) * 3), 3, true));
      g.setIndex(new T.BufferAttribute(idx.subarray(i, i + ni), 1));
      v += nv; i += ni;
      return { body: d[0], dark: d[1], at: new T.Vector3(d[2], d[3], d[4]), geometry: g };
    }));
  }

  /* ---------- kinematics ---------- */
  const vq = function (q) { return new T.Quaternion(q[1], q[2], q[3], q[0]); };
  const off = M.pos.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); });
  const rest = M.quat.map(vq);
  const axis = M.axis.map(function (a) { return new T.Vector3(a[0], a[1], a[2]); });
  const X = off.map(function () { return new T.Vector3(); });
  const R = off.map(function () { return new T.Quaternion(); });
  const jq = new T.Quaternion(), one = new T.Vector3(1, 1, 1), shift = new T.Matrix4();
  function kinematics(q, mats) {
    X[0].set(q[0], q[1], q[2]);
    R[0].set(q[4], q[5], q[6], q[3]);
    for (let i = 1; i < NB; i++) {
      const p = M.parent[i];
      X[i].copy(off[i]).applyQuaternion(R[p]).add(X[p]);
      R[i].copy(R[p]).multiply(rest[i]).multiply(jq.setFromAxisAngle(axis[i], q[6 + i]));
    }
    for (let i = 0; i < NB; i++) mats[i].compose(X[i], R[i], one);
  }

  /* ---------- robot: one mesh per part, so that see-through parts are sorted by depth ---------- */
  let drawn = 0;                                         // the layer being drawn
  function ownDepth(renderer) {
    if (this.renderOrder !== drawn) { drawn = this.renderOrder; renderer.clearDepth(); }
  }
  /* layer: see-through robots that nearly coincide would fight over the depth buffer, and flicker. Robots of one layer
     share the depth buffer; the next layer starts with a clean one and is simply laid over it. */
  function Robot(materials, layer) {
    const mats = this.mats = off.map(function () { return new T.Matrix4(); });
    this.q = new Float32Array(36);
    this.group = new T.Group();
    this.materials = materials;
    this.parts = parts().map(function (p) {
      const m = new T.Mesh(p.geometry, materials[p.dark]);
      m.frustumCulled = false;
      m.from = mats[p.body]; m.at = p.at;
      m.renderOrder = layer || 0;
      m.onBeforeRender = ownDepth;
      return m;
    });
    this.group.updateMatrixWorld = function () {};      // pose() writes the world matrices
    this.group.add.apply(this.group, this.parts);
  }
  Robot.prototype.pose = function () {                                          // after writing this.q
    kinematics(this.q, this.mats);
    this.parts.forEach(function (m) { m.matrixWorld.copy(m.from).multiply(shift.makeTranslation(m.at.x, m.at.y, m.at.z)); });
  };

  /* ---------- stage: the scene of the paper's overview figure ----------
     Same light, material defaults, tone mapping and fading grid as viser (viser_fig.py in the figure code), so the tones match. */
  function envMap(e) {
    const t = new T.DataTexture(new Uint16Array(bytes(e.rgba).buffer), e.w, e.h, T.RGBAFormat, T.HalfFloatType);
    t.mapping = T.EquirectangularReflectionMapping;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.wrapS = T.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }
  // from viser's Grid.tsx, itself a fork of the Grid in @react-three/drei (MIT, Copyright (c) 2020 react-spring)
  const GRID_VERT = "#include <common>\n#include <shadowmap_pars_vertex>\nvarying vec4 worldPosition;\n" +
    "void main(){ worldPosition = modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * worldPosition;\n" +
    "vec3 transformedNormal = normalMatrix * vec3(0., 0., 1.);\n#include <shadowmap_vertex>\n}";
  const GRID_FRAG = "#include <common>\n#include <packing>\n#include <bsdfs>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\n" +
    "varying vec4 worldPosition; uniform vec3 cell, section;\n" +
    "float lines(float size, float thick){ vec2 r = worldPosition.xy / size; vec2 g = abs(fract(r - .5) - .5) / fwidth(r); return 1. - min(min(g.x, g.y) + 1. - thick, 1.); }\n" +
    "void main(){ float g1 = lines(.5, .5), g2 = lines(1., 1.);\n" +
    "float fade = 1. - min(distance(vec3(cameraPosition.xy, 0.), worldPosition.xyz) / 12., 1.);\n" +
    "float a = (g1 + g2) * fade; a = mix(.75 * a, a, g2);\n" +
    "gl_FragColor = vec4(mix(cell, section, min(1., g2)), 1.);\n#include <tonemapping_fragment>\n" +
    "float sh = (1. - getShadowMask()) * .18 * fade; vec3 c = gl_FragColor.rgb * a; float o = a + sh * (1. - a);\n" +
    "if (o <= 0.) discard; gl_FragColor = vec4(c / o, o);\n#include <colorspace_fragment>\n}";

  function Stage(canvas, opt) {
    const r = this.renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    r.setClearColor(0xffffff, 0);
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFShadowMap;
    r.toneMapping = T.ACESFilmicToneMapping;
    this.canvas = canvas;
    this.scene = new T.Scene();
    this.scene.environment = envMap(opt.env);
    this.camera = new T.PerspectiveCamera(12, 1, 0.1, 100);
    this.camera.up.set(0, 0, 1);
    this.opt = opt;                                       // width: metres across, dist, look height, light
    this.az = -90; this.el = opt.el;                      // the side view; it does not turn
    const key = new T.DirectionalLight(0xffffff, 3), under = new T.DirectionalLight(0xffffff, 0.4);
    key.position.fromArray(opt.light).multiplyScalar(6);
    under.position.set(0, 0, -1);
    key.castShadow = true;
    key.shadow.mapSize.set(4096, 2048);
    key.shadow.bias = -0.0002; key.shadow.radius = 2.5;
    const c = key.shadow.camera;
    key.up.set(0, 1, 0); c.up.set(0, 1, 0);
    c.left = -4; c.right = 4; c.bottom = -2; c.top = 2; c.near = 1; c.far = 10;
    this.scene.add(key, under);
    const grid = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShaderMaterial({
      transparent: true, depthWrite: false, lights: true, side: T.DoubleSide, vertexShader: GRID_VERT, fragmentShader: GRID_FRAG,
      uniforms: T.UniformsUtils.merge([T.UniformsLib.lights, { cell: { value: new T.Color("rgb(215,215,215)") }, section: { value: new T.Color("rgb(190,190,190)") } }])
    }));
    grid.receiveShadow = true;
    grid.renderOrder = -1;
    this.scene.add(grid);
    this.resize();
  }
  Stage.prototype.resize = function () {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = 2 * Math.atan(this.opt.width / 2 / this.camera.aspect / this.opt.dist) * 180 / Math.PI;
    this.camera.updateProjectionMatrix();
  };
  Stage.prototype.render = function () {
    const a = this.az * Math.PI / 180, e = this.el * Math.PI / 180, d = this.opt.dist, h = this.opt.height;
    this.camera.position.set(d * Math.cos(e) * Math.cos(a), d * Math.cos(e) * Math.sin(a), h + d * Math.sin(e));
    this.camera.lookAt(0, 0, h);
    this.renderer.render(this.scene, this.camera);
  };

  window.G1 = { Robot: Robot, Stage: Stage, kinematics: kinematics, NB: NB, i16: i16, bytes: bytes, model: M };
})();
