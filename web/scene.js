// "Harta Karun di Sawah Abah" — full 3D: dunia, rig, properti, dan kamera. Waktu mengikuti narasi (detik).
import * as THREE from 'three';
import {surface, kindOf, bladeGeo, foliage, makePost} from './hd.js';

const W = 1080, H = 1920, INK = '#1b1622';
const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const OUT = document.createElement('canvas'); OUT.width = W; OUT.height = H;
const camera = new THREE.PerspectiveCamera(42, W / H, .05, 600);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });

// ---------------------------------------------------------------- bahan
const grad = new THREE.DataTexture(new Uint8Array([70, 140, 232, 255]), 4, 1, THREE.RedFormat); grad.needsUpdate = true;
const MC = new Map();
const mat = (color, o = {}) => { const key = color + JSON.stringify(o); if (!MC.has(key)) MC.set(key, surface(color, kindOf(color), o)); return MC.get(key); };
const inkMat = new THREE.MeshBasicMaterial({color: INK, side: THREE.BackSide});
function mesh(geo, m, parent = scene, x = 0, y = 0, z = 0, cast = true) {
  const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}
const hull = o => o;
function inkHull(o, t) {   // garis tinta: cangkang terbalik
  const g = o.geometry.clone(); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  o.add(new THREE.Mesh(g, inkMat)); return o;
}
const box = (w, h, d, m, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, p, x, y, z);
const cyl = (r0, r1, h, m, p, x, y, z, n = 10) => mesh(new THREE.CylinderGeometry(r0, r1, h, n), m, p, x, y, z);
const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, 16, 12), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
const group = (p = scene, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
function rod(a, b, r, m, p) { const d = b.clone().sub(a), o = cyl(r, r, d.length(), m, p, 0, 0, 0, 8); o.position.copy(a).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ---------------------------------------------------------------- karakter 3D (bentuk, baju, wajah dari kit)
function profile(im, unitW, unitH, ox, oy) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data, ppu = im.width / unitW, rows = [];
  for (let y = 0; y < im.height; y++) { let a = -1, b = -1; for (let x = 0; x < im.width; x++) if (d[(y * im.width + x) * 4 + 3] > 140) { if (a < 0) a = x; b = x; }
    if (a >= 0 && b - a > 3) rows.push({y: y / ppu - oy, cx: (a + b) / 2 / ppu - ox, a: (b - a) / 2 / ppu}); }
  const avg = (x, y) => { const i = (Math.round(y) * im.width + Math.round(x)) * 4; return `rgb(${d[i]},${d[i + 1]},${d[i + 2]})`; };
  return {rows, at: (ux, uy) => avg((ux + ox) * ppu, (uy + oy) * ppu)};
}
function loft(rows, depth, unitW, unitH, ox, oy, F) {   // mesh dari siluet: koordinat lokal (x, F - y, z)
  const N = 26, S = 36, pick = [];
  for (let i = 0; i <= N; i++) pick.push(rows[Math.round(i / N * (rows.length - 1))]);
  const pos = [], uv = [], front = [], back = [];
  pick.forEach(r => { for (let s = 0; s <= S; s++) { const th = s / S * Math.PI * 2, x = r.cx + r.a * .97 * Math.cos(th), z = r.a * depth * Math.sin(th);
    pos.push(x, F - r.y, z); uv.push((x + ox) / unitW, 1 - (r.y + oy) / unitH); } });
  for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const a = i * (S + 1) + s, b = a + 1, c = a + S + 1, d = c + 1; (s < S / 2 ? front : back).push(a, b, c, b, d, c); }
  for (const i of [0, N]) { const r = pick[i], base = i * (S + 1), ci = pos.length / 3; pos.push(r.cx, F - r.y + (i ? -.06 : .06), 0); uv.push((r.cx + ox) / unitW, 1 - (r.y + oy) / unitH);
    for (let s = 0; s < S; s++) { const t = i ? [ci, base + s, base + s + 1] : [ci, base + s + 1, base + s]; (s < S / 2 ? front : back).push(...t); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...front, ...back]); g.addGroup(0, front.length, 0); g.addGroup(front.length, back.length, 1); g.computeVertexNormals();
  const p = g.attributes.position; g.userData.center = V(0, (p.getY(0) + p.getY(p.count - 3)) / 2, 0); return g;
}
function outline(g, t) {
  const c = g.userData.center, o = g.clone(); o.clearGroups(); const p = o.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)).sub(c), l = v.length() || 1; v.multiplyScalar(1 + t / l).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  return new THREE.Mesh(o, inkMat);
}
const EXPR = ['smirk', 'sly', 'laugh', 'grin', 'shock', 'shout', 'rage', 'sad'];
function ik(root, tg, a, b, pole, max = 1.15) {
  const d = tg.clone().sub(root); let L = d.length() || 1e-4; const u = d.clone().divideScalar(L);
  const k = Math.min(Math.max(1, L / (a + b)), max); a *= k; b *= k; if (L > a + b) L = a + b;
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const n = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  return [root.clone().addScaledVector(u, x).addScaledVector(n, h), root.clone().addScaledVector(u, L)];
}
class Actor {
  static async make(role, H_, seed) {
    const a = new Actor(), d = `assets/${role}/`, m = await (await fetch(d + 'meta.json')).json(), G = m.geom;
    const body = await img(d + 'body.png'), head = await img(d + 'head.png');
    const F = G.feet, u = H_ / (F + 1.05); Object.assign(a, {m, G, F, u, seed, face: {}});
    for (const e of EXPR) for (const v of ['', '_t', '_b']) { const t = new THREE.Texture(await img(`${d}f_${e}${v}.png`)); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; a.face[e + v] = t; }
    a.root = group(scene); a.tilt = group(a.root); a.rig = group(a.tilt); a.root.scale.setScalar(u);
    const tex = im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.anisotropy = 8; return t; };
    const toon = o => new THREE.MeshToonMaterial({gradientMap: grad, ...o});
    const emis = t => toon({map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .07});
    // badan
    const pb = profile(body, m.body.w, m.body.h, m.body.w / 2, m.body.oy);
    const bg = loft(pb.rows, .74, m.body.w, m.body.h, m.body.w / 2, m.body.oy, F);
    { const u_ = bg.attributes.uv, mid = (a.G.bx || 0) / m.body.w + .5; for (let i = 0; i < u_.count; i++) u_.setX(i, mid + (u_.getX(i) - mid) * .86); }
    a.hipY = F - G.hips[1]; a.cx = G.bx || 0;
    a.torso = group(a.rig, 0, a.hipY, 0); const inner = group(a.torso, -a.cx, -a.hipY, 0);
    const bm = new THREE.Mesh(bg, [emis(tex(body)), mat(m.colors.sleeve)]); bm.castShadow = true; inner.add(bm, outline(bg, .07));
    // kepala
    const ph = profile(head, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2);
    const hg = loft(ph.rows, .93, m.head_c, m.head_c, m.head_c / 2, m.head_c / 2, 0);
    const skin = ph.at(.1, .2);
    a.head = group(a.torso, 0, F - G.neck[1] - a.hipY, 0); const hh = group(a.head, -G.neck[0], G.neck[1], 0);
    const skinM = toon({color: skin, emissive: skin, emissiveIntensity: .07}); const hm = new THREE.Mesh(hg, [skinM, skinM]); hm.castShadow = true; hh.add(hm, outline(hg, .075));
    const fg = hg.clone(); fg.clearGroups(); fg.setIndex(Array.from(hg.index.array).slice(0, hg.groups[0].count));
    const fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) fp.setXYZ(i, fp.getX(i) * 1.012, fp.getY(i) * 1.012, fp.getZ(i) * 1.02 + .012);
    a.faceMat = new THREE.MeshBasicMaterial({map: a.face.smirk, transparent: true, depthWrite: false, color: '#ffffff'});
    a.faceMesh = new THREE.Mesh(fg, a.faceMat); a.faceMesh.renderOrder = 2; hh.add(a.faceMesh);
    a.headTop = hh; a.skin = skin;
    // tangan & kaki (bertulang, dibentuk ulang tiap frame)
    a.limbs = [0, 1, 2, 3].map(() => { const o = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color: INK})); o.castShadow = true; o.frustumCulled = false; a.rig.add(o); return o; });
    a.hands = [0, 1].map(() => ball(.17, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    a.feet = [0, 1].map(() => ball(.22, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0, 1.15, .6, 1.6));
    a.joints = Array.from({length: 8}, (_, i) => ball(i < 4 ? .092 : .112, new THREE.MeshBasicMaterial({color: INK}), a.rig, 0, 0, 0));
    return a;
  }
  limb(i, p0, p1, p2, r) {
    const d = p2.clone().sub(p0).normalize(), k = Math.min(p0.distanceTo(p1), p1.distanceTo(p2)) * .25;
    const c = new THREE.CurvePath();
    c.add(new THREE.CubicBezierCurve3(p0, p0.clone().lerp(p1, .4), p1.clone().addScaledVector(d, -k), p1));
    c.add(new THREE.CubicBezierCurve3(p1, p1.clone().addScaledVector(d, k), p2.clone().lerp(p1, .4), p2));
    this.limbs[i].geometry.dispose(); this.limbs[i].geometry = new THREE.TubeGeometry(c, 20, r, 8, false);
  }
  apply(s, t) {
    const G = this.G, F = this.F, ph = this.seed * 1.7;
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.y = s.yaw;
    this.tilt.position.set(0, Math.abs(s.lie), 0); this.tilt.rotation.z = -s.lie * Math.PI / 2;
    const breathe = Math.sin(t * 2.6 + ph), hipY = this.hipY - s.crouch + s.hop;
    this.torso.position.set(s.sway, hipY, 0); this.torso.rotation.set(s.lean, s.twist, s.side + .015 * Math.sin(t * 1.7 + ph));
    this.torso.scale.set(1 - .008 * breathe, 1 + .016 * breathe + s.squash, 1);
    this.head.rotation.set(s.hp + .025 * Math.sin(t * 2.1 + ph), s.hy + .05 * Math.sin(t * .9 + ph), s.hr + .03 * Math.sin(t * 1.4 + ph));
    this.root.updateMatrixWorld(true);
    const toRig = v => this.rig.worldToLocal(this.torso.localToWorld(v));
    const knees = [];
    [[G.hipL, s.fl, -1], [G.hipR, s.fr, 1]].forEach(([hp, f, sg], i) => {
      const p0 = toRig(V(hp[0] - this.cx, .12, 0));
      const tg = V(sg * .44 + f[0], .13 + f[1], f[2]);
      const [kn, ft] = ik(p0, tg, 1.17, 1.12, V(sg * .3, 0, 1));
      knees.push(kn); this.limb(2 + i, p0, kn, ft, .112);
      this.joints[4 + i * 2].position.copy(p0); this.joints[5 + i * 2].position.copy(kn);
      this.feet[i].position.set(ft.x, ft.y - .01, ft.z + .16);
    });
    [[G.shL, s.hl, -1, s.tl, s.wl, s.bl, s.bwl, s.kl], [G.shR, s.hr_, 1, s.tr, s.wr, s.br, s.bwr, s.kr]].forEach(([sh, h, sg, world, w, body_, bw, knee], i) => {
      const base = V(sg * (G.bw * .97 - .03), (F - sh[1]) - this.hipY, 0);   // bahu tepat di sisi badan
      const p0 = toRig(base.clone().add(V(sg * .08, 0, 0)));
      const local = base.clone().add(V(h[0], h[1], h[2]));
      if (Math.abs(local.x) < G.bw + .3 && local.z < .95 && local.y > -.1 && local.y < 1.9) local.z = .95;   // jangan tembus badan
      const tg = toRig(local);
      if (bw > 0) tg.lerp(toRig(V(...body_)), bw);
      if (knee > 0) tg.lerp(knees[i].clone().add(V(0, .05, .14)), knee);
      let max = 1.15; if (w > 0 && world) { tg.lerp(this.rig.worldToLocal(world.clone()), w); max = 1.6; }
      const [el, hd] = ik(p0, tg, .84, .8, V(sg, -.3, -.12), max);
      this.limb(i, p0, el, hd, .092); this.hands[i].position.copy(hd);
      this.joints[i * 2].position.copy(p0); this.joints[i * 2 + 1].position.copy(el);
    });
    let e = s.face, v = '';
    const blink = ((t * 24 + this.seed * 29) % (60 + this.seed % 4 * 11)) < 3;
    if (s.talk) v = s.talk > 1 ? '_t' : ''; else if (blink && !['laugh', 'grin'].includes(e)) v = '_b';
    this.faceMat.map = this.face[e + v]; this.faceMat.color.copy(FACE_TINT);
    this.root.updateMatrixWorld(true);
  }
  hand(i) { return this.hands[i].getWorldPosition(V(0, 0, 0)); }
}
const FACE_TINT = new THREE.Color('#ffffff');

// ---------------------------------------------------------------- pose & lintasan
const BASE = {face: 'smirk', lean: 0, side: 0, twist: 0, sway: 0, crouch: 0, hop: 0, squash: 0, lie: 0, hp: 0, hy: 0, hr: 0,
  hl: [-.35, -1.45, .15], hr_: [.35, -1.45, .15], fl: [0, 0, 0], fr: [0, 0, 0], bl: [-.3, .6, .9], br: [.3, .6, .9], bwl: 0, bwr: 0, kl: 0, kr: 0};
