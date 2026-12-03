// 3D cinema world: every prop here is built from three.js primitives + canvas textures (no model files).
import * as THREE from 'three';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COL = { pink: 0xf06ba0, rose: 0xffa8c9, blush: 0xffd9e8, navy: 0x26356f, ink: 0x1f2a55, blue: 0x7fb2f0, sky: 0xbcd8fa, white: 0xffffff };

// canvas textures use the web fonts, so give them a moment to load
await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]);

const canvas = document.getElementById('stage');
const root = document.documentElement;
const lite = root.classList.contains('lite'); // set in index.html from the device's memory / cores
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, alpha: true, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, lite ? 1 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf6f1fb, 10, 30);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 90);
camera.position.set(0, 0, 18);

const hemi = new THREE.HemisphereLight(0xffffff, 0xbcd8fa, 1.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(4, 7, 9);
scene.add(sun);

// 3-step toon ramp = the cutesy cel-shaded look
const ramp = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rr(x, X, Y, W, H, R) { x.beginPath(); x.roundRect(X, Y, W, H, R); x.fill(); }

const tickers = [];            // per-frame update callbacks (t, dt)
const clickables = [];         // objects with userData.hit()
const SPACING = 10;
const sceneZ = i => 1 - i * SPACING; // prop depth for section i (camera sits 7 units in front)
const toast = msg => dispatchEvent(new CustomEvent('u:toast', { detail: msg }));

function place(obj, i, x, y) {
  obj.position.set(x, y, sceneZ(i));
  obj.userData.baseX = x;
  scene.add(obj);
  return obj;
}
function clickable(obj, hit, snd = 'sparkle') { obj.userData.hit = hit; obj.userData.snd = snd; clickables.push(obj); } // snd: ui.js sound effect

/* ---------- canvas doodles for textures ---------- */
function drawFlower(x, cx, cy, r, petal = '#f06ba0', center = '#ffffff') {
  x.save(); x.lineWidth = Math.max(2, r * 0.1); x.strokeStyle = '#1f2a55';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    x.beginPath(); x.ellipse(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.4, r * 0.5, a + Math.PI / 2, 0, 7);
    x.fillStyle = petal; x.fill(); x.stroke();
  }
  x.beginPath(); x.arc(cx, cy, r * 0.3, 0, 7); x.fillStyle = center; x.fill(); x.stroke();
  x.restore();
}
function drawStar(x, cx, cy, r, fill) {
  x.save(); x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.48 : r; x.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
  x.closePath(); x.lineJoin = 'round'; x.lineWidth = Math.max(2, r * 0.1); x.strokeStyle = '#1f2a55'; x.fillStyle = fill; x.fill(); x.stroke();
  x.restore();
}

