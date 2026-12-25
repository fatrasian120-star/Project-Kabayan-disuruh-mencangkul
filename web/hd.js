// Tampilan HD: material PBR bertekstur (triplanar), rumput & daun, serta pasca-proses (AO, DoF, bloom).
import * as THREE from 'three';

const N = 256;
const rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function vnoise(x, y, p, q, seed) {   // noise yang bisa diulang (tileable)
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, h = (i, j) => rnd(((i % p) + p) % p * 57 + (((j % q) + q) % q) * 131 + seed);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
const fbm = (u, v, fu, fv, seed) => { let s = 0, a = .5; for (let o = 0; o < 4; o++) { const k = 1 << o; s += a * vnoise(u * fu * k, v * fv * k, fu * k, fv * k, seed + o * 19); a *= .5; } return s / .9375; };
const frac = x => x - Math.floor(x);
const PATTERN = {
  plain: (u, v) => .5 + (fbm(u, v, 8, 8, 1) - .5) * .35,
  wood: (u, v) => { const w = fbm(u, v, 4, 2, 3), g = Math.abs(Math.sin((u * 14 + w * 3.2) * Math.PI)); return .3 + .34 * Math.pow(g, .35) + (fbm(u, v, 64, 4, 5) - .5) * .45; },
  plaster: (u, v) => .5 + (fbm(u, v, 6, 6, 7) - .5) * .5 + (fbm(u, v, 64, 64, 8) - .5) * .25,
  tile: (u, v) => { const row = v * 8, off = Math.floor(row) % 2 * .5, col = frac(u * 8 + off), r = frac(row); return (.28 + .5 * Math.sin(col * Math.PI) * (.45 + .55 * r)) * (r < .1 ? .5 : 1) + (rnd(Math.floor(row) * 13 + Math.floor(u * 8 + off)) - .5) * .2 + .05; },
  thatch: (u, v) => { const s = fbm(u, v, 96, 6, 9), r = frac(v * 5 + fbm(u, v, 24, 2, 4) * .5); return .18 + s * .75 * (.45 + .55 * r); },
  soil: (u, v) => .5 + (fbm(u, v, 10, 10, 11) - .5) * .8 + (vnoise(u * 90, v * 90, 90, 90, 12) > .78 ? .16 : 0) - (vnoise(u * 40, v * 40, 40, 40, 13) > .8 ? .14 : 0),
  grass: (u, v) => .5 + (fbm(u, v, 8, 8, 15) - .5) * .7 + (fbm(u, v, 80, 30, 16) - .5) * .6,
  stone: (u, v) => .5 + (fbm(u, v, 5, 5, 17) - .5) * .9 + (vnoise(u * 100, v * 100, 100, 100, 18) - .5) * .25,
  cloth: (u, v) => .5 + (Math.sin(u * N * Math.PI / 3) * Math.sin(v * N * Math.PI / 3)) * .12 + (fbm(u, v, 12, 12, 21) - .5) * .25,
  leaf: (u, v) => .5 + (fbm(u, v, 14, 14, 23) - .5) * .8,
};
const TEX = {};
export function tex(kind) {
  if (TEX[kind]) return TEX[kind];
  const d = new Uint8Array(N * N * 4), f = PATTERN[kind];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = Math.max(0, Math.min(255, f(x / N, y / N) * 255)); d.set([v, v, v, 255], (y * N + x) * 4); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return TEX[kind] = t;
}
// [skala, kekuatan warna, tinggi tonjolan, kekasaran, metalness]
const KIND = {
  plain: [1.2, .5, .008, .7, 0], wood: [.9, .95, .014, .62, 0], plaster: [.55, .45, .012, .9, 0], tile: [.85, 1, .07, .55, 0], thatch: [.8, 1, .05, .95, 0],
  soil: [.55, .85, .05, .97, 0], grass: [.45, .85, .03, .95, 0], stone: [1.1, .8, .03, .8, 0], cloth: [1.4, .6, .006, .9, 0], leaf: [.9, .7, .02, .65, 0], metal: [2, .35, .003, .42, .55], water: [.35, .25, .03, .06, .1],
};
export function surface(color, kind, o = {}) {
  const [scale, amt, bump, rough, metal] = KIND[kind];
  const m = new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal, envMapIntensity: kind === 'water' || kind === 'metal' ? 1.2 : .45, ...o});
  const map = tex(kind === 'metal' ? 'plain' : kind === 'water' ? 'leaf' : kind);
  m.onBeforeCompile = s => {
    s.uniforms.dMap = {value: map}; s.uniforms.dK = {value: new THREE.Vector3(scale, amt, bump)};
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTp; varying vec3 vTn;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vTp = position; vTn = normal;
      #ifdef USE_INSTANCING
        vTp = (instanceMatrix * vec4(position, 1.)).xyz;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vTp; varying vec3 vTn; uniform sampler2D dMap; uniform vec3 dK;
      float tri(vec3 p, vec3 w){ return texture2D(dMap, p.zy).r*w.x + texture2D(dMap, p.xz).r*w.y + texture2D(dMap, p.xy).r*w.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 wTri = pow(abs(normalize(vTn + 1e-5)), vec3(6.)); wTri /= dot(wTri, vec3(1.));
      float hD = tri(vTp*dK.x, wTri), hM = tri(vTp*dK.x*.137 + .31, wTri);
      diffuseColor.rgb *= max(.12, 1. + (hD - .5)*dK.y*1.5 + (hM - .5)*.75);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
        vec2 dh = vec2(dFdx(hD), dFdy(hD)) * dK.z; vec3 g = sign(det) * (dh.x*r1 + dh.y*r2); vec3 nn = abs(det)*normal - g; if (dot(nn, nn) > 1e-20) normal = normalize(nn); }`);
  };
  m.customProgramCacheKey = () => 'tri';
  return m;
}
const EXPLICIT = {'#b08455': 'soil', '#7a4c2c': 'soil', '#6b4125': 'soil', '#c9a06a': 'soil', '#c49a64': 'soil', '#d9b27c': 'soil', '#8a6a3c': 'soil', '#8a7440': 'soil',
  '#8a6a34': 'thatch', '#a4803e': 'thatch', '#e0bc62': 'thatch', '#b8924a': 'thatch', '#b8482e': 'tile', '#a83c2c': 'tile', '#8a3426': 'tile',
  '#8e9aa6': 'metal', '#aab4be': 'metal', '#8d98a4': 'metal', '#e8b93a': 'metal', '#ffd23c': 'metal', '#8fc04a': 'grass', '#7ea83e': 'grass', '#78b4c8': 'water', '#58b4d8': 'water', '#6d6670': 'cloth'};
export function kindOf(color) {
  const key = String(color).toLowerCase(); if (EXPLICIT[key]) return EXPLICIT[key];
  const h = {}; new THREE.Color(color).getHSL(h, THREE.SRGBColorSpace); const hue = h.h * 360;
  if (h.l > .78 || (h.l > .66 && h.s < .6)) return 'plaster';
  if (h.s < .14) return 'stone';
  if (hue > 65 && hue < 170) return 'leaf';
  if (hue > 18 && hue < 50 && h.l < .66) return 'wood';
  return 'plain';
}
// rumput berbilah: dua sisi dengan normal ke atas supaya lembut kena cahaya
export function bladeGeo(blades, h, spread, w) {
  const pos = [], col = [], nor = [];
  for (let b = 0; b < blades; b++) {
    const a = b * 2.399, r = spread * Math.sqrt(rnd(b + 3)), x = Math.cos(a) * r, z = Math.sin(a) * r, hh = h * (.55 + .6 * rnd(b)), ba = rnd(b + 7) * 6.28, lx = Math.cos(a) * hh * .45, lz = Math.sin(a) * hh * .45, sx = Math.cos(ba) * w, sz = Math.sin(ba) * w;
    const p = k => [x + lx * k * k, hh * (k - .12 * k * k), z + lz * k * k], seg = [0, .4, .72, 1];
    for (let i = 0; i < 3; i++) { const k0 = seg[i], k1 = seg[i + 1], A = p(k0), B = p(k1), w0 = 1 - k0 * .8, w1 = i === 2 ? 0 : 1 - k1 * .8;
      const q = [[A[0] - sx * w0, A[1], A[2] - sz * w0, k0], [A[0] + sx * w0, A[1], A[2] + sz * w0, k0], [B[0] + sx * w1, B[1], B[2] + sz * w1, k1], [B[0] - sx * w1, B[1], B[2] - sz * w1, k1]];
      for (const id of [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]) { const v = q[id], c = .42 + .95 * v[3]; pos.push(v[0], v[1], v[2]); col.push(c, c, c * (1 - .25 * v[3])); nor.push(0, 1, 0); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
// kartu rumpun daun (tekstur transparan) untuk pohon & semak
let LEAFTEX;
export function leafCard() {
  if (LEAFTEX) return LEAFTEX;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  for (let i = 0; i < 130; i++) { const a = rnd(i) * 6.28, r = Math.sqrt(rnd(i + 5)) * 100, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, l = 130 + rnd(i + 9) * 125;
    g.save(); g.translate(x, y); g.rotate(rnd(i + 2) * 6.28); g.fillStyle = `rgb(${l},${l},${l * .92})`; g.beginPath(); g.moveTo(-26, 0); g.quadraticCurveTo(0, -15, 28, 0); g.quadraticCurveTo(0, 15, -26, 0); g.fill(); g.strokeStyle = 'rgba(60,60,40,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-24, 0); g.lineTo(22, 0); g.stroke(); g.restore(); }
  LEAFTEX = new THREE.CanvasTexture(c); LEAFTEX.colorSpace = THREE.SRGBColorSpace; LEAFTEX.anisotropy = 4; return LEAFTEX;
}
export function foliage(scene, x, y, z, r, color, n = 60, seed = 1) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(r * .95, r * .95), new THREE.MeshStandardMaterial({map: leafCard(), color, alphaTest: .5, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .5, emissive: color, emissiveIntensity: .08}), n);
  const d = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const u = rnd(i + seed) * 2 - 1, a = rnd(i + seed + 40) * 6.28, k = .55 + .45 * rnd(i + seed + 80), s = Math.sqrt(1 - u * u);
    d.position.set(x + Math.cos(a) * s * r * k, y + u * r * .75 * k, z + Math.sin(a) * s * r * k); d.rotation.set(rnd(i + seed + 1) * 1.6 - .8, rnd(i + seed + 2) * 6.28, rnd(i + seed + 3) * 6.28); d.scale.setScalar(.7 + rnd(i + seed + 4) * .6); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
    m.setColorAt(i, c.setScalar(.6 + .5 * (u * .5 + .5) + (rnd(i + seed + 6) - .5) * .2)); }
  m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
}
// ---------------------------------------------------------------- pasca-proses
export function makePost(renderer, W, H) {
  const rt = new THREE.WebGLRenderTarget(W, H, {samples: 4, type: THREE.HalfFloatType}); rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
  const bw = W / 4, bh = H / 4, ba = new THREE.WebGLRenderTarget(bw, bh, {type: THREE.HalfFloatType}), bb = ba.clone();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(); qs.add(quad);
  const V = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const bright = new THREE.ShaderMaterial({uniforms: {t: {value: rt.texture}}, vertexShader: V, fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ vec3 c = texture2D(t, v).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.85, 1.6, l), 1.); }'});
  const blur = new THREE.ShaderMaterial({uniforms: {t: {value: null}, d: {value: new THREE.Vector2()}}, vertexShader: V, fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, v).rgb * .227; float w[4]; w[0]=.194; w[1]=.122; w[2]=.054; w[3]=.016; for (int i = 0; i < 4; i++){ vec2 o = d * float(i + 1); c += (texture2D(t, v + o).rgb + texture2D(t, v - o).rgb) * w[i]; } gl_FragColor = vec4(c, 1.); }'});
  const final = new THREE.ShaderMaterial({
    uniforms: {t: {value: rt.texture}, z: {value: rt.depthTexture}, bl: {value: ba.texture}, px: {value: new THREE.Vector2(1 / W, 1 / H)}, near: {value: .05}, far: {value: 600}, focus: {value: 5}, sat: {value: 1.12}, f: {value: 1}},
    vertexShader: V, fragmentShader: `varying vec2 v; uniform sampler2D t, z, bl; uniform vec2 px; uniform float near, far, focus, sat, f;
    float dist(vec2 u){ float d = texture2D(z, u).x; return near * far / (far - d * (far - near)); }
    float coc(float d){ return clamp((d - focus * 1.18) / (focus * 2.2), 0., 1.) * 7.5 + clamp((focus * .62 - d) / (focus * .5), 0., 1.) * 4.; }
    vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)); float off = x < .08 ? x - 6.25*x*x : .04; c -= off; float peak = max(c.r, max(c.g, c.b)); const float s = .76;
      if (peak < s) return c + off; float d = 1. - s; float np = 1. - d*d/(peak + d - s); c *= np/peak; float g = 1. - 1./(.15*(peak - np) + 1.); return mix(c, vec3(np), g) + off; }
    void main(){
      float d = dist(v), r = coc(d); vec3 c = texture2D(t, v).rgb; if (any(isnan(c))) c = texture2D(t, v + px * 2.).rgb;
      float n = fract(sin(dot(v, vec2(12.99, 78.23))) * 43758.5) * 6.28;
      // oklusi ambien dari kedalaman: sudut dan celah jadi lebih gelap
      float ao = 0., rad = clamp(.3 * f / d, 5., 46.);
      if (d < 40.) { for (int i = 0; i < 5; i++){ float a = n + float(i) * 1.2566, k = .3 + .7 * fract(float(i) * .618);
          vec2 o = vec2(cos(a), sin(a)) * rad * k * px; float a1 = dist(v + o), a2 = dist(v - o); float df = d - (a1 + a2) * .5;
          ao += smoothstep(.012, .09, df) * (1. - smoothstep(.25, .9, df)); } ao /= 5.; }
      if (r > .6) { vec3 sum = c; float w = 1.;
        for (int i = 1; i < 22; i++){ float a = float(i) * 2.39996 + n, k = sqrt(float(i) / 22.); vec2 u = v + vec2(cos(a), sin(a)) * k * r * px;
          float od = dist(u); float ww = od > d - .3 ? 1. : clamp(coc(od) / r, 0., 1.); sum += texture2D(t, u).rgb * ww; w += ww; }
        c = sum / w; }
      c *= 1. - ao * .5 * (1. - smoothstep(20., 40., d));
      c += texture2D(bl, v).rgb * .45;
      c = neutral(c * 1.04);
      float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, sat), 0.);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`});
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, cam); };
  return (scene, camera, focus, sat) => {
    renderer.setRenderTarget(rt); camera.layers.set(0); renderer.render(scene, camera);
    pass(bright, ba);
    for (const k of [1, 2]) { blur.uniforms.t.value = ba.texture; blur.uniforms.d.value.set(k / bw, 0); pass(blur, bb); blur.uniforms.t.value = bb.texture; blur.uniforms.d.value.set(0, k / bh); pass(blur, ba); }
    const u = final.uniforms; u.focus.value = focus; u.sat.value = sat; u.f.value = H / 2 / Math.tan(camera.fov * Math.PI / 360);
    pass(final, null);
    renderer.autoClear = false; camera.layers.set(1); renderer.render(scene, camera); renderer.autoClear = true; camera.layers.set(0);
  };
}