const P = o => ({...BASE, ...o});
function mix(a, b, k) {
  const r = {};
  for (const key in b) r[key] = typeof b[key] === 'number' ? lerp(a[key], b[key], k) : Array.isArray(b[key]) ? b[key].map((v, i) => lerp(a[key][i], v, k)) : (k > .35 ? b[key] : a[key]);
  return r;
}
function poseAt(keys, t) {   // [mulai, pose, lama_transisi]
  let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, p, d = .28] = keys[i]; if (!i) return {...p};
  const k = seg(t, t0, t0 + d), over = k < 1 ? Math.sin(k * Math.PI) * .12 : 0;
  return mix(keys[i - 1][1], p, clamp(ease(k) + over, 0, 1.12));
}
function pathAt(keys, t) {   // [t, x, z, yaw, y]
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], k = seg(t, a[0], b[0]), e = ease(k);
  return {x: lerp(a[1], b[1], e), z: lerp(a[2], b[2], e), yaw: lerp(a[3], b[3], ease(clamp(k * 2.5))), y: lerp(a[4] || 0, b[4] || 0, e)};
}

// Kabayan
const idle = P({face: 'smirk'});
const sleep = P({face: 'grin', lie: 1, hl: [-.1, -.9, .6], hr_: [-.5, -.7, .7], fr: [-.2, .5, .5]});
const belly = P({face: 'sad', lean: .45, crouch: .35, hp: .15, bl: [-.22, .55, .82], br: [.3, .4, .85], bwl: 1, bwr: 1});
const headhold = P({face: 'shock', bl: [-1.05, 2.45, .35], br: [1.05, 2.45, .35], bwl: 1, bwr: 1, crouch: .12, lean: -.1});
const jumpUp = P({face: 'laugh', hl: [-.9, 1.1, .2], hr_: [.9, 1.1, .2], hop: .9, fl: [-.25, .7, -.3], fr: [.25, .7, -.3], squash: .06});
const flex = P({face: 'grin', hl: [-.95, .5, .2], hr_: [.95, .5, .2], squash: .03});
const holdHoe = P({face: 'sad', hl: [.45, -.9, .7], hr_: [-.3, -.75, .8], crouch: .15, lean: .15});
const legR = P({face: 'sad', lean: .32, side: -.1, kr: 1, hl: [-.8, -.6, .3], fr: [.15, .6, .45], hp: .1});
const legL = P({face: 'sad', lean: .32, side: .1, kl: 1, hr_: [.8, -.6, .3], fl: [-.15, .6, .45], hp: .1});
const listen = P({face: 'sly', hr: .22, hp: .08, lean: .08, hl: [-.2, -1.4, .2]});
const starry = P({face: 'grin', hl: [.3, -.15, .9], hr_: [-.3, -.15, .9], squash: .04, hp: -.1, crouch: .1});
const jaw = P({face: 'shock', lean: -.12, hp: -.12, hl: [-.6, -.9, .4], hr_: [.6, -.9, .4]});
const tired = P({face: 'sad', lean: .45, crouch: .45, hp: .2, hl: [.1, -1.6, .5], hr_: [-.1, -1.6, .5]});
const shrug = P({face: 'rage', hl: [-1.1, -.35, .5], hr_: [1.1, -.35, .5], lean: -.1});
const shout = P({face: 'shout', hl: [-.9, .6, .3], hr_: [.9, .6, .3], lean: -.18});
const stiff = P({face: 'shock', hp: 0, hl: [-.2, -1.6, 0], hr_: [.2, -1.6, 0]});
const weak = P({face: 'sad', lean: .18, hp: .18, hr: .12, hr_: [-.6, -.55, .75], hl: [-.3, -1.5, .2]});
const heart = P({face: 'shock', lean: -.2, bl: [-.05, 1.15, .85], br: [.3, 1.0, .88], bwl: 1, bwr: 1, hp: -.2});
const fallen = P({face: 'sad', lie: -1, hl: [-.9, .6, .2], hr_: [.9, .2, .2], fr: [.2, .6, .4]});

const kabayanKeys = [
  [0, sleep], [4.25, {...sleep, face: 'sly'}, .15], [4.9, {...sleep, face: 'sly', hr_: [-.3, .3, .9]}, .3],
  [6.75, {...idle, face: 'shock'}, .4], [7.9, {...idle, face: 'sad'}],
  [8.95, belly, .35], [10.35, {...belly, face: 'shout', lean: .62, crouch: .45}], [11.2, belly],
  [12.3, {...belly, face: 'smirk', lean: .3, hp: -.1}], [13.55, {...idle, face: 'shock', lean: -.05}, .2],
  [14.98, headhold, .2], [16.15, {...headhold, face: 'shout', lean: -.22, crouch: .25}, .2],
  [17.55, {...idle, face: 'grin', crouch: .7, lean: .25, hl: [-.3, -1.6, -.3], hr_: [.3, -1.6, -.3]}, .14], [17.72, jumpUp, .2], [18.3, flex, .22],
  [19.45, {...flex, face: 'shock'}, .15], [20.15, holdHoe, .3],
  [22.35, legR, .25], [23.2, legL, .16], [23.75, {...legL, face: 'sad'}], [24.5, {...idle, face: 'sad', lean: .2}],
  [25.4, {...idle, face: 'shock'}], [27.55, listen, .4], [28.9, {...listen, face: 'shock'}], [29.7, starry, .25],
  [31.0, jaw, .2], [32.25, {...idle, face: 'grin', crouch: .4, lean: .3}, .15], [32.6, idle],
  [39.2, tired, .3], [39.85, {...idle, face: 'shock', lean: .28, crouch: .5, hp: -.08}, .25], [40.75, shrug, .25], [41.75, shout, .2],
  [42.6, {...idle, face: 'sad'}], [44.9, {...idle, face: 'shock'}], [46.3, {...idle, face: 'sad'}],
  [49.15, stiff, .5], [50.45, weak, .45], [51.75, {...weak, face: 'sad', hr_: [-.8, -.55, .8], lean: .3}],
  [52.85, heart, .2], [53.55, fallen, .55],
];
// jalur: [detik, x, z, yaw, y]
const SAUNG = V(-2.6, 0, -1.6);
const kabayanPath = [
  [0, -3.55, -1.3, 0, .62], [6.5, -3.55, -1.3, 0, .62], [7.15, -2.0, -.55, .2, .62], [7.8, -1.35, .35, .5, 0],
  [8.9, -1.0, .5, .55], [9.3, -.9, .55, .2], [17.3, -.9, .55, .2], [18.6, -.9, .55, .05], [19.6, -.9, .55, .65], [20.9, -.9, .55, .4],
  [22.3, -.55, 1.0, .1], [24.5, -.4, 1.15, .1], [25.6, -.55, .95, .45], [27.4, -.55, .95, .35], [30.9, -.55, .95, .3], [32.3, -.55, .95, -.1],
  [32.55, -.55, .95, .55], [33.75, .6, 2.4, .55], [34.0, .6, 2.4, -.2], [34.8, 2.6, 2.3, -.9], [35.6, .2, 3.3, 1.2], [36.4, 2.7, 4.2, -1.1], [37.2, 1.2, 3.6, .0],
  [39.6, 1.2, 3.6, 0], [42.6, 1.2, 3.6, 0], [42.8, -.35, 1.1, -.55], [50, -.35, 1.1, -.55], [50.6, -.35, 1.1, -.15], [56, -.35, 1.1, -.15],
];
// Abah
const hoeShoulder = P({face: 'smirk', hr_: [-.15, -.35, .75]});
const offer = P({face: 'grin', hr_: [-.2, -.6, 1.15], hl: [-.4, -1.2, .4], lean: .12});
const point = P({face: 'smirk', hl: [-1.45, .15, .5], hr_: [.35, -1.45, .15], hy: -.25});
const wise = P({face: 'sly', hr_: [-.55, -.7, .65], hl: [.25, -1.35, -.45], lean: .04});
const calm = P({face: 'smirk', hl: [.45, -1.35, -.5], hr_: [-.45, -1.35, -.5]});
const lift = P({face: 'grin', lean: .35, hr_: [-.1, -.55, 1.2], hl: [.1, -1.0, .9], hp: .1});
const whisper = P({face: 'sly', lean: .14, side: -.07, hl: [.9, .2, .9], hr_: [.3, -1.4, .1], hr: -.18});
const sip = P({face: 'laugh', hl: [.25, -1.25, .65], hp: -.06, crouch: .72, lean: -.02, fl: [-.12, 0, 1.15], fr: [.12, 0, 1.0]});
const smile = P({face: 'grin', hr_: [-.5, -.55, .8], hl: [.4, -1.3, -.3]});
const count3 = P({face: 'smirk', hr_: [.25, .55, .75], hl: [.4, -1.35, -.4], hp: .05});
const proud = P({face: 'grin', hr_: [.2, .4, .9], hl: [-1.1, -.3, .4], lean: -.06});
const roar = P({face: 'laugh', lean: -.2, hp: -.25, hl: [.5, -1.0, .8], hr_: [-.5, -1.0, .8]});
const abahKeys = [
  [0, hoeShoulder], [7.1, hoeShoulder], [7.85, offer, .35], [8.6, point, .3], [9.3, {...calm, face: 'sly'}],
  [11.85, lift, .35], [12.6, {...lift, face: 'sly'}], [14.45, {...calm, face: 'smirk'}], [17.7, {...calm, face: 'shock'}, .15],
  [18.8, smile, .25], [19.6, offer, .25], [20.3, point, .3], [21.6, calm], [23.3, {...calm, face: 'sad', hp: .1}], [25.0, {...calm, face: 'smirk'}],
  [26.2, {...wise, face: 'sly'}], [27.45, whisper, .4], [30.5, {...calm, face: 'sly'}], [33, sip], [34, sip],
  [39.5, sip], [42.8, sip], [43.7, {...sip, face: 'grin'}], [44.82, count3, .02], [46.3, point], [47.4, proud, .3], [49.1, smile], [50.4, {...smile, face: 'smirk'}],
  [53.35, {...calm, face: 'shock'}], [53.9, roar, .25],
];
const abahPath = [
  [0, -5.2, 3.2, 1.6], [5.6, -5.2, 3.2, 1.6], [7.8, -1.95, .75, .9], [8.9, -1.95, .75, .9], [11.8, -1.95, .7, .6], [12.3, -1.75, .9, .25], [14.5, -1.75, .9, .25],
  [15.2, -1.95, .7, .7], [19.3, -1.95, .7, .8], [20.0, -1.75, .7, .8], [21.3, -1.95, .7, .7], [26.3, -1.95, .75, .7], [27.5, -1.48, 1.05, 1.0], [30.5, -1.48, 1.05, 1.0], [31.6, -2.0, .6, .8],
  [32.95, -2.0, .6, .8], [33.0, -2.75, -.82, .45], [44.8, -2.75, -.82, .45], [44.85, -1.65, .65, .55], [50, -1.65, .65, .55], [52.9, -1.65, .65, .6], [53.6, -2.05, .1, .65], [56, -2.05, .1, .65],
];
// kapan siapa berbicara (mengikuti transkrip rekaman)
const LINES = {kabayan: [[9.04, 11.4], [17.72, 18.3], [22.38, 24.45], [39.84, 42.4], [50.5, 52.52]], abah: [[11.89, 14.42], [18.85, 20.4], [27.55, 30.4], [44.92, 48.67]]};