/* ---------- 3D charms: flowers, bows, smiling stars, clouds ---------- */
const matCache = new Map();
const mat = c => { if (!matCache.has(c)) matCache.set(c, toon(c)); return matCache.get(c); };
const petalGeo = new THREE.SphereGeometry(0.5, 20, 14); petalGeo.scale(0.62, 1, 0.3); petalGeo.translate(0, 0.58, 0);
const budGeo = new THREE.SphereGeometry(0.3, 20, 14); budGeo.scale(1, 1, 0.7);
const eyeGeo = new THREE.SphereGeometry(0.05, 10, 8);
const cheekGeo = new THREE.SphereGeometry(0.07, 12, 8); cheekGeo.scale(1.3, 0.7, 0.4);
function addFace(g, z, spread = 0.15, y = 0) {
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, mat(COL.ink)); e.position.set(s * spread, y + 0.03, z); g.add(e);
    const c = new THREE.Mesh(cheekGeo, mat(COL.rose)); c.position.set(s * spread * 1.6, y - 0.07, z - 0.01); g.add(c);
  }
}
function makeFlower(petal, center = COL.white, n = 5) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) { const p = new THREE.Mesh(petalGeo, mat(petal)); p.rotation.z = (i / n) * Math.PI * 2; g.add(p); }
  const bud = new THREE.Mesh(budGeo, mat(center)); bud.position.z = 0.1; g.add(bud);
  return g;
}
const loopGeo = new THREE.TorusGeometry(0.34, 0.13, 12, 32); loopGeo.scale(1.3, 0.8, 1);
const tailGeo = new THREE.BoxGeometry(0.2, 0.7, 0.07); tailGeo.translate(0, -0.35, 0);
const knotGeo = new THREE.SphereGeometry(0.19, 16, 12);
function makeBow(color, knot = COL.white) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(loopGeo, mat(color)); l.position.x = s * 0.44; l.rotation.z = s * 0.25; g.add(l);
    const t = new THREE.Mesh(tailGeo, mat(color)); t.position.set(s * 0.08, -0.08, -0.02); t.rotation.z = s * 0.45; g.add(t);
  }
  g.add(new THREE.Mesh(knotGeo, mat(knot)));
  return g;
}
const starGeo = (() => {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? 0.32 : 0.7;
    if (i) sh.lineTo(Math.cos(a) * d, Math.sin(a) * d); else sh.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4 });
  geo.center();
  return geo;
})();
function makeStar(color) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(starGeo, mat(color)));
  addFace(g, 0.17, 0.12, -0.04);
  return g;
}
const puffGeo = new THREE.SphereGeometry(0.4, 18, 14);
function makeCloud() {
  const g = new THREE.Group();
  for (const [x, y, z, s] of [[-0.45, -0.02, 0, 0.8], [0, 0.18, 0, 1.1], [0.46, -0.02, 0, 0.82], [0.05, -0.14, 0.12, 0.9]]) {
    const p = new THREE.Mesh(puffGeo, mat(COL.white)); p.position.set(x, y, z); p.scale.setScalar(s); g.add(p);
  }
  addFace(g, 0.47, 0.14, -0.05);
  return g;
}

/* ---------- 00 · film reel ---------- */
function makeReel(color = COL.pink) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.absarc(0, 0, 1.6, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2, h = new THREE.Path();
    h.absarc(Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0.4, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const c = new THREE.Path(); c.absarc(0, 0, 0.15, 0, Math.PI * 2, true); s.holes.push(c);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 40 });
  geo.center();
  const plate = new THREE.Mesh(geo, toon(color));
  plate.position.z = 0.34;
  const plate2 = plate.clone(); plate2.position.z = -0.34;
  const film = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.6, 48), toon(COL.ink));
  film.rotation.x = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.86, 24), toon(COL.blue));
  hub.rotation.x = Math.PI / 2;
  g.add(plate, plate2, film, hub);
  return g;
}
{
  const holder = new THREE.Group();
  const reel = makeReel();
  holder.add(reel);
  holder.rotation.set(0.2, -0.5, 0);
  place(holder, 0, 4.2, 0.6);
  let spin = 0.6;
  clickable(holder, () => { spin += 9; toast('rolling!'); }, 'reel');
  tickers.push((t, dt) => { spin += (0.6 - spin) * dt * 1.2; reel.rotation.z -= spin * dt; holder.position.y = 0.6 + Math.sin(t * 0.8) * 0.2; });
}

/* ---------- 00 · admit-one ticket planes ---------- */
function ticketTex(line1, line2, bg) {
  return canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = bg; rr(x, 4, 4, w - 8, h - 8, 26);
    x.globalCompositeOperation = 'destination-out';
    for (const cx of [0, w]) { x.beginPath(); x.arc(cx, h / 2, 34, 0, 7); x.fill(); }
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = '#1f2a55'; x.lineWidth = 5; x.setLineDash([14, 12]);
    x.beginPath(); x.moveTo(378, 26); x.lineTo(378, h - 26); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#1f2a55'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 30px "Courier Prime"'; x.fillText(line1, 190, 78);
    x.font = 'italic 900 64px Fraunces'; x.fillText(line2, 190, 158);
    drawFlower(x, 446, h / 2, 42, '#ffffff', '#f06ba0');
  });
}
function makeTicket(l1, l2, bg) {
  return new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: ticketTex(l1, l2, bg), transparent: true, side: THREE.DoubleSide, alphaTest: 0.4 }));
}
{
  const t = makeTicket('ADMIT ONE', 'Upasana', '#7fb2f0');
  place(t, 0, -4.4, 1.6);
  let flip = 0;
  clickable(t, () => { flip += Math.PI * 2; toast('ticket punched'); }, 'punch');
  let r = 0;
  tickers.push((time, dt) => { r += (flip - r) * dt * 4; t.rotation.set(Math.sin(time * 0.7) * 0.2, r + 0.4, Math.sin(time) * 0.15); });
}

/* ---------- 01 · clapperboard ---------- */
function makeClapper() {
  const g = new THREE.Group();
  const boardTex = canvasTex(512, 340, (x, w, h) => {
    x.fillStyle = '#1f2a55'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#ffffff'; x.lineWidth = 4;
    x.strokeRect(18, 18, w - 36, h - 36);
    x.beginPath(); x.moveTo(18, 140); x.lineTo(w - 18, 140); x.moveTo(18, 240); x.lineTo(w - 18, 240); x.moveTo(w / 2, 140); x.lineTo(w / 2, 240); x.stroke();
    x.fillStyle = '#ffffff'; x.textBaseline = 'middle';
    x.font = 'italic 900 64px Fraunces'; x.fillText('Upasana', 36, 82);
    x.font = '700 24px "Courier Prime"';
    x.fillText('SCENE', 36, 166); x.fillText('TAKE', w / 2 + 18, 166); x.fillText('DIRECTOR', 36, 266);
    x.font = '700 50px Caveat'; x.fillStyle = '#ffa8c9';
    x.fillText('01', 150, 196); x.fillText('∞', w / 2 + 130, 196); x.fillText('her heart', 200, 282);
    drawFlower(x, 440, 282, 26, '#ffa8c9', '#bcd8fa');
  });
  const stripeTex = canvasTex(512, 64, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1f2a55';
    for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 64, h); x.lineTo(i * 64 + 32, h); x.lineTo(i * 64 + 64, 0); x.lineTo(i * 64 + 32, 0); x.fill(); }
  });
  const ink = toon(COL.ink), face = new THREE.MeshBasicMaterial({ map: boardTex }), stripe = new THREE.MeshBasicMaterial({ map: stripeTex });
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 0.12), [ink, ink, ink, ink, face, ink]);
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 0.12), [ink, ink, ink, ink, stripe, ink]);
  lower.position.y = 0.95;
  const hinge = new THREE.Group(); hinge.position.set(-1.2, 1.1, 0);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 0.12), [ink, ink, ink, ink, stripe, ink]);
  arm.position.set(1.2, 0.15, 0);
  hinge.add(arm);
  g.add(board, lower, hinge);
  return { g, hinge };
}
{
  const { g, hinge } = makeClapper();
  g.rotation.set(0.05, 0.45, -0.08);
  place(g, 1, -4.4, 0.2);
  let since = 9, auto = 0;
  const clap = () => { since = 0; };
  clickable(g, () => { clap(); toast('and… action!'); }, 'clap');
  addEventListener('u:clap', clap);
  tickers.push((t, dt) => {
    since += dt; auto += dt;
    if (auto > 4.5) { auto = 0; clap(); }
    // snap shut in 0.08s, hold, then ease open again
    hinge.rotation.z = since < 0.08 ? 0.5 * (1 - since / 0.08) : since < 0.35 ? 0 : 0.5 * Math.min(1, (since - 0.35) / 0.5);
    g.position.y = 0.2 + Math.sin(t * 0.9 + 1) * 0.15;
  });
}

/* ---------- 02 · projector ---------- */
{
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 2), toon(COL.sky));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.6, 24), toon(COL.pink));
  lens.rotation.x = Math.PI / 2; lens.position.set(0, 0, -1.25);
  const reelA = makeReel(COL.rose), reelB = makeReel(COL.pink);
  for (const [r, z] of [[reelA, -0.5], [reelB, 0.7]]) { r.scale.setScalar(0.42); r.rotation.y = Math.PI / 2; r.position.set(0, 1.15, z); g.add(r); }
  const beamGeo = new THREE.ConeGeometry(2.6, 9, 40, 1, true);
  beamGeo.translate(0, -4.5, 0);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xcfe3ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.copy(lens.position);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-0.35, 0.05, -1).normalize());
  g.add(body, lens, beam);
  g.rotation.y = -0.5;
  place(g, 2, 4.6, -0.6);
  let spin = 1;
  clickable(g, () => { spin = 14; toast('projector go brrr'); }, 'reel');
  tickers.push((t, dt) => {
    spin += (1 - spin) * dt;
    reelA.rotation.z -= spin * dt; reelB.rotation.z -= spin * dt;
    beam.material.opacity = 0.18 + Math.random() * 0.06 + (spin > 2 ? 0.1 : 0);
    g.position.y = -0.6 + Math.sin(t * 0.7 + 2) * 0.12;
  });
}