// ---------------------------------------------------------------- dunia
const U = {};   // benda dunia yang dianimasikan
const SKY = new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {top: {value: new THREE.Color()}, hor: {value: new THREE.Color()}, cloud: {value: new THREE.Color()}, t: {value: 0}},
  vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 top,hor,cloud; uniform float t;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float v=0.,a=.5; for(int k=0;k<5;k++){ v+=a*n(p); p*=2.03; a*=.5; } return v; }
  void main(){ float y=max(d.y,0.); vec3 c=mix(hor,top,pow(clamp(y*2.4,0.,1.),.7));
    vec2 uv=vec2(atan(d.x,-d.z)*3.+t*.03, y*12.); float k=smoothstep(.45,.7,fbm(uv+fbm(uv*.7)))*smoothstep(.0,.06,y);
    gl_FragColor=vec4(mix(c,cloud,k*.95),1.);
    #include <colorspace_fragment>
  }`});
const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight('#b8d8ff', '#7a5a34', 1), rim = new THREE.DirectionalLight('#bfe0ff', 1.0);
const PLOT = {x0: -.1, x1: 3.5, z0: 1.7, z1: 5.0};
const inPlot = (x, z, m = 0) => x > PLOT.x0 - m && x < PLOT.x1 + m && z > PLOT.z0 - m && z < PLOT.z1 + m;
const PADDIES = [];
function instanced(geo, material, n, place, cast = false) {
  const m = new THREE.InstancedMesh(geo, material, n), d = new THREE.Object3D(); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
  for (let i = 0; i < n; i++) { place(d, i, m); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
  scene.add(m); return m;
}
function tuftGeo(blades, h, spread, w) {
  const v = [], c = [];
  for (let b = 0; b < blades; b++) { const a = b * 2.4, r = spread * (b % 3) / 2, x = Math.cos(a) * r, z = Math.sin(a) * r, hh = h * (.7 + .3 * rnd(b)), lx = Math.cos(a) * h * .35, lz = Math.sin(a) * h * .2;
    v.push(x - w, 0, z, x + w, 0, z, x + lx, hh, z + lz); c.push(.55, .55, .55, .55, .55, .55, 1.15, 1.15, 1.15); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => [0, .8, .6][i % 3]), 3)); return g;
}
const leafMat = color => new THREE.MeshStandardMaterial({color, vertexColors: true, side: THREE.DoubleSide, roughness: .72, envMapIntensity: .5, emissive: color, emissiveIntensity: .1});
function frond(len, wid, color, parent) {   // daun melengkung
  const N = 14, v = [], c = [];
  const pt = (i, s) => { const k = i / N, w = wid * Math.sin(Math.PI * Math.min(.96, k * .92 + .04)) * (i % 2 ? 1 : .72); return [k * len, Math.sin(k * 2.4) * len * .28 - k * k * len * .3, s * w]; };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) { v.push(...pt(i, 0), ...pt(i + 1, 0), ...pt(i, s), ...pt(i, s), ...pt(i + 1, 0), ...pt(i + 1, s)); for (let j = 0; j < 6; j++) { const k = s > 0 ? 1.1 : .82; c.push(k, k, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  return mesh(g, leafMat(color), parent);
}
const sway = [];
function palm(x, z, h, lean) {
  const g = group(scene, x, 0, z); let p = V(0, 0, 0);
  for (let i = 1; i <= 7; i++) { const q = V(lean * (i / 7) ** 2, h * i / 7, 0); rod(p, q, .17 - i * .012, i % 2 ? '#8a6a48' : '#7a5c3e', g); p = q; }
  const c = group(g, p.x, p.y, 0);
  for (let i = 0; i < 9; i++) { const f = group(c); f.rotation.y = i * .7 + rnd(i + x) * .4; const inner = group(f); inner.rotation.z = .25 + rnd(i) * .35; frond(2.1, .34, i % 2 ? '#3f8a36' : '#56a544', inner); }
  for (let i = 0; i < 4; i++) ball(.16, '#b08a2a', c, Math.cos(i * 1.6) * .2, -.18, Math.sin(i * 1.6) * .2);
  sway.push([c, rnd(x * z) * 6]);
}
function banana(x, z, s) {
  const g = group(scene, x, 0, z); g.scale.setScalar(s); cyl(.09, .14, 1.4, '#8fa850', g, 0, .7, 0);
  for (let i = 0; i < 7; i++) { const f = group(g, 0, 1.3 + rnd(i) * .2, 0); f.rotation.y = i * .9; const inn = group(f); inn.rotation.z = .55 + rnd(i + 2) * .5; frond(1.35, .33, i % 2 ? '#5aa83c' : '#74bc48', inn); }
  sway.push([g, x]);
}
function bamboo(x, z) {
  const g = group(scene, x, 0, z);
  for (let i = 0; i < 11; i++) { const bx = (rnd(i + x) - .5) * 1.1, bz = (rnd(i + z) - .5) * .9, h = 2.6 + rnd(i) * 1.8, top = V(bx * 2.1, h, bz * 1.6);
    rod(V(bx, 0, bz), top, .045, i % 2 ? '#8fa23c' : '#a9b64a', g);
    for (let j = 0; j < 6; j++) { const f = group(g, top.x, top.y - j * .18, top.z); f.rotation.set(0, j * 1.3 + i, -.4); frond(.6, .08, '#6fa838', f); } }
  sway.push([g, z]);
}
function house(x, z, wall, roofC, ry = 0) {
  const g = group(scene, x, 0, z); g.rotation.y = ry;
  box(3, 1.8, 2.2, wall, g, 0, .9, 0);
  const s = new THREE.Shape(); s.moveTo(-1.9, 0); s.lineTo(1.9, 0); s.lineTo(0, 1.25); s.closePath();
  mesh(new THREE.ExtrudeGeometry(s, {depth: 2.7, bevelEnabled: false}), roofC, g, 0, 1.8, -1.35);
  box(.7, 1.2, .08, '#6a4426', g, -.6, .6, 1.12); for (const sx of [.45, 1.05]) box(.45, .5, .08, '#3b5a74', g, sx, 1.05, 1.12);
  // pondasi batu, kusen, lis atap, teras
  box(3.14, .22, 2.34, '#8d877e', g, 0, .11, 0);
  for (const sx of [.45, 1.05]) { for (const y of [.77, 1.33]) box(.55, .06, .12, '#8a5a2c', g, sx, y, 1.14); for (const dx of [-.25, 0, .25]) box(.045, .56, .12, '#8a5a2c', g, sx + dx, 1.05, 1.14); box(.6, .06, .16, '#c8c2b4', g, sx, .72, 1.16); }
  for (const dx of [-.39, .39]) box(.08, 1.28, .12, '#8a5a2c', g, -.6 + dx, .64, 1.14); box(.86, .08, .12, '#8a5a2c', g, -.6, 1.28, 1.14); ball(.03, '#e8b93a', g, -.38, .62, 1.18);
  for (const sx of [-1, 1]) { const r = box(2.34, .09, .1, '#6a4426', g, sx * .95, 2.44, 1.37); r.rotation.z = -sx * Math.atan2(1.25, 1.9); }
  cyl(.07, .07, 2.86, '#6a3020', g, 0, 3.06, 0).rotation.x = Math.PI / 2;
  box(3.1, .1, .75, '#a8a29a', g, 0, .05, 1.45); for (const x_ of [-1.45, .05, 1.45]) cyl(.05, .05, 1.45, '#8a5a2c', g, x_, .75, 1.75);
  const aw = box(3.3, .07, 1.0, '#a83c2c', g, 0, 1.58, 1.55); aw.rotation.x = .28;
}
function mountain(x, z, r, h, color, top) {
  const g = new THREE.ConeGeometry(r, h, 160, 60, true), p = g.attributes.position, col = [], a = new THREE.Color(color), b = new THREE.Color(top), dk = new THREE.Color('#2f5a3a');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h + .5, ang = Math.atan2(p.getZ(i), p.getX(i)), e = (1 - y);
    const ridge = Math.abs(Math.sin(ang * 7 + Math.sin(y * 6) * .8)) * .16 + Math.abs(Math.sin(ang * 17 - y * 11)) * .07 + Math.sin(ang * 41 + y * 23) * .025 + Math.sin(ang * 63 - y * 51) * .015, k = 1 + (ridge - .1) * (.25 + e) * Math.min(1, e * 4);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) + Math.sin(ang * 13 + y * 9) * h * .006, p.getZ(i) * k);
    const c = a.clone().lerp(b, clamp((y - .25) * 1.3)); c.lerp(dk, clamp((Math.sin(ang * 29 + y * 17) * Math.sin(y * 31 - ang * 11) - .1) * 1.2) * e); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  mesh(g, surface('#ffffff', 'leaf', {vertexColors: true}), scene, x, h / 2 - 1, z, false);
}
function buildWorld() {
  scene.add(sun, hemi, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, {left: -7, right: 7, top: 7, bottom: -7, far: 70}); rim.position.set(7, 6, -9); scene.add(rim);
  mesh(new THREE.SphereGeometry(300, 32, 24), SKY, scene, 0, 0, 0, false).receiveShadow = false;
  // tanah
  const gtex = canvasTex(512, 512, (g, w) => { g.fillStyle = '#7ea83e'; g.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { g.fillStyle = ['#8db848', '#6f9836', '#9ac452', '#769f3a'][i % 4]; g.beginPath(); g.ellipse(rnd(i) * w, rnd(i + 7000) * w, 2 + rnd(i + 3) * 9, 1 + rnd(i + 4) * 4, 0, 0, 7); g.fill(); } });
  gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(60, 60);
  mesh(new THREE.PlaneGeometry(500, 500), surface('#ffffff', 'grass', {map: gtex}), scene, 0, 0, 0, false).rotation.x = -Math.PI / 2;
  const flat = (w, d, color, x, z, y) => { const o = mesh(new THREE.PlaneGeometry(w, d), color, scene, x, y, z, false); o.rotation.x = -Math.PI / 2; return o; };
  // halaman tanah di depan saung
  const yard = mesh(new THREE.CircleGeometry(2.3, 40), '#c9a06a', scene, -1.6, .008, .5, false); yard.rotation.x = -Math.PI / 2; yard.scale.set(1, .8, 1);
  // petak sawah Abah
  const pw = PLOT.x1 - PLOT.x0, pd = PLOT.z1 - PLOT.z0, cx = (PLOT.x0 + PLOT.x1) / 2, cz = (PLOT.z0 + PLOT.z1) / 2;
  flat(pw, pd, '#b08455', cx, cz, .012);
  for (const [w, d, x, z] of [[pw + .5, .25, cx, PLOT.z0 - .12], [pw + .5, .25, cx, PLOT.z1 + .12], [.25, pd, PLOT.x0 - .12, cz], [.25, pd, PLOT.x1 + .12, cz]]) box(w, .12, d, '#8a6a3c', scene, x, .06, z);
  U.dry = instanced(bladeGeo(8, .2, .08, .01), leafMat('#c8b255'), 420, (d, i) => { d.position.set(lerp(PLOT.x0 + .1, PLOT.x1 - .1, rnd(i)), 0, lerp(PLOT.z0 + .1, PLOT.z1 - .1, rnd(i + 500))); d.scale.setScalar(.6 + rnd(i + 9) * .8); d.rotation.set(0, rnd(i + 2) * 7, 0); });
  U.clods = []; const R = 11, C = 13;   // bongkah hasil cangkulan, muncul baris demi baris
  U.furrow = instanced(new THREE.IcosahedronGeometry(.13, 0), mat('#6b4125'), R * C * 2, (d, i) => {
    const r = Math.floor(i / (C * 2)), c = (i % (C * 2)) / 2, sn = r % 2 ? C - 1 - c : c;
    const o = {p: V(PLOT.x0 + .15 + (sn + .5) / C * (pw - .3) + (rnd(i) - .5) * .1, .045, PLOT.z0 + (r + .5) / R * pd + (rnd(i + 1) - .5) * .12), r: V(rnd(i + 2) * 3, rnd(i + 3) * 3, rnd(i + 4) * 3), s: .65 + rnd(i + 5) * .65};
    U.clods.push(o); d.position.copy(o.p); d.scale.setScalar(0); }, true);
  U.wet = flat(pw, pd, '#7a4c2c', cx, cz, .016);
  U.rice = instanced(bladeGeo(14, .66, .1, .014), leafMat('#ffffff'), 520, (d, i) => { const c = i % 26, r = Math.floor(i / 26); d.position.set(PLOT.x0 + .12 + c / 25 * (pw - .24), 0, PLOT.z0 + .1 + r / 19 * (pd - .2)); d.scale.setScalar(.001); });
  U.grain = instanced(new THREE.SphereGeometry(.028, 6, 5), mat('#f2c43c', {emissive: '#6a4a00'}), 520 * 3, d => d.scale.setScalar(0));
  // petak-petak sawah lain (terasering) dengan pematang dan air
  const cells = [];
  for (let ix = -5; ix <= 5; ix++) for (let iz = -7; iz <= 2; iz++) {
    const x = ix * 4.2 + 1.6, z = iz * 3.7 + 3.4;
    if (z > -8 && z < 8.5 && x > -8 && x < 6.5) continue; if (z <= -8 && z > -12 && Math.abs(x) < 10) continue;
    cells.push([x, z]);
  }
  cells.forEach(([x, z], k) => { flat(3.8, 3.3, k % 3 ? '#8fc04a' : '#78b4c8', x, z, .01 + (k % 5) * .001); box(4.2, .14, .2, '#8a7440', scene, x, .07, z + 1.75); box(.2, .14, 3.7, '#8a7440', scene, x + 2, .07, z); });
  instanced(bladeGeo(14, .42, .12, .016), leafMat('#74aa32'), cells.length * 56, (d, i) => { const [x, z] = cells[Math.floor(i / 56)], j = i % 56; d.position.set(x - 1.6 + (j % 8) * .45 + rnd(i) * .1, 0, z - 1.35 + Math.floor(j / 8) * .45 + rnd(i + 1) * .1); d.scale.setScalar(.7 + rnd(i + 2) * .6); d.rotation.set(0, rnd(i) * 7, 0); });
  instanced(bladeGeo(16, .24, .13, .011), leafMat('#86b23c'), 3600, (d, i) => { let x = -10 + rnd(i) * 18, z = -7 + rnd(i + 8000) * 15; const onYard = Math.hypot((x + 1.6), (z - .5) / .8) < 2.25; d.position.set(x, 0, z); d.rotation.set(0, rnd(i + 3) * 7, 0); d.scale.setScalar(inPlot(x, z, .3) || onYard ? .001 : .6 + rnd(i + 4)); });
  const flowerC = ['#fff6d8', '#ffd23c', '#ff7a8a', '#c28aff'];
  for (let k = 0; k < 4; k++) instanced(new THREE.IcosahedronGeometry(.035, 0), mat(flowerC[k]), 60, (d, i) => { let x = -6 + rnd(i + k * 99) * 11, z = -3 + rnd(i + k * 71) * 10; d.position.set(x, .14, z); d.scale.setScalar(inPlot(x, z, .3) || Math.hypot(x + 1.6, (z - .5) / .8) < 2.3 ? 0 : 1); });
  // saung
  const s = group(scene, SAUNG.x, 0, SAUNG.z);
  for (const x of [-1.15, 1.15]) for (const z of [-.75, .65]) { cyl(.07, .08, 2.6, '#c99a4a', s, x, 1.3, z); for (const y of [.25, 1.6]) cyl(.085, .085, .05, '#8a6428', s, x, y, z); }
  for (let i = 0; i < 16; i++) box(.15, .08, 1.55, i % 2 ? '#c7a15c' : '#b58d4a', s, -1.16 + i * .155, .56, -.05);
  for (let i = 0; i < 12; i++) cyl(.032, .032, 1.5, i % 2 ? '#d2ae62' : '#bd9650', s, -1.05 + i * .19, 1.02, -.78);
  cyl(.04, .04, 2.3, '#a9823e', s, 0, 1.55, -.76).rotation.z = Math.PI / 2;
  for (let l = 0; l < 4; l++) { const y = 2.55 + l * .25, w = 1.75 - l * .4, c = l % 2 ? '#8a6a34' : '#a4803e';
    const roof = mesh(new THREE.ConeGeometry(w, .5, 4, 1, true), mat(c, {side: THREE.DoubleSide}), s, 0, y, -.05); roof.rotation.y = Math.PI / 4; }
  instanced(tuftGeo(12, .24, .09, .007), leafMat('#c8a256'), 150, (d, i) => { const side = i % 3, k = (Math.floor(i / 3) / 49) * 2.4 - 1.2;
    d.position.set(SAUNG.x + (side === 0 ? k : side === 1 ? -1.22 : 1.22), 2.34, SAUNG.z - .05 + (side === 0 ? 1.2 : k)); d.rotation.set(Math.PI, 0, 0); });
  // kentongan
  const kt = group(scene, SAUNG.x + 1.28, 1.6, SAUNG.z + .68); cyl(.11, .11, .55, '#7a5024', kt, 0, 0, 0); box(.05, .32, .03, INK, kt, 0, 0, .11); sway.push([kt, 2]);
  // meja, kastrol nasi liwet, lauk
  const t = U.table = group(scene, -1.35, 0, 1.55);
  cyl(.5, .5, .07, '#a9743c', t, 0, .5, 0, 24); for (const [x, z] of [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]]) cyl(.035, .035, .5, '#7a5024', t, x, .25, z);
  const banana_ = mesh(new THREE.CircleGeometry(.44, 24), '#4f9a3a', t, 0, .54, 0, false); banana_.rotation.x = -Math.PI / 2; banana_.scale.set(1, .8, 1);
  hull(cyl(.2, .16, .2, '#8d98a4', t, -.08, .66, -.05, 24), .012); ball(.18, '#fffaf0', t, -.08, .75, -.05, 1, .5, 1);
  for (let i = 0; i < 26; i++) ball(.018, i % 4 ? '#fffdf4' : '#ffd86a', t, -.08 + (rnd(i) - .5) * .28, .82 + rnd(i + 1) * .03, -.05 + (rnd(i + 2) - .5) * .28);
  for (let i = 0; i < 3; i++) ball(.05, '#c8862c', t, .2 + i * .02, .58, -.12 + i * .11, 2.2, .5, .7);
  ball(.07, '#c8301c', t, .1, .58, .24, 1, .5, 1); for (let i = 0; i < 3; i++) cyl(.02, .012, .22, '#3f8a2c', t, -.3 + i * .05, .58, .2).rotation.z = 1.4;
  U.lid = group(t, -.08, .79, -.05); hull(mesh(new THREE.SphereGeometry(.21, 20, 10, 0, 7, 0, 1.25), '#aab4be', U.lid, 0, -.08, 0), .012); ball(.035, INK, U.lid, 0, .14, 0);
  const puff = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const sprite = (tex, p = scene, depth = true) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, transparent: true, depthWrite: false, depthTest: depth, fog: false})); p.add(o); o.visible = false; return o; };
  U.steam = Array.from({length: 7}, () => sprite(puff)); U.dust = Array.from({length: 26}, () => { const o = sprite(puff); o.material.color.set('#d9b27c'); return o; });
  U.dirt = Array.from({length: 30}, () => ball(.05, '#6b4125', scene, 0, -1, 0));
  // tikar & kopi Abah
  U.cup = group(scene); cyl(.07, .06, .13, '#f4ecdc', U.cup, 0, 0, 0, 14); cyl(.062, .062, .01, '#3a2010', U.cup, 0, .066, 0, 14); mesh(new THREE.TorusGeometry(.04, .012, 6, 14), '#f4ecdc', U.cup, .085, 0, 0);
  // cangkul
  const hoe = U.hoe = group(scene); cyl(.028, .032, 1.15, '#a8743e', hoe, 0, .42, 0); hull(box(.26, .24, .035, '#8e9aa6', hoe, 0, 1.03, .09), .01).rotation.x = .9;
  // peti harta
  const chest = U.chest = group(scene, 1.6, 0, 2.6);
  const wood = '#8a5524'; hull(box(.8, .4, .5, wood, chest, 0, .2, 0), .016); for (const x of [-.26, .26]) box(.07, .42, .52, '#e8b93a', chest, x, .2, 0);
  const lid = U.chestLid = group(chest, 0, .4, -.25); const lm = mesh(new THREE.CylinderGeometry(.25, .25, .8, 16, 1, false, 0, Math.PI), mat(wood, {side: THREE.DoubleSide}), lid, 0, 0, .25); lm.rotation.z = Math.PI / 2; hull(lm, .016);
  U.coins = Array.from({length: 46}, (_, i) => { const c = cyl(.07, .07, .022, mat('#ffd23c', {emissive: '#8a6400'}), chest, (rnd(i) - .5) * .62, .41 + rnd(i + 3) * .12, (rnd(i + 9) - .5) * .36, 12); c.rotation.set(rnd(i) - .5, 0, rnd(i + 1) - .5); return c; });
  const glow = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(255,240,150,.85)'); r.addColorStop(1, 'rgba(255,200,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  U.glow = sprite(glow, scene); U.glow.material.blending = THREE.AdditiveBlending;
  const star = canvasTex(64, 64, g => { g.translate(32, 32); g.fillStyle = '#fff6b0'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 8 : 29, a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); g.fill(); });
  U.stars = Array.from({length: 14}, () => sprite(star));
  // sandal jepit (isi "harta")
  U.sandal = group(scene, 1.25, .1, 4.15); hull(box(.3, .06, .62, '#3f8ad0', U.sandal, 0, 0, 0), .014); rod(V(0, .03, .14), V(-.12, .06, -.08), .018, '#e8d24a', U.sandal); rod(V(0, .03, .14), V(.12, .06, -.08), .018, '#e8d24a', U.sandal);
  // simbol komik
  const sym = (txt, color, w = 256) => canvasTex(w, 256, (g, W_) => { g.font = '900 200px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 26; g.strokeText(txt, W_ / 2, 138); g.fillStyle = color; g.fillText(txt, W_ / 2, 138); });
  U.z = Array.from({length: 3}, () => sprite(sym('Z', '#bfe4ff'), scene, false));
  U.bang = sprite(sym('!', '#ff5a3c'), scene, false); U.bang2 = sprite(sym('!!', '#ff5a3c'), scene, false); U.q = sprite(sym('?', '#ffd23c'), scene, false);
  U.sweat = Array.from({length: 4}, () => ball(.035, new THREE.MeshBasicMaterial({color: '#8fd8ff'}), scene, 0, -1, 0, .7, 1.2, .7));
  U.broken = sprite(canvasTex(256, 256, g => { g.translate(128, 130); const half = (s) => { g.save(); g.translate(s * 14, 0); g.rotate(s * .14); g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(s * 40, -108, s * 118, -48, s * 70, 14); g.lineTo(0, 92); g.lineTo(s * 18, 40); g.lineTo(-s * 4, 6); g.lineTo(s * 14, -18); g.closePath(); g.fillStyle = '#ff4a5a'; g.fill(); g.lineWidth = 10; g.strokeStyle = INK; g.stroke(); g.restore(); }; half(-1); half(1); }), scene, false);
  // kalender tiga bulan
  U.cal = [1, 2, 3].map(n => { const tex = canvasTex(256, 300, g => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 256, 300); g.fillStyle = '#d63c2c'; g.fillRect(0, 0, 256, 82); g.fillStyle = '#fff'; g.font = '900 52px sans-serif'; g.textAlign = 'center'; g.fillText('BULAN', 128, 60); g.fillStyle = INK; g.font = '900 170px sans-serif'; g.fillText(n, 128, 255); g.strokeStyle = INK; g.lineWidth = 12; g.strokeRect(6, 6, 244, 288); });
    const o = mesh(new THREE.PlaneGeometry(.46, .54), new THREE.MeshBasicMaterial({map: tex, fog: false}), scene, 0, -5, 0, false); return o; });
  // latar: gunung, bukit, rumah, pohon
  mountain(-14, -95, 46, 36, '#5f8f7e', '#8fa9c4'); mountain(34, -105, 40, 27, '#6c9a8a', '#9ab4cc'); mountain(-62, -85, 36, 20, '#5f8a60', '#7fa478'); mountain(60, -80, 34, 17, '#5f8a60', '#7fa478');
  for (let i = 0; i < 46; i++) { const x = -52 + i * 2.35 + rnd(i) * 1.6, z = -34 - rnd(i + 5) * 9, s_ = .9 + rnd(i + 6) * 1.1; cyl(.12, .18, 1.4 * s_, '#6a4a30', scene, x, .7 * s_, z, 6); foliage(scene, x, 2.05 * s_, z, 1.45 * s_, ['#4c8a3a', '#62a044', '#417a38'][i % 3], 70, i * 7 + 1); }
  house(-9.5, -13, '#e8dcc0', '#b8482e', .3); house(8.5, -16, '#c8dce0', '#a83c2c', -.35); house(2, -24, '#e8c8a0', '#8a3426', .1);
  for (const [x, z, h, l] of [[-6.2, -4.4, 4.4, .9], [-5.4, -8, 5.2, -.8], [5.4, -6.5, 4.8, 1.0], [7.2, -2, 4.2, .7], [-9, 1, 5, -.6], [9, -10, 5.4, -.9], [-3.6, -11, 4.6, .8]]) palm(x, z, h, l);
  banana(-4.6, -2.6, 1.15); banana(-5.2, -.6, .9); banana(4.6, -3.4, 1.05); banana(-1.2, -5.6, 1.0);
  bamboo(3.2, -8.5); bamboo(-8, -6); bamboo(10, -4);
  for (let i = 0; i < 14; i++) { const x = -5 + i * .75; cyl(.035, .04, .65, '#b98a44', scene, x, .32, -3.55); if (i) for (const y of [.25, .5]) box(.76, .05, .03, '#c89a50', scene, x - .375, y, -3.55); }
  // kerbau
  const kb = U.kerbau = group(scene, 4.35, 0, 1.7); kb.rotation.y = -1.0; kb.scale.setScalar(.82);
  const grey = '#6d6670';
  hull(ball(.6, grey, kb, 0, .9, 0, .95, .9, 1.45), .03);
  for (const [x, z] of [[-.34, -.5], [.34, -.5], [-.34, .5], [.34, .5]]) { cyl(.11, .09, .7, grey, kb, x, .36, z); cyl(.11, .12, .1, INK, kb, x, .05, z); }
  const hd = U.kbHead = group(kb, 0, 1.15, .82);
  hull(ball(.3, grey, hd, 0, 0, .12, 1, 1, 1.15), .025); ball(.2, '#a89aa0', hd, 0, -.14, .38, 1.1, .8, .8);
  for (const s_ of [-1, 1]) { ball(.035, INK, hd, s_ * .09, -.1, .53); ball(.07, '#fff', hd, s_ * .14, .08, .4); ball(.035, INK, hd, s_ * .14, .08, .465); ball(.12, grey, hd, s_ * .34, .04, .02, 1.3, .55, .6);
    const horn = new THREE.CubicBezierCurve3(V(s_ * .14, .22, .08), V(s_ * .55, .25, .05), V(s_ * .72, .45, -.05), V(s_ * .55, .68, -.12)); mesh(new THREE.TubeGeometry(horn, 14, .055, 8), '#e8dcc0', hd); }
  U.tail = group(kb, 0, 1.15, -.84); rod(V(0, 0, 0), V(0, -.62, -.16), .035, grey, U.tail); ball(.08, INK, U.tail, 0, -.66, -.17);
  // ayam, burung, kupu-kupu
  U.chickens = [0, 1, 2].map(i => { const g = group(scene); const c = ['#f4ecdc', '#c87830', '#8a4a20'][i]; ball(.15, c, g, 0, .2, 0, 1, 1, 1.3); const h = group(g, 0, .34, .17); ball(.075, c, h, 0, 0, 0); ball(.03, '#d83020', h, 0, .08, 0); ball(.025, '#e8a020', h, 0, -.01, .08); frond(.24, .07, '#5a3a20', group(g, 0, .25, -.16)).rotation.y = Math.PI / 2; for (const s_ of [-.06, .06]) cyl(.01, .01, .12, '#d8901c', g, s_, .06, 0); return {g, h}; });
  U.birds = Array.from({length: 7}, () => { const g = group(scene), w = [-1, 1].map(s_ => { const p = group(g); box(.34, .02, .11, '#f4f4f8', p, s_ * .17, 0, 0); return p; }); ball(.07, '#f4f4f8', g, 0, 0, 0, 1, 1, 2); return {g, w}; });
  U.fly = Array.from({length: 6}, (_, i) => { const g = group(scene), w = [-1, 1].map(s_ => { const p = group(g); ball(.032, new THREE.MeshBasicMaterial({color: ['#ffd23c', '#ff7ab0', '#7ac8ff'][i % 3]}), p, s_ * .045, 0, 0, 1, .12, 1.2); return p; }); return {g, w}; });
  U.perch = group(scene); ball(.09, '#ffcc30', U.perch, 0, .08, 0, 1, 1, 1.3); ball(.06, '#ffcc30', U.perch, 0, .18, .08); ball(.025, '#e87820', U.perch, 0, .17, .15); ball(.012, INK, U.perch, .035, .2, .12);
}

// ---------------------------------------------------------------- aksesori karakter
function accessories() {
  const k = U.kab, a = U.abah;
  // Kabayan: ikat kepala batik + sarung diselempangkan
  const ik_ = group(k.headTop, k.G.neck[0] * 0, 0, 0);
  const band = mesh(new THREE.TorusGeometry(.9, .15, 10, 36), '#5a3418', ik_, 0, .66, 0); band.rotation.x = Math.PI / 2; band.scale.set(1.02, .98, 1.4);
  for (let i = 0; i < 18; i++) { const an = i / 18 * 6.283; ball(.05, '#e8c87a', ik_, Math.cos(an) * 1.05, .66, Math.sin(an) * 1.0); }
  const top = ball(.72, '#6a3e1c', ik_, 0, .8, -.04, 1.12, .48, 1.05); inkHull(top, .05);
  for (const [x, r] of [[.7, -.7], [.95, -1.2]]) { const c = mesh(new THREE.ConeGeometry(.18, .6, 8), '#5a3418', ik_, x, .98, -.45); c.rotation.z = r; }
  const sarungTex = canvasTex(128, 32, g => { g.fillStyle = '#2c6a5a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#d8c060'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 3, 32); g.fillStyle = '#a83c2c'; g.fillRect(0, 8, 128, 4); g.fillRect(0, 22, 128, 4); });
  sarungTex.wrapS = sarungTex.wrapT = THREE.RepeatWrapping; sarungTex.repeat.set(3, 1);
  const sm = new THREE.MeshToonMaterial({map: sarungTex, gradientMap: grad});
  const sar = mesh(new THREE.TorusGeometry(.54, .13, 10, 40), sm, k.torso, 0, .2, 0); sar.rotation.x = Math.PI / 2; sar.scale.set(1.04, .8, 1.25);   // sarung dililit di pinggang (tidak memotong lengan)
  // Abah: peci hitam + sarung di pinggang
  const pc = group(a.headTop, 0, .98, -.04); inkHull(cyl(.66, .76, .62, '#1c1a24', pc, 0, .08, 0, 28), .05); pc.scale.set(1.08, 1, 1); pc.rotation.z = -.05;
  const s2 = sarungTex.clone(); s2.repeat.set(5, 3); s2.needsUpdate = true;
  const low = mesh(new THREE.CylinderGeometry(.74, .9, 1.25, 26, 1, true), new THREE.MeshToonMaterial({map: s2, gradientMap: grad, side: THREE.DoubleSide, color: '#e8c0a0'}), a.torso, 0, -.45, 0); low.scale.z = .75; inkHull(low, .02);
}

// ---------------------------------------------------------------- kamera: [mulai, selesai, posisiA, sasaranA, posisiB, sasaranB, fov]
const SHOTS = [
  [0, 3.65, [3.5, 8.5, 17], [-1, 3.2, -14], [-1.6, 2.1, 3.7], [-2.6, 1.05, -1.3], 44],
  [3.65, 5.7, [-3.1, 2.0, 2.2], [-2.6, 1.05, -1.3], [-2.25, 1.55, 1.0], [-2.3, 1.05, -1.3], 40],
  [5.7, 8.85, [1.3, 1.6, 5.2], [-2.3, 1.05, .1], [-.2, 1.7, 5.3], [-1.5, 1.0, .35], 42],
  [8.85, 11.75, [-.45, 1.35, 3.6], [-.9, .95, .55], [-.65, 1.0, 2.75], [-.92, .93, .55], 42],
  [11.75, 14.9, [-.3, 2.0, 4.6], [-1.3, .95, .8], [-1.05, 1.55, 3.55], [-1.38, .8, 1.3], 42],
  [14.9, 17.45, [-.8, 1.45, 2.35], [-.9, 1.3, .55], [-.9, 1.35, 4.9], [-.92, 1.25, .55], 30],
  [17.45, 18.75, [-.6, .35, 4.0], [-.9, 1.2, .55], [-.75, .45, 3.3], [-.9, 1.75, .55], 46],
  [18.75, 21.1, [-.2, 1.75, 4.7], [-1.35, 1.1, .6], [.15, 1.55, 4.0], [-1.3, 1.1, .6], 40],
  [21.1, 24.9, [1.2, 1.25, 4.6], [-.7, .95, .9], [-.3, .8, 3.9], [-.45, .75, 1.1], 40],
  [24.9, 27.5, [.9, 1.9, 4.9], [-1.1, 1.15, .9], [-.35, 1.6, 4.0], [-.95, 1.3, 1.0], 40],
  [27.5, 29.05, [1.0, 1.6, 4.6], [-1.0, 1.2, 1.0], [.5, 1.5, 3.9], [-1.0, 1.25, 1.0], 40],
  [29.05, 30.95, [-1.2, 2.9, 8.0], [.9, .95, 1.8], [1.4, 2.0, 6.6], [1.45, .9, 2.4], 46],
  [30.95, 32.4, [-.45, 1.45, 3.1], [-.55, 1.25, .95], [-.5, 1.4, 2.6], [-.55, 1.28, .95], 40],
  [32.4, 34.0, [-2.7, 2.1, 3.2], [-.1, .8, 1.6], [-1.2, 2.0, 6.0], [.7, .7, 2.3], 46],
  [34.0, 37.15, [6.4, 3.0, 7.4], [1.3, .5, 3.0], [-2.4, 4.6, 8.6], [1.4, .3, 3.0], 42],
  [37.15, 39.65, [1.7, 2.6, 7.2], [1.3, .7, 3.4], [2.3, 6.0, 12.0], [1.4, .4, 2.8], 44],
  [39.65, 42.75, [2.1, 1.7, 7.4], [1.2, .7, 3.9], [.8, 1.25, 6.5], [1.2, 1.2, 3.7], 40],
  [42.75, 44.85, [-1.2, 1.55, 2.7], [-2.65, .98, -.8], [-1.95, 1.4, 1.75], [-2.7, 1.05, -.8], 40],
  [44.85, 47.35, [1.8, 2.3, 6.3], [-.3, 1.1, 1.7], [.4, 2.6, 7.2], [.3, .8, 2.2], 44],
  [47.35, 49.1, [4.6, 1.1, 7.0], [.8, .6, 2.6], [-.2, 3.1, 8.0], [-.3, .9, .8], 46],
  [49.1, 50.45, [-.1, 1.5, 4.3], [-.35, 1.2, 1.1], [-.25, 1.35, 3.0], [-.35, 1.25, 1.1], 40],
  [50.45, 52.8, [.4, 1.55, 4.6], [-.4, 1.1, 1.1], [-.5, 1.45, 3.9], [-.35, 1.18, 1.1], 40],
  [52.8, 54.2, [.2, 1.7, 4.7], [-.7, .9, 1.0], [-.2, 2.7, 4.6], [-1.0, .45, 1.0], 44],
  [54.2, 56.0, [-.2, 3.0, 5.0], [-1.05, .5, .9], [3.0, 7.5, 16], [-1.5, 2.6, -12], 46],
];

// ---------------------------------------------------------------- frame
let ENV = null, post = null;
const prev = {};
const DIST = new Map();
function distAt(path, t) {
  let d = DIST.get(path);
  if (!d) { d = [0]; let a = pathAt(path, 0); for (let i = 1; i <= 60 * 48; i++) { const b = pathAt(path, i / 48), m = Math.hypot(b.x - a.x, b.z - a.z); d.push(d[i - 1] + (m < .5 ? m : 0)); a = b; } DIST.set(path, d); }
  const i = clamp(t * 48, 0, d.length - 2), j = Math.floor(i); return lerp(d[j], d[j + 1], i - j);
}
function walkCycle(s, path, t, u) {
  const sp = (distAt(path, t + .06) - distAt(path, t - .06)) / .12;
  if (sp < .08 || Math.abs(s.lie) > .3) return;
  const k = clamp(sp / .5), A = .85, ph = distAt(path, t) / (4 * A * u);
  const foot = o => { const p = (ph + o) % 1; return p < .5 ? [A - 4 * A * p, 0] : [-A + 4 * A * (p - .5), Math.sin((p - .5) * 2 * Math.PI) * .6]; };
  const [zl, yl] = foot(0), [zr, yr] = foot(.5);
  s.fl = [s.fl[0], s.fl[1] + yl * k, s.fl[2] + zl * k]; s.fr = [s.fr[0], s.fr[1] + yr * k, s.fr[2] + zr * k];
  s.hop += Math.abs(Math.sin(ph * 2 * Math.PI)) * .09 * k; s.lean += .09 * k; s.side += Math.sin(ph * 2 * Math.PI) * .04 * k;
  s.hl = [s.hl[0], s.hl[1], s.hl[2] - zl * .55 * k]; s.hr_ = [s.hr_[0], s.hr_[1], s.hr_[2] - zr * .55 * k];
}
function lookAt_(s, other, w) {
  let d = Math.atan2(other.x - s.x, other.z - s.z) - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
  s.hy += clamp(d, -.65, .65) * w; s.twist += clamp(d, -.3, .3) * w * .5;
}
function talk(name, s, t) {
  if (!LINES[name].some(([a, b]) => t >= a && t < b)) return;
  const e = ENV[Math.floor(t * 30 + 1e-6)] || 0; s.talk = e > .16 ? (Math.floor(t * 24 / 2.5) % 3 ? 2 : 1) : 1;
  s.hp += (e - .3) * .12; s.squash += e * .02;
}
window.renderAt = t => {
  const k = U.kab, a = U.abah;
  // waktu hari: pagi -> siang -> senja -> pagi cerah
  const dusk = ease(seg(t, 34.2, 37)) * (1 - ease(seg(t, 42.6, 43.0))), ripe = ease(seg(t, 45.0, 47.6));
  const C = (x, y, w) => new THREE.Color(x).lerp(new THREE.Color(y), w);
  SKY.uniforms.top.value.copy(C('#3f8fe0', '#4a4a90', dusk)); SKY.uniforms.hor.value.copy(C('#cfeaf8', '#ffa860', dusk)); SKY.uniforms.cloud.value.copy(C('#ffffff', '#ffd2a8', dusk)); SKY.uniforms.t.value = t + dusk * 30;
  scene.fog = new THREE.Fog(C('#bfe0f6', '#f0a070', dusk), 34, 190);
  sun.color.copy(C('#ffe6b8', '#ffc080', dusk)); sun.intensity = 3.1 - .6 * dusk; scene.environmentIntensity = 1 - .45 * dusk; hemi.intensity = .92 - .2 * dusk; rim.color.copy(C('#cfe6ff', '#ffb060', dusk)); rim.intensity = .8 + .6 * dusk;
  sun.position.set(lerp(-6, 9, ease(seg(t, 34, 39.6)) * (t < 42.7 ? 1 : 0)), lerp(11, 5, dusk), 8);
  FACE_TINT.set('#ffffff').lerp(new THREE.Color('#ffd8b8'), dusk * .7);
  for (const [o, p] of sway) o.rotation.z = .028 * Math.sin(t * 1.4 + p);

  // pose dasar (kepala & lengan tertinggal sedikit supaya luwes)
  const soft = (keys, t) => { const p = poseAt(keys, t), lag = poseAt(keys, t - .07); p.hp = lag.hp; p.hy = lag.hy; p.hr = lag.hr; p.hl = lag.hl; p.hr_ = lag.hr_; return p; };
  let s = soft(kabayanKeys, t); Object.assign(s, pathAt(kabayanPath, t)); s.talk = 0;
  let q = soft(abahKeys, t); Object.assign(q, pathAt(abahPath, t)); q.talk = 0;
  walkCycle(s, kabayanPath, t, k.u); walkCycle(q, abahPath, t, a.u);
  const digging = (t >= 33.9 && t < 37.2);
  let swing = 0;
  if (digging) { const c = (t * 2.3) % 1; swing = c < .55 ? ease(c / .55) : 1 - ease((c - .55) / .22);   // 0 = mengenai tanah, 1 = terangkat
    Object.assign(s, {face: t < 35.9 ? 'grin' : 'shout', lean: lerp(.55, -.1, swing), crouch: lerp(.55, .1, swing), hp: lerp(.1, -.1, swing), fl: [-.15, 0, .5], fr: [.15, 0, -.45]}); }
  if (t >= 37.2 && t < 39.6) { s.squash += .05 * Math.sin(t * 9); s.lean = .42 + .04 * Math.sin(t * 9); s.crouch = .35; s.hp = -.2; }
  if (t >= 8.95 && t < 11.75) { s.sway = .05 * Math.sin(t * 24); s.side += .04 * Math.sin(t * 9); s.br = [s.br[0] + .18 * Math.cos(t * 7), s.br[1] + .15 * Math.sin(t * 7), s.br[2]]; }
  if (t >= 14.98 && t < 17.45) s.sway = .06 * Math.sin(t * 34);
  if (t >= 53.6 && t < 54.4) s.y += .35 * Math.abs(Math.sin((t - 53.6) * 8)) * (54.4 - t);
  if (!digging && Math.abs(s.lie) < .1 && t > 6.5) lookAt_(s, q, (t > 49 && t < 50.4) || (t > 29.7 && t < 30.9) || (t > 39.6 && t < 40.7) ? 0 : .7);
  if (t > 7 && (t < 33 || t >= 44.85)) lookAt_(q, s, (t >= 27.45 && t < 29.05) ? .2 : .75);
  if (t >= 53.9) { q.hop += .2 * Math.abs(Math.sin(t * 11)); q.talk = Math.floor(t * 9) % 2 ? 2 : 1; }
  talk('kabayan', s, t); talk('abah', q, t);

  // titik di ruang karakter -> dunia
  const W_ = (c, x, y, z) => V(c.x + x * Math.cos(c.yaw) + z * Math.sin(c.yaw), c.y + y, c.z - x * Math.sin(c.yaw) + z * Math.cos(c.yaw));
  const D_ = (c, x, y, z) => V(x * Math.cos(c.yaw) + z * Math.sin(c.yaw), y, -x * Math.sin(c.yaw) + z * Math.cos(c.yaw)).normalize();
  const hoe = U.hoe, up = V(0, 1, 0);
  const H_ = (pos, dir) => ({pos, q: new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize())});
  const at = (h, y) => V(0, y, 0).applyQuaternion(h.q).add(h.pos);
  const blendH = (x, y, k_) => ({pos: x.pos.clone().lerp(y.pos, k_), q: x.q.clone().slerp(y.q, k_)});
  const shoulder = c => H_(W_(c, .22, .82, .26), D_(c, .12, .72, -.68));
  const offerH = c => H_(W_(c, -.2, .66, .46), D_(c, .9, .38, .12));
  const rest = H_(V(-2.95, 1.0, .1), V(.06, -1, .04));
  const lean_ = c => H_(W_(c, .06, .96, .36), D_(c, 0, -1, .1));
  let hh, grips = [];   // grips: [karakter, tangan 'wl'/'wr', posisi pada gagang, bobot]
  if (t < 9.1) { const k_ = ease(seg(t, 7.6, 8.1)); hh = blendH(shoulder(q), offerH(q), k_); grips = [['q', 'r', lerp(0, .3, k_), 1]]; }
  else if (t < 19.25) { const k_ = ease(seg(t, 9.1, 9.5)); hh = blendH(offerH(q), rest, k_); grips = [['q', 'r', .3, 1 - seg(t, 9.4, 9.65)]]; }
  else if (t < 19.95) { const k_ = ease(seg(t, 19.25, 19.75)); hh = blendH(rest, offerH(q), k_); grips = [['q', 'r', .3, seg(t, 19.2, 19.35)]]; }
  else if (t < 32.45) { const k_ = ease(seg(t, 19.95, 20.45)); hh = blendH(offerH(q), lean_(s), k_);
    const lm = (t >= 22.35 && t < 24.5) || (t >= 27.4 && t < 32.45);
    grips = [['q', 'r', .3, 1 - seg(t, 20.1, 20.4)], ['s', 'r', 0, seg(t, 19.95, 20.3) * (t >= 23.15 && t < 24.5 ? 0 : 1)], ['s', 'l', .1, seg(t, 19.95, 20.3) * (lm && !(t >= 23.15 && t < 24.5) ? 0 : (t >= 22.35 && t < 23.15 ? 0 : 1))]]; }
  else if (t < 33.9) { hh = blendH(lean_(s), shoulder(s), ease(seg(t, 32.45, 32.7))); grips = [['s', 'r', 0, 1]]; }
  else if (t < 37.2) { const th = lerp(2.3, -.25, swing);
    const piv = W_(s, 0, lerp(.66, 1.12, swing), lerp(.38, .12, swing));
    hh = H_(piv, D_(s, 0, Math.cos(th), Math.sin(th))); grips = [['s', 'r', .02, 1], ['s', 'l', .34, 1]]; }
  else if (t < 39.55) { hh = blendH(H_(W_(s, 0, .7, .4), D_(s, 0, -.6, .8)), lean_(s), ease(seg(t, 37.2, 37.6))); grips = [['s', 'r', 0, 1], ['s', 'l', .1, 1]]; }
  else { hh = H_(V(2.35, .07, 3.9), V(1, 0, .35)); }
  hoe.position.copy(hh.pos); hoe.quaternion.copy(hh.q);
  for (const [who, hand, y, w] of grips) { const c = who === 's' ? s : q; c['t' + hand] = at(hh, y); c['w' + hand] = w; }

  // tutup kastrol diangkat oleh tangan Abah
  const open = ease(seg(t, 12.15, 12.65)) * (1 - ease(seg(t, 17.1, 17.6))), reach = seg(t, 11.8, 12.15) * (1 - seg(t, 17.6, 17.9));
  const closedL = V(-.08, .79, -.05), openL = V(-.52, .92, .12);
  U.lid.position.copy(closedL).lerp(openL, open); U.lid.position.y += Math.sin(open * Math.PI) * .12; U.lid.rotation.set(0, 0, open * .75);
  if (reach > 0) { U.table.updateMatrixWorld(); q.tr = U.table.localToWorld(V(0, .14, 0).applyEuler(U.lid.rotation).add(U.lid.position)); q.wr = reach; }

  // cangkir kopi: pangkuan <-> mulut
  const sipping = t >= 33 && t < 44.8;
  let cupP = null;
  if (sipping) { const up_ = ease(clamp(Math.sin(t * 1.7) * 2)) * (t > 43 && t < 44.8 ? 0 : 1); cupP = W_(q, .14, .86, .4).lerp(W_(q, .03, 1.2, .36), up_); q.tr = cupP; q.wr = 1; q.face = up_ > .6 ? 'laugh' : q.face === 'grin' ? 'grin' : 'smirk'; q.hp -= up_ * .08; }

  k.apply(s, t); a.apply(q, t);
  U.cup.visible = sipping; if (sipping) U.cup.position.copy(a.hand(1)).add(V(.0, .07, .03));
  U.blob[0].position.set(s.x - (s.lie ? s.lie * .65 : 0) * Math.cos(s.yaw), (s.y > .3 ? .62 : .03), s.z + (s.lie ? s.lie * .65 : 0) * Math.sin(s.yaw)); U.blob[0].scale.set(1 + Math.abs(s.lie) * 1.2, 1, 1); U.blob[0].rotation.z = s.yaw;
  U.blob[1].position.set(q.x, .03, q.z);

  // tanah tercangkul
  const dug = seg(t, 34.0, 37.1), green = seg(t, 44.9, 46.0);
  const d = new THREE.Object3D();
  U.clods.forEach((c, i) => { const g = ease(clamp(dug * U.clods.length * 1.02 - i)) * (1 - ease(seg(t, 45.0, 46.6))); d.position.copy(c.p); d.rotation.set(c.r.x, c.r.y, c.r.z); d.scale.set(c.s * g, c.s * g * .65, c.s * g); d.updateMatrix(); U.furrow.setMatrixAt(i, d.matrix); });
  U.furrow.instanceMatrix.needsUpdate = true;
  U.wet.visible = dug > 0; U.wet.scale.y = Math.max(.001, dug); U.wet.position.z = PLOT.z0 + (PLOT.z1 - PLOT.z0) * dug / 2;
  U.dry.visible = dug < .5;
  // padi tumbuh lalu menguning (gelombang dari belakang ke depan)
  const pw = PLOT.x1 - PLOT.x0, pd = PLOT.z1 - PLOT.z0, riceC = new THREE.Color(); let gi = 0;
  for (let i = 0; i < 520; i++) { const c = i % 26, r = Math.floor(i / 26), x = PLOT.x0 + .12 + c / 25 * (pw - .24), z = PLOT.z0 + .1 + r / 19 * (pd - .2);
    const near = clamp((Math.hypot(x + .35, z - 1.1) - .5) / .6), g = ease(clamp(green * 2.2 - r / 19)) * near * (.85 + rnd(i) * .3), y = ease(clamp(ripe * 2.2 - r / 19 - .2));
    const lean = .08 * Math.sin(t * 2 + x * 2 + z) + y * .1;
    d.position.set(x, 0, z); d.rotation.set(0, rnd(i + 2) * 7, lean); d.scale.set(Math.max(.001, g), Math.max(.001, g), Math.max(.001, g)); d.updateMatrix(); U.rice.setMatrixAt(i, d.matrix);
    U.rice.setColorAt(i, riceC.set('#6cb83a').lerp(new THREE.Color('#e8b830'), y));
    for (let n = 0; n < 3; n++) { d.position.set(x + (n - 1) * .09, (.5 + .05 * n) * g, z + rnd(i + n) * .08 - .04); d.scale.set(g * y, g * y * 2, g * y); d.rotation.set(0, 0, .5 * (n - 1) + lean); d.updateMatrix(); U.grain.setMatrixAt(gi++, d.matrix); } }
  U.rice.instanceMatrix.needsUpdate = true; if (U.rice.instanceColor) U.rice.instanceColor.needsUpdate = true; U.grain.instanceMatrix.needsUpdate = true;

  // lemparan tanah + debu
  const sn = V(Math.sin(s.yaw), 0, Math.cos(s.yaw));
  U.dirt.forEach((o, i) => { const age = ((t * 2.3 + .2) % 1) * .9 + rnd(i) * .15; o.visible = digging && age < .8;
    o.position.set(s.x + sn.x * .6 + (rnd(i + 1) - .5) * age * 1.8, .1 + (1.6 + rnd(i + 2)) * age - 2.6 * age * age, s.z + sn.z * .6 + (rnd(i + 3) - .5) * age * 1.8); });
  const running = t >= 32.55 && t < 33.9;
  U.dust.forEach((o, i) => {
    let on = false, x = 0, y = 0, z = 0, sc = 0, op = 0;
    if (running && i < 14) { const born = 32.55 + i * .09, age = t - born; if (age > 0 && age < .8) { const p = pathAt(kabayanPath, born); on = true; x = p.x + (rnd(i) - .5) * .3; z = p.z + (rnd(i + 1) - .5) * .3; y = .15 + age * .3; sc = .3 + age * .8; op = .75 * (1 - age / .8); } }
    if (t >= 53.75 && t < 54.9) { const age = t - 53.75, an = i / 26 * 6.28; on = true; x = s.x - .5 + Math.cos(an) * (.2 + age * 1.1); z = s.z + Math.sin(an) * (.2 + age * .8); y = .1 + age * .25; sc = .35 + age * .5; op = .85 * (1 - age / 1.15); }
    o.visible = on; if (on) { o.position.set(x, y, z); o.scale.setScalar(sc); o.material.opacity = op; }
  });
  U.steam.forEach((o, i) => { const age = (t * .55 + i / 7) % 1; o.visible = open > .3; o.position.set(-1.43 + Math.sin(age * 5 + i) * .09, .85 + age * 1.0, 1.5); o.scale.setScalar(.18 + age * .35); o.material.opacity = .7 * Math.sin(age * 3.14); });
  U.table.visible = t < 34;
  // harta karun (bayangan di kepala Kabayan)
  const vis = ease(seg(t, 28.85, 29.4)) * (1 - ease(seg(t, 32.4, 32.9)));
  U.chest.visible = vis > .01; U.chest.scale.setScalar(Math.max(.01, vis * 1.35)); U.chest.position.y = lerp(-.4, .25, vis) + .06 * Math.sin(t * 3);
  U.chest.rotation.y = -.8 + .2 * Math.sin(t * 1.3); U.chestLid.rotation.x = -1.9 * ease(seg(t, 29.35, 29.9));
  U.coins.forEach((c, i) => { const hop = Math.max(0, Math.sin(t * 5 + i)) * (i % 4 ? 0 : .35); c.position.y = .41 + rnd(i + 3) * .12 + hop; });
  U.glow.visible = vis > .01; U.glow.position.set(1.6, .8 * vis, 2.6); U.glow.scale.setScalar(2.2 * vis * (1 + .08 * Math.sin(t * 9)));
  U.stars.forEach((o, i) => {
    let p = null, sc = 0;
    if (vis > .1 && i < 8) { const an = i * .8 + t * 1.4; p = V(1.6 + Math.cos(an) * .9, .75 + Math.sin(an * 1.7) * .45, 2.6 + Math.sin(an) * .6); sc = .22 * vis * Math.abs(Math.sin(t * 4 + i)); }
    else if (t >= 17.72 && t < 18.8) { const an = i / 14 * 6.28, r = .45 + (t - 17.72) * 1.1; p = V(s.x + Math.cos(an) * r, 1.35 + Math.sin(an) * r, s.z); sc = .24 * (1 - (t - 17.72) / 1.1); }
    o.visible = !!p; if (p) { o.position.copy(p); o.scale.setScalar(Math.max(.001, sc)); }
  });
  U.sandal.visible = t >= 39.2 && t < 45; U.sandal.rotation.y = .6;
  // simbol komik
  const head = k.head.getWorldPosition(V(0, 0, 0)).add(V(0, .38, 0));
  U.z.forEach((o, i) => { const age = (t * .5 + i / 3) % 1; o.visible = t < 4.25; o.position.set(head.x + .15 + age * .45 + Math.sin(age * 6) * .06, head.y + .1 + age * .85, head.z + .3); o.scale.setScalar(.14 + age * .22); o.material.opacity = 1 - age * .5; });
  const pop = (o, a_, b_, x, y, z, sz) => { const on = t >= a_ && t < b_; o.visible = on; if (on) { const g = seg(t, a_, a_ + .18); o.position.set(x, y, z); o.scale.setScalar(sz * (ease(g) + Math.sin(g * 3.14) * .4)); } };
  const hp = k.head.getWorldPosition(V(0, 0, 0));
  pop(U.bang, 6.8, 7.7, hp.x + .45, hp.y + .7, hp.z, .55); pop(U.bang2, 13.55, 14.9, hp.x + .55, hp.y + .7, hp.z, .55);
  pop(U.q, 40.75, 42.0, hp.x + .45, hp.y + .5, hp.z, .6); pop(U.broken, 52.9, 54.2, hp.x + .5, hp.y + .65, hp.z + .2, .62);
  const sweating = (t >= 14.98 && t < 17.4) || (t >= 37.2 && t < 39.6) || (t >= 49.2 && t < 50.5);
  U.sweat.forEach((o, i) => { const age = (t * 1.4 + i / 4) % 1, sg = i % 2 ? 1 : -1; o.visible = sweating; o.position.set(hp.x + sg * (.32 + age * .25), hp.y + .2 - age * age * .5, hp.z + .2); });
  // kalender beterbangan
  U.cal.forEach((o, i) => { const a_ = 45.0 + i * .42, age = t - a_; o.visible = age > 0 && age < 1.25; if (o.visible) { const k_ = ease(clamp(age / .3)); o.position.set(-.55 + i * .12 + Math.max(0, age - .65) * 2.4, 2.0 + Math.max(0, age - .65) * 1.6 - (1 - k_) * .5, 1.5 + i * .02); o.rotation.set(0, .25 + Math.max(0, age - .65) * 5, -.08 + i * .08); o.scale.setScalar(k_ * 1.15); } });
  // kerbau, ayam, burung, kupu-kupu
  const laugh = t > 53.9;
  U.kbHead.rotation.set(laugh ? -.45 + .1 * Math.sin(t * 16) : .1 * Math.sin(t * 2.2) + (t > 37.2 && t < 39.7 ? -.15 : .12), Math.sin(t * .7) * .25, Math.sin(t * 5) * .025);
  U.tail.rotation.z = .4 * Math.sin(t * 3.1); U.kerbau.position.y = laugh ? .06 * Math.abs(Math.sin(t * 11)) : 0;
  U.chickens.forEach(({g, h}, i) => { const u = t * .12 + i * 2.1, cx = [-3.7, -.1, -3.0][i], cz = [1.2, -.9, 2.8][i];
    g.position.set(cx + Math.sin(u * 2) * .5, Math.abs(Math.sin(t * 7 + i)) * .03, cz + Math.cos(u * 3) * .35); g.rotation.y = Math.atan2(Math.cos(u * 2), -Math.sin(u * 3)); h.position.y = .34 - Math.max(0, Math.sin(t * 4 + i * 2)) * .17; });
  U.birds.forEach(({g, w}, i) => { const x = ((t * (1.1 + rnd(i) * .5) + i * 4.3) % 30) - 15; g.position.set(x, 5.2 + rnd(i + 2) * 2.5 + .2 * Math.sin(t * 2 + i), -13 - rnd(i + 4) * 8); g.rotation.y = Math.PI / 2; w.forEach((p, j) => p.rotation.z = (j ? 1 : -1) * .7 * Math.sin(t * 8 + i)); });
  U.fly.forEach(({g, w}, i) => { g.position.set(-3 + i * 1.2 + Math.sin(t * .9 + i * 3) * .7, .75 + .35 * Math.sin(t * 2.1 + i), -2.6 + (i % 3) * .7 + Math.cos(t * .7 + i) * .6); g.rotation.y = t + i; w.forEach((p, j) => p.rotation.z = (j ? 1 : -1) * Math.abs(Math.sin(t * 14 + i)) * 1.2); });
  const perch = t >= 49.45 && t < 52.85; U.perch.visible = perch;
  if (perch) { const inn = ease(seg(t, 49.45, 50.0)), top = hp.clone().add(V(0, .34, 0)); U.perch.position.copy(top).add(V((1 - inn) * 1.4, (1 - inn) * .8 + Math.abs(Math.sin(t * 6)) * .02, 0)); U.perch.rotation.y = -.6 + Math.sin(t * 3) * .5; }

  animateDetail(t, dusk);
  // kamera
  const sh = SHOTS.find(x => t < x[1]) || SHOTS[SHOTS.length - 1];
  const [t0, t1, p0, l0, p1, l1, fov] = sh, u = seg(t, t0, t1), e = u * .35 + ease(u) * .65;
  const p = V(...p0).lerp(V(...p1), e), l = V(...l0).lerp(V(...l1), e);
  let f = fov;
  if (t0 === 14.9) f = lerp(52, 24, e);   // dolly zoom panik
  p.x += .018 * Math.sin(t * 1.3); p.y += .012 * Math.sin(t * 1.0);
  for (const [at, amp] of [[17.72, .06], [23.2, .04], [53.75, .16]]) if (t > at && t < at + .45) { const fade = 1 - (t - at) / .45; p.x += Math.sin(t * 70) * amp * fade; p.y += Math.cos(t * 60) * amp * fade; }
  if (t0 === 34.0) { l.x = lerp(l.x, s.x, .75); l.z = lerp(l.z, s.z, .6); }   // ikuti Kabayan mencangkul
  camera.fov = f; camera.updateProjectionMatrix(); camera.position.copy(p); camera.lookAt(l);
  sun.target.position.set(l.x, 0, Math.max(l.z, -4)); sun.position.add(sun.target.position);
  post(scene, camera, p.distanceTo(l), 1.14 - .22 * dusk);
  const g = OUT.getContext('2d');
  g.filter = `contrast(${1.08 - .03 * dusk})`; g.drawImage(renderer.domElement, 0, 0); g.filter = 'none';
  const vg = g.createRadialGradient(W / 2, H * .46, H * .28, W / 2, H * .5, H * .66); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(12,8,24,.34)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return OUT.toDataURL('image/jpeg', .94);
};
window.boot = async env => {
  ENV = env; buildWorld(); buildDetail(); post = makePost(renderer, W, H);
  // pantulan cahaya langit untuk material PBR
  { const C_ = c => new THREE.Color(c); SKY.uniforms.top.value.copy(C_('#3f86d8')); SKY.uniforms.hor.value.copy(C_('#d8ecf8')); SKY.uniforms.cloud.value.copy(C_('#ffffff'));
    const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), SKY)); const gr = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({color: '#6a6a34'})); gr.rotation.x = -Math.PI / 2; gr.position.y = -2; es.add(gr);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, .1, 100).texture; }
  U.kab = await Actor.make('hand2', 1.68, 2); U.abah = await Actor.make('x31', 1.74, 5);
  accessories();
  for (const o of [...U.z, U.bang, U.bang2, U.q, U.broken, ...U.stars]) o.layers.set(1);   // simbol komik tidak ikut diburamkan
};
window.ready = true;

// ---------------------------------------------------------------- detail tambahan dunia
const D = {cloth: [], ducks: [], clouds: [], leaves: [], kites: []};
function buildDetail() {
  // dingklik bambu tempat Abah ngopi
  { const g = group(scene, -2.82, 0, -.93); g.rotation.y = .45; for (let i = 0; i < 5; i++) hull(box(.11, .07, .34, i % 2 ? '#d2a850' : '#c09440', g, -.24 + i * .12, .37, 0), .008); for (const x of [-.24, .24]) for (const z of [-.12, .12]) rod(V(x, 0, z), V(x, .36, z), .028, '#9a7038', g); }
  // bayangan kontak di bawah karakter & benda
  const soft = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 6, 64, 64, 62); r.addColorStop(0, 'rgba(20,10,5,.55)'); r.addColorStop(1, 'rgba(20,10,5,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const contact = (w, h, x, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map: soft, transparent: true, depthWrite: false})); o.rotation.x = -Math.PI / 2; o.position.set(x, .025, z); scene.add(o); return o; };
  U.blob = [contact(.85, .6, 0, 0), contact(.95, .65, 0, 0)];
  contact(1.5, 1.3, -1.35, 1.55); contact(3.0, 2.2, -2.6, -1.6); contact(2.2, 1.8, 4.35, 1.7);
  const stone = ['#a8a29a', '#8d877e', '#bdb6a8'];
  instanced(new THREE.DodecahedronGeometry(.07, 0), mat('#b8a888'), 420, (d, i) => { let x = -5 + rnd(i + 11) * 9, z = -3 + rnd(i + 12) * 9; d.position.set(x, .012, z); d.rotation.set(rnd(i) * 3, rnd(i + 1) * 3, 0); const hide = inPlot(x, z, .35); d.scale.set(1, .45, 1).multiplyScalar(hide ? 0 : .25 + rnd(i + 2) * .7); }, true);
  instanced(bladeGeo(5, .12, .05, .009), leafMat('#9a8a48'), 500, (d, i) => { const an = rnd(i) * 6.28, r = rnd(i + 1) * 2.25; d.position.set(-1.6 + Math.cos(an) * r, .008, .5 + Math.sin(an) * r * .8); d.scale.setScalar(.3 + rnd(i + 2) * .6); d.rotation.y = rnd(i + 3) * 6; });
  // jalan setapak menuju kampung
  for (let i = 0; i < 34; i++) { const z = -1.8 - i * .55, x = -.2 + Math.sin(i * .28) * .9; const o = mesh(new THREE.CircleGeometry(.55, 14), '#c49a64', scene, x, .014 + (i % 3) * .001, z, false); o.rotation.x = -Math.PI / 2; }
  // saluran air, batu kali, jembatan bambu
  const water = mesh(new THREE.PlaneGeometry(40, 1.0), mat('#58b4d8', {emissive: '#123a50'}), scene, 0, .03, -4.6, false); water.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 150; i++) { const x = -12 + rnd(i) * 24, side = i % 2 ? .56 : -.56; if (Math.abs(x + .1) < .8) continue; const o = ball(.09 + rnd(i + 1) * .11, stone[i % 3], scene, x, .05, -4.6 + side + (rnd(i + 2) - .5) * .12, 1.2, .7, 1); o.rotation.y = rnd(i + 3) * 3; }
  for (let i = 0; i < 7; i++) rod(V(-.75 + i * .22, .16, -5.35), V(-.75 + i * .22, .16, -3.85), .085, i % 2 ? '#c9a04e' : '#b58a3a', scene);
  for (const x of [-.8, .65]) { rod(V(x, .7, -5.3), V(x, .7, -3.9), .03, '#a97c34', scene); for (const z of [-5.3, -4.6, -3.9]) rod(V(x, .1, z), V(x, .72, z), .03, '#a97c34', scene); }
  // semak kembang sepatu, pakis
  const bush = (x, z, s_, flower) => { const g = group(scene, x, 0, z); g.scale.setScalar(s_);
    foliage(g, 0, .38, 0, .56, '#4c9a38', 70, Math.round(x * 13 + z * 7 + 200));
    for (let i = 0; i < 11; i++) { const an = rnd(i + x + 9) * 6.28; const f = ball(.06, flower, g, Math.cos(an) * .42, .3 + rnd(i + 8) * .4, Math.abs(Math.sin(an)) * .36, 1, 1, .5); ball(.02, '#ffd83c', f, 0, 0, .06); }
    sway.push([g, x + z]); };
  bush(-4.0, -.2, 1, '#e8323c'); bush(-4.3, 1.9, .85, '#ff7ab0'); bush(1.9, -3.4, 1.1, '#e8323c'); bush(-3.9, -3.3, .9, '#ffb020'); bush(5.2, .2, .9, '#ff7ab0'); bush(-6, 3, 1.2, '#e8323c'); bush(4.6, 5.8, 1.0, '#ffb020');
  // pepaya
  const pp = group(scene, 2.7, 0, -2.7); rod(V(0, 0, 0), V(.05, 2.3, 0), .09, '#b09a70', pp);
  for (let i = 0; i < 8; i++) { const f = group(pp, .05, 2.3, 0); f.rotation.y = i * .8; rod(V(0, 0, 0), V(.55, .12, 0), .018, '#7aa83c', f); const l = mesh(new THREE.CircleGeometry(.34, 7), mat(i % 2 ? '#4f9a34' : '#6ab844', {side: THREE.DoubleSide}), f, .72, .1, 0); l.rotation.set(-1.3, 0, i); }
  for (let i = 0; i < 6; i++) hull(ball(.11, i % 3 ? '#8cc03c' : '#f0b030', pp, Math.cos(i * 1.3) * .14, 1.95 + (i % 2) * .13, Math.sin(i * 1.3) * .14, 1, 1.35, 1), .012);
  // jemuran
  const jm = group(scene, 1.0, 0, -2.5); for (const x of [-1, 1]) rod(V(x, 0, 0), V(x, 1.55, 0), .035, '#9a7038', jm); rod(V(-1, 1.5, 0), V(1, 1.5, 0), .008, '#5a4a30', jm);
  [['#d8423a', .42, .55], ['#f4ecdc', .36, .42], ['#3a78c8', .3, .62], ['#e8b83a', .34, .4]].forEach(([c, w, h], i) => { const p_ = group(jm, -.68 + i * .45, 1.49, 0); hull(box(w, h, .025, c, p_, 0, -h / 2, 0), .01); for (let j = 0; j < 3; j++) box(w + .005, .025, .03, '#ffffff', p_, 0, -h * (.3 + j * .2), 0); D.cloth.push(p_); });
  // gentong + gayung, bakul, caping, lampu minyak, kayu bakar, pot
  const gt = group(scene, -3.95, 0, -.85); const prof = [[0, 0], [.2, .02], [.33, .25], [.31, .45], [.17, .6], [.2, .66]].map(p_ => new THREE.Vector2(p_[0], p_[1]));
  hull(mesh(new THREE.LatheGeometry(prof, 20), mat('#a8502c', {side: THREE.DoubleSide}), gt), .012); const w_ = mesh(new THREE.CircleGeometry(.17, 16), '#4aa0c8', gt, 0, .62, 0); w_.rotation.x = -Math.PI / 2; ball(.08, '#6a4020', gt, .06, .68, 0, 1, .6, 1); rod(V(.06, .68, 0), V(.32, .78, .08), .018, '#6a4020', gt);
  const basket = (x, y, z, s_, fill) => { const g = group(scene, x, y, z); g.scale.setScalar(s_); hull(cyl(.24, .17, .24, '#c8963c', g, 0, .12, 0, 18), .012); for (const y_ of [.06, .13, .2]) mesh(new THREE.TorusGeometry(.19 + y_ * .25, .012, 6, 24), '#8a6224', g, 0, y_, 0).rotation.x = Math.PI / 2; for (let i = 0; i < 12; i++) ball(.07, fill, g, (rnd(i) - .5) * .3, .26 + rnd(i + 2) * .05, (rnd(i + 1) - .5) * .3); };
  basket(-3.3, .6, -1.9, 1, '#f08028'); basket(-.55, 0, 1.95, .9, '#8cc03c'); basket(-4.4, 0, .7, 1.1, '#d83c30');
  const caping = (x, y, z, r, p_ = scene) => { const c = mesh(new THREE.ConeGeometry(r, r * .55, 28, 1, true), mat('#e0bc62', {side: THREE.DoubleSide}), p_, x, y, z); hull(c, .012); mesh(new THREE.TorusGeometry(r * .96, .014, 6, 32), '#8a6428', c, 0, -r * .27, 0).rotation.x = Math.PI / 2; return c; };
  caping(SAUNG.x - 1.15, 1.75, SAUNG.z + .8, .3).rotation.x = 1.35;
  const lm = group(scene, SAUNG.x + .25, 2.0, SAUNG.z + .3); rod(V(0, .45, 0), V(0, .14, 0), .006, INK, lm); ball(.09, mat('#ffd070', {emissive: '#c07818'}), lm, 0, 0, 0, 1, 1.25, 1); cyl(.1, .1, .04, '#4a3a30', lm, 0, -.12, 0); cyl(.04, .09, .07, '#4a3a30', lm, 0, .13, 0); D.lamp = lm;
  for (let i = 0; i < 12; i++) { const r_ = Math.floor(i / 4), o = cyl(.09, .09, .75, '#8a5c32', scene, -4.35 + (i % 4) * .19 + r_ * .08, .09 + r_ * .16, -2.5); o.rotation.x = Math.PI / 2; for (const s_ of [-.378, .378]) mesh(new THREE.CircleGeometry(.075, 12), '#e0b880', o, 0, s_, 0).rotation.x = s_ > 0 ? -Math.PI / 2 : Math.PI / 2; }
  for (const [x, z] of [[-3.85, .55], [-1.15, -.75], [-3.65, 1.25]]) { hull(cyl(.15, .11, .22, '#b85a34', scene, x, .11, z), .012); for (let i = 0; i < 7; i++) { const l = ball(.08, i % 2 ? '#3f8a34' : '#6ab844', scene, x + (rnd(i + x) - .5) * .2, .3 + rnd(i + z) * .16, z + (rnd(i) - .5) * .2, .55, 1.6, .55); l.rotation.z = (rnd(i + 4) - .5) * 1.2; } }
  // bantal & tikar di saung, tandan pisang tergantung
  box(.42, .13, .28, '#d8423a', scene, SAUNG.x - .95, .67, SAUNG.z + .25); box(.43, .03, .29, '#f4ecdc', scene, SAUNG.x - .95, .67, SAUNG.z + .25);
  for (let i = 0; i < 14; i++) { const o = ball(.045, '#f0c830', scene, SAUNG.x + .95 + Math.cos(i * 1.6) * .08, 2.0 - (i % 5) * .08, SAUNG.z + .5 + Math.sin(i * 1.6) * .08, .8, 2.1, .8); o.rotation.z = Math.cos(i * 1.6) * .5; }
  // sumur beratap
  const sm = group(scene, -6.4, 0, -1.8); hull(mesh(new THREE.CylinderGeometry(.6, .6, .65, 20, 1, true), mat('#b8b0a2', {side: THREE.DoubleSide}), sm, 0, .32, 0), .02); for (const x of [-.6, .6]) rod(V(x, 0, 0), V(x, 1.9, 0), .05, '#8a5c32', sm); rod(V(-.6, 1.6, 0), V(.6, 1.6, 0), .04, '#8a5c32', sm); rod(V(0, 1.6, 0), V(0, .95, 0), .007, INK, sm); cyl(.15, .11, .2, '#7a828c', sm, 0, .85, 0); const rf = mesh(new THREE.ConeGeometry(.95, .5, 4), '#a84030', sm, 0, 2.15, 0); rf.rotation.y = Math.PI / 4;
  // orang-orangan sawah
  const os = group(scene, 4.9, 0, -2.6); rod(V(0, 0, 0), V(0, 1.45, 0), .045, '#8a5c32', os); rod(V(-.65, 1.1, 0), V(.65, 1.1, 0), .035, '#8a5c32', os); hull(box(.5, .55, .2, '#d85a3a', os, 0, .92, 0), .014); for (const x of [-.4, .4]) box(.34, .17, .16, '#d85a3a', os, x, 1.1, 0); hull(ball(.21, '#e8d0a0', os, 0, 1.42, 0), .014); for (const x of [-.07, .07]) ball(.028, INK, os, x, 1.45, .2); caping(0, 1.66, 0, .36, os); sway.push([os, 3]);
  // tumpukan jerami
  for (const [x, z, s_] of [[-7.5, 4.5, 1], [6.5, -3.4, .9], [-8.5, -3, 1.2]]) { const c = mesh(new THREE.ConeGeometry(.75 * s_, 1.5 * s_, 18), '#d8b04a', scene, x, .75 * s_, z); hull(c, .025); rod(V(x, 1.4 * s_, z), V(x, 1.75 * s_, z), .03, '#8a6428', scene); instanced(tuftGeo(4, .25 * s_, .04, .015), leafMat('#e8c860'), 60, (d, i) => { const an = i * 2.4, h = rnd(i + x) * .9, r = .75 * s_ * (1 - h) * .98; d.position.set(x + Math.cos(an) * r, h * 1.5 * s_, z + Math.sin(an) * r); d.rotation.y = an; }); }
  // rumah-rumah kampung, mushola
  const home = (x, z, wall, roofC, ry, s_) => { const g = group(scene, x, 0, z); g.rotation.y = ry; g.scale.setScalar(s_);
    hull(box(2.6, 1.6, 2, wall, g, 0, .95, 0), .025); box(2.75, .18, 2.15, '#8a8276', g, 0, .09, 0);
    const sh = new THREE.Shape(); sh.moveTo(-1.7, 0); sh.lineTo(1.7, 0); sh.lineTo(0, 1.1); sh.closePath(); hull(mesh(new THREE.ExtrudeGeometry(sh, {depth: 2.5, bevelEnabled: false}), roofC, g, 0, 1.75, -1.25), .025);
    box(.6, 1.1, .08, '#7a4a24', g, 0, .72, 1.02); for (const sx of [-.8, .8]) { box(.56, .56, .06, '#f4ecdc', g, sx, 1.1, 1.02); box(.46, .46, .08, '#3a7aa0', g, sx, 1.1, 1.03); box(.04, .46, .09, '#f4ecdc', g, sx, 1.1, 1.04); }
    for (const sx of [-1.15, 1.15]) rod(V(sx, 0, 1.55), V(sx, 1.65, 1.55), .05, '#f4ecdc', g); box(2.7, .08, .8, roofC, g, 0, 1.68, 1.38); };
  home(-5.4, -10.5, '#f2e2b8', '#b8442c', .35, 1); home(5.8, -11.5, '#bfe0d8', '#9a3826', -.3, 1); home(-13, -9, '#f0c8a0', '#a84430', .55, 1); home(12, -8.5, '#f4ecdc', '#7a4a34', -.6, 1); home(-2.2, -17, '#d8d0f0', '#a04028', .15, 1.1); home(13.5, -20, '#f2e2b8', '#b8442c', -.2, 1.2);
  const mq = group(scene, 4.6, 0, -19); hull(box(2.6, 1.8, 2.4, '#f6f2e6', mq, 0, .9, 0), .03); hull(mesh(new THREE.SphereGeometry(1.0, 24, 12, 0, 7, 0, 1.6), '#2f9a6a', mq, 0, 1.8, 0), .03); rod(V(0, 2.75, 0), V(0, 3.3, 0), .04, '#e8b83a', mq); ball(.1, '#e8b83a', mq, 0, 3.3, 0); hull(cyl(.22, .26, 3.6, '#f6f2e6', mq, 1.7, 1.8, 0), .02); mesh(new THREE.ConeGeometry(.34, .6, 12), '#2f9a6a', mq, 1.7, 3.9, 0);
  // bebek berbaris, awan 3D, daun jatuh, layang-layang
  for (let i = 0; i < 5; i++) { const g = group(scene); hull(ball(.14, '#fbf8ee', g, 0, .17, 0, 1, .85, 1.4), .01); ball(.08, '#fbf8ee', g, 0, .34, .16); ball(.035, '#f0901c', g, 0, .32, .25, 1.2, .6, 1.3); for (const x of [-.035, .035]) ball(.012, INK, g, x, .37, .225); D.ducks.push(g); }
  for (let i = 0; i < 11; i++) { const g = group(scene, -60 + i * 12, 15 + rnd(i) * 9, -55 - rnd(i + 2) * 20); const cm = mat('#ffffff', {emissive: '#6a7a88'}); for (let j = 0; j < 7; j++) ball(1.5 - Math.abs(j - 3) * .28 + rnd(i + j) * .4, cm, g, (j - 3) * 1.15, rnd(j + i) * .7, rnd(j) * .8, 1, .72, 1).castShadow = false; D.clouds.push(g); }
  for (let i = 0; i < 22; i++) { const l = mesh(new THREE.CircleGeometry(.045, 5), mat(['#c8a030', '#7aa838', '#d87828'][i % 3], {side: THREE.DoubleSide}), scene, 0, -1, 0, false); l.scale.y = .6; D.leaves.push(l); }
  [['#e8323c', -5, 9], ['#3a78c8', 6, 11], ['#f0b020', 1.5, 13]].forEach(([c, x, y]) => { const g = group(scene, x, y, -30); const k_ = mesh(new THREE.CircleGeometry(.6, 4), mat(c, {side: THREE.DoubleSide, emissive: '#201008'}), g, 0, 0, 0, false); k_.scale.set(.75, 1, 1); for (let j = 1; j < 9; j++) ball(.07, j % 2 ? '#ffffff' : c, g, Math.sin(j) * .14, -.6 - j * .24, 0); D.kites.push(g); });
}
function animateDetail(t, dusk) {
  D.cloth.forEach((c, i) => { c.rotation.x = .16 * Math.sin(t * 2.1 + i) + .07; c.rotation.z = .05 * Math.sin(t * 1.6 + i * 2); });
  D.lamp.rotation.z = .1 * Math.sin(t * 1.5);
  D.ducks.forEach((g, i) => { const u = t * .16 - i * .11; g.position.set(-1.0 + Math.sin(u) * 3.2, .02 + Math.abs(Math.sin(t * 8 + i)) * .025, -3.15 + Math.cos(u * 2) * .25); g.rotation.y = Math.cos(u) > 0 ? Math.PI / 2 : -Math.PI / 2; g.rotation.z = .12 * Math.sin(t * 8 + i); });
  D.clouds.forEach((g, i) => { g.position.x = ((-60 + i * 12 + t * .35 + 66) % 132) - 66; g.children.forEach(m_ => m_.material.color.set('#ffffff').lerp(new THREE.Color('#ffb890'), dusk)); });
  D.leaves.forEach((l, i) => { const a_ = (t * .22 + rnd(i)) % 1; l.position.set(-4.5 + rnd(i + 1) * 8 + Math.sin(a_ * 9 + i) * .35, 3.2 * (1 - a_), -2.8 + rnd(i + 2) * 5); l.rotation.set(t * 3 + i, t * 2 + i * 2, t + i); });
  D.kites.forEach((g, i) => { g.position.x += 0; g.rotation.z = .18 * Math.sin(t * 1.3 + i * 2); g.position.y = [9, 11, 13][i] + Math.sin(t * .8 + i) * .5; });
}