/* ---------- 04 · popcorn bucket ---------- */
let kernelsPopped = 0;
{
  const g = new THREE.Group();
  const stripes = canvasTex(1024, 256, (x, w, h) => {
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#f06ba0'; x.fillRect((i * w) / 16, 0, w / 16, h); }
    for (const cx of [w / 4, (3 * w) / 4]) {
      x.fillStyle = '#ffffff'; x.strokeStyle = '#1f2a55'; x.lineWidth = 6;
      x.beginPath(); x.ellipse(cx, h / 2, 120, 70, 0, 0, 7); x.fill(); x.stroke();
      x.fillStyle = '#1f2a55'; x.font = 'italic 900 56px Fraunces'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('POP!', cx, h / 2 + 4);
    }
  });
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.72, 1.9, 40, 1, true), toon(0xffffff, { map: stripes, side: THREE.DoubleSide }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 10, 48), toon(COL.white));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.95;
  g.add(bucket, rim);
  const kGeo = new THREE.IcosahedronGeometry(0.2, 1);
  const kMats = [toon(0xffffff), toon(0xffe4ef), toon(0xe6f0ff)];
  const kernels = [];
  for (let i = 0; i < 70; i++) {
    const k = new THREE.Mesh(kGeo, kMats[i % 3]);
    const r = Math.sqrt(Math.random()) * 0.88, a = Math.random() * Math.PI * 2;
    k.userData.home = new THREE.Vector3(Math.cos(a) * r, 0.95 + (1 - r) * 0.55 * Math.random() + 0.05, Math.sin(a) * r);
    k.userData.v = null;
    k.position.copy(k.userData.home);
    k.scale.setScalar(0.7 + Math.random() * 0.6);
    k.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    kernels.push(k); g.add(k);
  }
  const pop = (n = 6) => {
    for (let i = 0; i < n; i++) {
      const k = kernels[(Math.random() * kernels.length) | 0];
      k.userData.v = new THREE.Vector3((Math.random() - 0.5) * 2, 4 + Math.random() * 3, (Math.random() - 0.5) * 2);
    }
    kernelsPopped += n;
    dispatchEvent(new CustomEvent('u:kernels', { detail: kernelsPopped }));
  };
  g.rotation.set(0.25, 0, 0.08);
  place(g, 4, -4.4, -0.8);
  clickable(g, () => { pop(14); toast('pop pop pop'); }, 'popcorn');
  let auto = 0;
  tickers.push((t, dt) => {
    auto += dt;
    if (auto > 1.6) { auto = 0; pop(2); }
    for (const k of kernels) {
      const v = k.userData.v;
      if (!v) continue;
      v.y -= 12 * dt;
      k.position.addScaledVector(v, dt);
      k.rotation.x += dt * 8;
      if (v.y < 0 && k.position.y <= k.userData.home.y) { k.position.copy(k.userData.home); k.userData.v = null; }
    }
    g.rotation.y = Math.sin(t * 0.5) * 0.4;
  });
}

/* ---------- 03 · bouquet + class tickets ---------- */
{
  const g = new THREE.Group();
  const blooms = [
    [makeFlower(COL.pink, COL.white, 6), 0, 0.7, 0, 1.6],
    [makeFlower(COL.sky, COL.white), -1.15, -0.15, -0.3, 1.15],
    [makeFlower(COL.white, COL.pink), 1.15, -0.05, -0.2, 1.15],
    [makeFlower(COL.rose, COL.blue), 0.2, -0.75, 0.25, 0.8],
  ];
  for (const [f, x, y, z, sc] of blooms) { f.position.set(x, y, z); f.scale.setScalar(sc); f.userData.sc = sc; g.add(f); }
  const bow = makeBow(COL.blue, COL.white); bow.scale.setScalar(1.1); bow.position.set(0, -1.35, 0.4);
  const t1 = makeTicket('2023 — NOW', 'BSW', '#ffd9e8');
  const t2 = makeTicket('NEB · 2022', '+2', '#bcd8fa');
  t1.position.set(-0.9, -1.9, 0.6); t1.scale.setScalar(0.55); t1.rotation.z = 0.3;
  t2.position.set(1.0, -2.1, 0.4); t2.scale.setScalar(0.55); t2.rotation.z = -0.25;
  g.add(bow, t1, t2);
  place(g, 3, 4.8, 0.6);
  g.scale.setScalar(0.7);
  let bloom = 0;
  const burst = () => (bloom = 1);
  clickable(g, () => { burst(); toast('fresh flowers!'); dispatchEvent(new CustomEvent('u:bloom')); }, 'sparkle');
  addEventListener('u:bloom', burst);
  tickers.push((t, dt) => {
    bloom = Math.max(0, bloom - dt * 1.2);
    blooms.forEach(([f], i) => {
      f.rotation.z = t * (i % 2 ? -0.3 : 0.3) + bloom * 4;
      f.scale.setScalar(f.userData.sc * (1 + Math.sin(t * 2 + i) * 0.04 + bloom * 0.35));
    });
    bow.rotation.z = Math.sin(t * 1.5) * 0.12;
    t1.rotation.y = Math.sin(t) * 0.4; t2.rotation.y = Math.cos(t * 1.1) * 0.4;
    g.rotation.y = Math.sin(t * 0.5) * 0.25;
  });
}

/* ---------- 05 · vinyl record ---------- */
{
  const lbl = document.createElement('canvas'); lbl.width = lbl.height = 1024;
  const drawVinyl = color => {
    const x = lbl.getContext('2d'), c = 512;
    x.fillStyle = '#1a2148'; x.fillRect(0, 0, 1024, 1024);
    for (let r = 200; r < 505; r += 7) { x.strokeStyle = `rgba(255,255,255,${0.04 + (r % 21 === 0 ? 0.05 : 0)})`; x.lineWidth = 2; x.beginPath(); x.arc(c, c, r, 0, 7); x.stroke(); }
    const sheen = x.createConicGradient(0, c, c);
    sheen.addColorStop(0, 'rgba(255,255,255,0)'); sheen.addColorStop(0.12, 'rgba(220,235,255,.18)'); sheen.addColorStop(0.25, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)'); sheen.addColorStop(0.62, 'rgba(220,235,255,.18)'); sheen.addColorStop(0.75, 'rgba(255,255,255,0)');
    x.fillStyle = sheen; x.beginPath(); x.arc(c, c, 505, 0, 7); x.fill();
    x.fillStyle = color; x.beginPath(); x.arc(c, c, 185, 0, 7); x.fill();
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'italic 900 64px Fraunces'; x.fillText('Upasana', c, c - 70);
    x.font = '700 30px "Courier Prime"'; x.fillText('SIDE A · 33⅓', c, c + 80);
    drawFlower(x, c - 110, c + 10, 26, '#ffffff', '#bcd8fa'); drawFlower(x, c + 110, c + 10, 26, '#ffffff', '#ffa8c9');
    x.fillStyle = '#1a2148'; x.beginPath(); x.arc(c, c, 14, 0, 7); x.fill();
  };
  drawVinyl('#f06ba0');
  const tex = new THREE.CanvasTexture(lbl); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const side = toon(0x1a2148);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.06, 72), [side, new THREE.MeshBasicMaterial({ map: tex }), side]);
  const g = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 4.4), toon(COL.sky));
  plinth.position.y = -0.2;
  const armBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 20), toon(COL.pink));
  armBase.position.set(1.95, 0.1, -1.7);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.1), toon(COL.white));
  arm.position.set(1.65, 0.2, -0.75); arm.rotation.y = 0.3;
  g.add(plinth, disc, armBase, arm);
  g.rotation.set(1.0, 0, -0.15);
  place(g, 6, -4.6, 0.3);
  let speed = 1.2, target = 1.2;
  clickable(g, () => dispatchEvent(new CustomEvent('u:vinyl')), null); // ui.js plays / pauses the song
  addEventListener('u:music', e => { target = e.detail ? 4 : 1.2; if (!e.detail) speed = -8; }); // pause = record scratch
  tickers.push((t, dt) => { speed += (target - speed) * dt * 1.5; disc.rotation.y -= speed * dt; g.position.y = 0.3 + Math.sin(t * 0.8 + 3) * 0.15; });
}

/* ---------- 06 · envelope ---------- */
{
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 0.08), toon(COL.blush));
  const noteTex = canvasTex(512, 300, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#f8d3e2'; x.lineWidth = 3;
    for (let y = 70; y < h; y += 46) { x.beginPath(); x.moveTo(20, y); x.lineTo(w - 20, y); x.stroke(); }
    x.fillStyle = '#1f2a55'; x.font = '700 58px Caveat'; x.fillText('Dear you,', 34, 104);
    x.fillStyle = '#f06ba0'; x.fillText('write to me', 120, 196);
    drawFlower(x, 420, 190, 28, '#bcd8fa', '#ffffff');
  });
  const note = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), new THREE.MeshBasicMaterial({ map: noteTex }));
  note.position.z = 0.05;
  const flapShape = new THREE.Shape(); flapShape.moveTo(-1.3, 0); flapShape.lineTo(1.3, 0); flapShape.lineTo(0, -1.0); flapShape.closePath();
  const hinge = new THREE.Group(); hinge.position.set(0, 0.8, 0.09);
  const flap = new THREE.Mesh(new THREE.ShapeGeometry(flapShape), toon(COL.rose, { side: THREE.DoubleSide }));
  const seal = makeFlower(COL.pink, COL.white); seal.scale.setScalar(0.32); seal.position.set(0, -0.82, 0.06);
  flap.add(seal); hinge.add(flap);
  // front pocket so the note slides out from "inside"
  const pocketShape = new THREE.Shape(); pocketShape.moveTo(-1.3, 0.8); pocketShape.lineTo(0, -0.1); pocketShape.lineTo(1.3, 0.8); pocketShape.lineTo(1.3, -0.8); pocketShape.lineTo(-1.3, -0.8); pocketShape.closePath();
  const pocket = new THREE.Mesh(new THREE.ShapeGeometry(pocketShape), toon(0xffe4ee, { side: THREE.DoubleSide }));
  pocket.position.z = 0.08;
  g.add(body, note, pocket, hinge);
  g.rotation.set(0, 0.4, 0.06);
  place(g, 7, 4.4, 0.3);
  let open = 0, want = 0;
  clickable(g, () => { want = want ? 0 : 1; toast(want ? 'a letter for you' : 'sealed and saved'); }, 'letter');
  addEventListener('u:envelope', e => (want = e.detail));
  tickers.push((t, dt) => {
    open += (want - open) * dt * 3;
    hinge.rotation.x = open * 2.9; // fold back behind the envelope
    note.position.y = open * 0.95;
    g.position.y = 0.3 + Math.sin(t * 0.9 + 4) * 0.15;
  });
}

/* ---------- floating charms (pick them!) ---------- */
let charmsPicked = 0;
const charms = [];
{
  const makers = [
    () => makeFlower(COL.pink, COL.white), () => makeFlower(COL.sky, COL.white), () => makeFlower(COL.white, COL.pink),
    () => makeBow(COL.rose, COL.white), () => makeStar(COL.sky), () => makeCloud(),
    () => makeFlower(COL.rose, COL.blue, 6), () => makeStar(COL.rose), () => makeBow(COL.blue, COL.white),
  ];
  for (let i = 0; i < (lite ? 12 : 24); i++) {
    const h = makers[i % makers.length]();
    const side = i % 2 ? 1 : -1;
    h.position.set(side * (2.6 + Math.random() * 4), -2.6 + Math.random() * 5.4, 1 - Math.random() * 73);
    h.rotation.z = (Math.random() - 0.5) * 0.6;
    h.userData.baseX = h.position.x;
    h.userData.phase = Math.random() * 6;
    h.userData.s = 0.45 + Math.random() * 0.45;
    h.userData.pop = 0;
    h.scale.setScalar(h.userData.s);
    scene.add(h); charms.push(h);
    clickable(h, () => {
      if (h.userData.pop !== 0) return;
      h.userData.pop = 1; charmsPicked++;
      dispatchEvent(new CustomEvent('u:charmpop', { detail: charmsPicked }));
    }, 'sparkle');
  }
  addEventListener('u:bloom', () => charms.forEach(h => (h.userData.spin = 1)));
  tickers.push((t, dt) => {
    for (const h of charms) {
      const u = h.userData;
      h.position.y += Math.sin(t + u.phase) * dt * 0.25;
      h.rotation.y = Math.sin(t * 0.6 + u.phase) * 0.6 + (u.spin = Math.max(0, (u.spin || 0) - dt)) * 12;
      if (u.pop !== 0) {
        u.pop -= dt * 1.4;
        const p = Math.max(0, u.pop);
        h.scale.setScalar(u.s * (p > 0.7 ? 1 + (1 - p) * 2 : p / 0.7)); // swell, then shrink away
        if (u.pop <= -1.5) { u.pop = 0; h.scale.setScalar(u.s); } // grow back
      }
    }
  });
}

/* ---------- winding film strip road ---------- */
{
  const tex = canvasTex(256, 1024, (x, w, h) => {
    x.fillStyle = '#1f2a55'; x.fillRect(0, 0, w, h);
    const pal = ['#ffa8c9', '#7fb2f0', '#ffd9e8', '#bcd8fa'], fh = h / 4;
    for (let i = 0; i < 4; i++) {
      const grd = x.createLinearGradient(0, i * fh, 0, (i + 1) * fh);
      grd.addColorStop(0, pal[i]); grd.addColorStop(1, pal[(i + 1) % 4]);
      x.fillStyle = grd; rr(x, 46, i * fh + 16, w - 92, fh - 32, 16);
      const cy = i * fh + fh / 2;
      if (i === 0) drawFlower(x, w / 2, cy, 58, '#ffffff', '#f06ba0');
      else if (i === 1) drawStar(x, w / 2, cy, 58, '#ffffff');
      else if (i === 2) drawFlower(x, w / 2, cy, 58, '#7fb2f0', '#ffffff');
      else drawStar(x, w / 2, cy, 58, '#ffa8c9');
    }
    x.fillStyle = '#ffffff';
    for (let y = 10; y < h; y += 32) { rr(x, 10, y, 22, 16, 4); rr(x, w - 32, y, 22, 16, 4); }
  });
  tex.wrapT = THREE.RepeatWrapping;
  const L = 100, W = 1.5;
  tex.repeat.set(1, L / (W * 4));
  const geo = new THREE.PlaneGeometry(W, L, 1, 500);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = pos.getY(i);
    const t = v / L + 0.5; // 0..1 along the strip
    const tw = Math.sin(t * 14) * 0.9;
    pos.setXYZ(i, Math.sin(t * 9) * 3.2 + Math.cos(tw) * u, -2.9 + Math.sin(t * 17) * 0.5 + Math.sin(tw) * u, 10 - t * L);
  }
  geo.computeVertexNormals();
  const strip = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  scene.add(strip);
  tickers.push((t, dt) => { tex.offset.y -= dt * 0.15; });
}

/* ---------- sparkle dust ---------- */
{
  const N = innerWidth < 700 ? 350 : 800;
  const p = new Float32Array(N * 3), c = new Float32Array(N * 3);
  const palette = [COL.pink, COL.blue, COL.rose, COL.sky].map(h => new THREE.Color(h));
  for (let i = 0; i < N; i++) {
    p.set([(Math.random() - 0.5) * 22, (Math.random() - 0.5) * 12, 12 - Math.random() * 92], i * 3);
    palette[i % 4].toArray(c, i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const sprite = canvasTex(64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  });
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.12, map: sprite, vertexColors: true, transparent: true, depthWrite: false }));
  scene.add(pts);
  tickers.push((t) => { pts.rotation.z = Math.sin(t * 0.05) * 0.1; pts.position.y = Math.sin(t * 0.3) * 0.2; pts.material.size = 0.11 + Math.sin(t * 2) * 0.02; });
}

/* ---------- lights down: darker fog + softer light ---------- */
function applyTheme(dark) {
  scene.fog.color.set(dark ? 0x1b2254 : 0xf6f1fb);
  hemi.intensity = dark ? 1.1 : 1.7;
  sun.intensity = dark ? 1.8 : 2.4;
}
applyTheme(document.body.classList.contains('dark'));
addEventListener('u:theme', e => applyTheme(e.detail));

/* ---------- scroll → camera dolly ---------- */
const sections = [...document.querySelectorAll('main > .scene')];
let tops = [];
function measure() { tops = sections.map(s => { const r = s.getBoundingClientRect(); return [r.top + scrollY, r.height]; }); }
function sectionFloat() {
  const mid = scrollY + innerHeight / 2;
  let f = 0;
  tops.forEach(([top, h], i) => { if (mid >= top) f = i + Math.min(1, (mid - top) / h); });
  return f;
}
measure();
addEventListener('load', measure);
new ResizeObserver(measure).observe(document.body);

const mouse = new THREE.Vector2(), ndc = new THREE.Vector2(-9, -9);
addEventListener('pointermove', e => {
  mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  pointerOnStage = !e.target.closest(ON_PAGE);
});
let pointerOnStage = false;
// page content sits over the 3D props: a click on any of it is never a click on a prop behind it
const ON_PAGE = '.panel, a, button, input, textarea, label, figure, [role=button], [tabindex], .frame, .ticket, .letter, .topbar, .marquee, .hud, dialog';

let intro = reduce ? 0 : 1, roll = 0, rollTarget = 0;
let started = reduce || document.body.classList.contains('opened'); // ui.js runs first and may have opened them already
addEventListener('u:open', () => (started = true));
addEventListener('u:roll', () => (rollTarget += Math.PI * 2));

/* ---------- picking ---------- */
const ray = new THREE.Raycaster();
function pick() {
  if (!pointerOnStage) return null;
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(clickables, true)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o && !o.userData.hit) o = o.parent;
  return o;
}
let hovered = null;
addEventListener('click', e => {
  if (e.target.closest?.(ON_PAGE)) return;
  if (e.detail) ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); // real clicks: aim where it landed
  pointerOnStage = true;
  const o = pick(); if (!o) return;
  o.userData.hit();
  if (o.userData.snd) dispatchEvent(new CustomEvent('u:sfx', { detail: o.userData.snd }));
});

/* ---------- resize ---------- */
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  // pull side props inward on narrow screens so they stay in frame
  const k = Math.min(1, camera.aspect / 1.5) * (camera.aspect < 0.8 ? 0.75 : 1);
  scene.traverse(o => { if (o.userData.baseX !== undefined) o.position.x = o.userData.baseX * k; });
}
addEventListener('resize', resize);
resize();

/* ---------- loop ---------- */
const clock = new THREE.Clock();
let camZ = camera.position.z, frame = 0;
// adaptive quality: once the curtains are open, if frames average slower than ~40 fps, render fewer pixels and go lite
let perfFrom = Infinity, perfN = 0, perfSum = 0;
addEventListener('u:open', () => (perfFrom = performance.now() + 1500)); // skip the curtain animation and shader warm-up
function adapt(raw) {
  if (performance.now() < perfFrom || document.hidden) return;
  perfSum += raw; if (++perfN < 45) return;
  const slow = perfSum / perfN > 1 / 40;
  perfN = perfSum = 0;
  if (!slow || pixelRatio <= 0.75) return;
  pixelRatio = Math.max(0.75, pixelRatio - 0.5);
  renderer.setPixelRatio(pixelRatio);
  root.classList.add('lite');
}
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05), t = clock.elapsedTime;
  adapt(raw);
  const motion = reduce ? 0.15 : 1;
  for (const f of tickers) f(t * motion, dt * motion);

  if (started) intro = Math.max(0, intro - dt * 0.45);
  const ease = intro * intro * (3 - 2 * intro);
  const targetZ = 10 - (sectionFloat() - 0.5) * SPACING + ease * 10;
  camZ += (targetZ - camZ) * Math.min(1, dt * 4);
  roll += (rollTarget - roll) * Math.min(1, dt * 2.5);
  camera.position.set(mouse.x * 0.8, -mouse.y * 0.5 + ease * 2, camZ);
  camera.lookAt(mouse.x * 0.3, -mouse.y * 0.2, camZ - 10);
  camera.rotateZ(roll + ease * 0.4);

  if ((frame++ & 3) === 0) {
    const h = pick();
    if (h !== hovered) { hovered = h; document.body.classList.toggle('hot', !!h); }
  }
  renderer.render(scene, camera);
});
