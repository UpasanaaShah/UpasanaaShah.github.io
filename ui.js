// DOM interactions: loader, reveals, ticket, film strip, skills, letter, HUD, keys, cursor.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const emit = (name, detail) => dispatchEvent(new CustomEvent(name, { detail }));
const body = document.body;

/* ---------- toast + charm burst ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}
addEventListener('u:toast', e => toast(e.detail));

// each charm: sprite id + its colour variables (pink / white / blue only)
const CHARMS = [
  ['i-flower', '--c1:#f06ba0;--c3:#fff'], ['i-flower', '--c1:#7fb2f0;--c2:#e4effd;--c3:#fff'], ['i-daisy', '--c1:#fff;--c2:#ffa8c9'],
  ['i-bow', '--c1:#ffa8c9;--c2:#f06ba0'], ['i-star', '--c1:#bcd8fa'], ['i-sparkle', '--c1:#ffa8c9'], ['i-butterfly', ''], ['i-cloud', ''],
];
function charm(cls, k = (Math.random() * CHARMS.length) | 0) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', cls);
  s.setAttribute('style', CHARMS[k][1]);
  s.innerHTML = `<use href="#${CHARMS[k][0]}"/>`;
  return s;
}
function burst(x, y, n = 16, only) {
  sfx('sparkle');
  if (reduce) return;
  for (let i = 0; i < n; i++) {
    const h = charm('fx', only ?? undefined);
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 130;
    h.style.cssText += `;left:${x}px;top:${y}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px;--rot:${(Math.random() - 0.5) * 240}deg;--s:${16 + Math.random() * 22}px`;
    h.addEventListener('animationend', () => h.remove());
    body.appendChild(h);
  }
}

/* ---------- sound effects: synthesised with Web Audio, no files ---------- */
// Browsers keep audio locked until the visitor's first tap, so sounds before it (the countdown) only play where allowed.
const AC = window.AudioContext || window.webkitAudioContext;
let ac, sfxOn = localStorage.getItem('sfx') !== 'off';
function audio() {
  if (!sfxOn || !AC) return null;
  ac ??= new AC();
  if (ac.state === 'running') return ac;
  ac.resume(); // only succeeds during a tap
  return navigator.userActivation?.isActive ? ac : null; // inside a tap it plays a moment late; otherwise drop it, never queue it
}
// one voice: oscillator(s) through an optional low-pass, with a quick attack and a decay
function tone(a, t, f, dur, { type = 'sine', vol = 0.15, to, lp, lpTo, attack = 0.004 } = {}) {
  const g = a.createGain(); let out = g;
  if (lp) { const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp, t); if (lpTo) fl.frequency.exponentialRampToValueAtTime(lpTo, t + dur); fl.connect(g); out = fl; }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(a.destination);
  for (const fr of [].concat(f)) {
    const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(fr, t);
    if (to) o.frequency.exponentialRampToValueAtTime(fr * to, t + dur);
    o.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
}
let noiseBuf;
function noise(a, t, dur, { vol = 0.15, freq = 1500, q = 1, to, kind = 'bandpass' } = {}) {
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  n.buffer = noiseBuf; f.type = kind; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(a.destination); n.start(t, Math.random() * 0.5); n.stop(t + dur);
}
const click = (a, t, vol = 0.12, freq = 3200) => noise(a, t, 0.022, { vol, freq, kind: 'highpass' });
// a film projector: sprocket clatter at 24 frames a second over a low motor hum
const projector = (a, t, secs, vol = 0.08) => {
  for (let i = 0; i < secs * 24; i++) click(a, t + i / 24, vol * (0.7 + Math.random() * 0.6), 2200);
  tone(a, t, [48, 96], secs, { type: 'sawtooth', vol: vol * 0.5, lp: 260, attack: 0.15 });
};
const NOTE = n => 440 * 2 ** ((n - 69) / 12); // MIDI note -> Hz
const SOUNDS = {
  // opening: projector runs under the 3 · 2 · 1 leader, each number gets the 1 kHz leader beep
  projector: (a, t) => projector(a, t, 2.2),
  leader: (a, t) => tone(a, t, 1000, 0.16, { vol: 0.1 }),
  // curtains part (velvet swoosh), then a short studio-logo fanfare
  curtain: (a, t) => {
    noise(a, t, 1.4, { vol: 0.2, freq: 300, to: 1800, q: 0.6 });
    [60, 64, 67, 72].forEach((n, i) => tone(a, t + 0.35 + i * 0.12, [NOTE(n), NOTE(n) * 1.004], 1.3 - i * 0.12, { type: 'sawtooth', vol: 0.05, lp: 900, lpTo: 2600, attack: 0.03 }));
    tone(a, t + 0.83, [NOTE(48), NOTE(55)], 1.6, { type: 'sawtooth', vol: 0.06, lp: 500, lpTo: 1500, attack: 0.05 });
  },
  tear: (a, t) => { for (let i = 0; i < 8; i++) noise(a, t + i * 0.026, 0.04, { vol: 0.15, freq: 2400 + i * 280, q: 2 }); }, // ticket stub rips
  punch: (a, t) => { click(a, t, 0.3, 1800); tone(a, t, 120, 0.1, { type: 'triangle', vol: 0.2 }); },
  // wooden clapperboard: a hard clack with a woody ring
  clap: (a, t) => { noise(a, t, 0.05, { vol: 0.55, freq: 1800, q: 0.7 }); tone(a, t, [1650, 2480], 0.05, { type: 'triangle', vol: 0.12 }); tone(a, t, 180, 0.07, { type: 'triangle', vol: 0.18 }); },
  // the script: typewriter keys, and the carriage-return bell when a line ends
  key: (a, t) => { click(a, t, 0.06, 2600); tone(a, t, 220, 0.03, { type: 'triangle', vol: 0.03 }); },
  bell: (a, t) => tone(a, t, [2093, 3136], 0.9, { vol: 0.05 }),
  // camera: shutter, then the film advance ratchet
  shutter: (a, t) => { click(a, t, 0.3); noise(a, t + 0.012, 0.05, { vol: 0.12, freq: 900 }); click(a, t + 0.07, 0.25); for (let i = 0; i < 4; i++) click(a, t + 0.2 + i * 0.04, 0.08, 1500); },
  // casting a chip: a stage spotlight clunks on; un-casting: a soft click off
  spotOn: (a, t) => { noise(a, t, 0.08, { vol: 0.3, freq: 500, kind: 'lowpass' }); tone(a, t + 0.02, [100, 150], 0.35, { type: 'sawtooth', vol: 0.025, lp: 400 }); },
  spotOff: (a, t) => click(a, t, 0.1, 1200),
  // house lights: dimming hum slides down, or up
  lightsDown: (a, t) => { noise(a, t, 0.07, { vol: 0.3, freq: 500, kind: 'lowpass' }); tone(a, t, [110, 165], 0.9, { type: 'sawtooth', vol: 0.04, to: 0.5, lp: 600, lpTo: 150 }); },
  lightsUp: (a, t) => { noise(a, t, 0.07, { vol: 0.3, freq: 500, kind: 'lowpass' }); tone(a, t, [55, 82], 0.7, { type: 'sawtooth', vol: 0.04, to: 2, lp: 150, lpTo: 700, attack: 0.1 }); },
  // trailer "braam": the deep brass hit of every movie trailer
  braam: (a, t) => tone(a, t, [43.65, 44, 87.3, 65.4], 2.2, { type: 'sawtooth', vol: 0.14, lp: 180, lpTo: 900, attack: 0.04 }),
  // a strength card turning: a film frame flicks past
  flick: (a, t) => { noise(a, t, 0.12, { vol: 0.12, freq: 1400, to: 3800, q: 1.4 }); click(a, t + 0.1, 0.08); },
  // flowers, charms, the journey stops: a little harp sparkle, like a fairytale film score
  sparkle: (a, t) => { const root = 72 + [0, 2, 4, 7, 9][(Math.random() * 5) | 0]; [0, 4, 7, 12].forEach((n, i) => tone(a, t + i * 0.055, NOTE(root + n), 0.6, { type: 'triangle', vol: 0.045 })); },
  popcorn: (a, t) => { for (let i = 0; i < 7; i++) { const u = t + i * 0.07 + Math.random() * 0.05; noise(a, u, 0.03, { vol: 0.25, freq: 1200 + Math.random() * 800, q: 3 }); tone(a, u, 500 + Math.random() * 300, 0.04, { vol: 0.08, to: 1.8 }); } },
  reel: (a, t) => projector(a, t, 1.1, 0.1),                                            // film reel / projector prop
  rewind: (a, t) => { for (let i = 0; i < 26; i++) click(a, t + 0.9 * Math.sqrt(i / 26), 0.08, 2000); tone(a, t, 180, 0.9, { type: 'sawtooth', vol: 0.03, to: 6, lp: 1500 }); },
  whoosh: (a, t) => noise(a, t, 0.7, { vol: 0.2, freq: 300, to: 3000, q: 0.8 }),       // barrel roll, plane
  letter: (a, t) => { noise(a, t, 0.25, { vol: 0.1, freq: 2500, to: 1200, q: 0.6 }); tone(a, t + 0.2, 160, 0.12, { type: 'triangle', vol: 0.15 }); }, // envelope slides out, wax seal
  paper: (a, t) => noise(a, t, 0.25, { vol: 0.1, freq: 2500, to: 1200, q: 0.6 }),     // polaroid shaken
  cue: (a, t) => { click(a, t, 0.05, 2000); click(a, t + 0.09, 0.05, 2000); },          // reel changeover between scenes
  switch: (a, t) => click(a, t, 0.2, 1500),
};
function sfx(name) { const a = audio(); if (a) SOUNDS[name](a, a.currentTime + 0.01); }
addEventListener('u:sfx', e => sfx(e.detail));
const sfxBtn = $('.sfx-btn');
function setSfx(on) {
  sfxOn = on;
  localStorage.setItem('sfx', on ? 'on' : 'off');
  sfxBtn.setAttribute('aria-pressed', on);
  sfxBtn.setAttribute('aria-label', `Sound effects ${on ? 'on' : 'off'}`);
}
setSfx(sfxOn);
sfxBtn.addEventListener('click', () => { setSfx(!sfxOn); sfx('switch'); toast(sfxOn ? 'sound effects on' : 'sound effects off'); });

/* ---------- title letters ---------- */
let li = 0;
$$('.title .split').forEach(w => {
  w.innerHTML = [...w.textContent].map(c => `<span class="ch" aria-hidden="true" style="--i:${li++}">${c}</span>`).join('');
});

/* ---------- loader: 3 · 2 · 1 → curtains ---------- */
body.classList.add('loading');
function openCurtains() {
  body.classList.remove('loading');
  body.classList.add('opened');
  sfx('curtain');
  emit('u:open');
  countUp();
}
function countdown() {
  if (reduce) return openCurtains();
  $('.leader').hidden = $('.loader-cap').hidden = false;
  let n = 3;
  const el = $('.count');
  sfx('projector'); sfx('leader');
  const iv = setInterval(() => {
    n--;
    if (n > 0) { el.textContent = n; sfx('leader'); }
    else { clearInterval(iv); openCurtains(); }
  }, 700);
}
// billboard first: browsers only allow sound after a tap / key press, so entering the hall is that tap,
// and the soundtrack and countdown start inside it
const billboard = $('.billboard'), enterBtn = $('.enter-btn');
let entered = false;
function enterHall() {
  if (entered) return;
  entered = true;
  enterBtn.blur();
  emit('u:enter');
  billboard.classList.add('gone');
  setTimeout(() => { billboard.hidden = true; countdown(); }, reduce ? 0 : 450);
}
enterBtn.addEventListener('click', enterHall);
$('#loader').addEventListener('click', enterHall); // phones: tap anywhere on the billboard
addEventListener('keydown', e => { if (e.key === 'Enter' && !entered) { e.preventDefault(); enterHall(); } });
enterBtn.focus({ preventScroll: true });

function countUp() {
  $$('[data-count]').forEach(b => {
    const end = +b.dataset.count;
    if (reduce) { b.textContent = end; return; }
    let v = 0;
    const iv = setInterval(() => { b.textContent = ++v; if (v >= end) clearInterval(iv); }, 260);
  });
}

/* ---------- scroll reveals + typewriter ---------- */
const io = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add('in');
    io.unobserve(e.target);
  }
}, { threshold: 0.15 });
$$('.reveal').forEach(el => io.observe(el));
$$('.chips').forEach(ul => [...ul.children].forEach((c, i) => c.style.setProperty('--i', i)));

const lines = $$('[data-type]');
lines.forEach(l => {
  l.dataset.full = l.textContent;
  if (reduce) return;
  l.innerHTML = '<span class="sr-only"></span><span aria-hidden="true"></span>'; // screen readers get the whole line at once
  l.firstChild.textContent = l.dataset.full;
});
const typeIO = new IntersectionObserver(async ([e]) => {
  if (!e.isIntersecting) return;
  typeIO.disconnect();
  emit('u:clap');
  sfx('clap');
  if (reduce) return;
  for (const l of lines) {
    l.classList.add('typing');
    for (const ch of l.dataset.full) { l.lastChild.textContent += ch; if (ch !== ' ' && Math.random() < 0.6) sfx('key'); await new Promise(r => setTimeout(r, 24)); }
    l.classList.remove('typing');
    sfx('bell');
    await new Promise(r => setTimeout(r, 250));
  }
}, { threshold: 0.15 }); // low: on phones the screenplay is taller than the screen
if (lines.length) typeIO.observe($('.screenplay'));

/* ---------- ticket stub: scrolling tears it, back at the top it sticks on again ---------- */
const ticket = $('#ticket');
function tearTicket() {
  const tear = Math.min(1, scrollY / (innerHeight * 0.3));
  ticket.style.setProperty('--tear', tear.toFixed(3));
  const torn = ticket.classList.contains('torn');
  if (tear >= 1 && !torn) {
    ticket.classList.add('torn');
    sfx('tear');
    const r = $('.stub').getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 22);
    toast("you're in! the journey starts");
  } else if (scrollY < 4 && torn) ticket.classList.remove('torn');
}

/* ---------- journey: plane flies down the education line, stops light up ---------- */
const journey = $('.journey'), stops = $$('.journey .tl');
function travel() {
  const r = journey.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (innerHeight * 0.55 - r.top - 40) / (r.height - 80)));
  journey.style.setProperty('--p', p.toFixed(3));
  const planeY = r.top + 40 + p * (r.height - 80);
  stops.forEach(li => {
    const d = $('.tl-dot', li).getBoundingClientRect();
    const hit = planeY >= d.top + d.height / 2;
    if (hit && !li.classList.contains('reached')) burst(d.left + d.width / 2, d.top + d.height / 2, 8);
    li.classList.toggle('reached', hit);
  });
}

/* ---------- places: hover (or tap) the pin to see a map of the job / school ---------- */
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
$$('[data-place]').forEach(card => {
  const place = card.dataset.place, q = encodeURIComponent(place);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'place-btn';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', `See the place: ${place}`);
  btn.innerHTML = '<svg aria-hidden="true"><use href="#i-pin"/></svg>see the place';
  $('.where', card).append(' ', btn);
  const box = document.createElement('div');
  box.className = 'place';
  box.innerHTML = `<p class="place-cap"><span></span><a href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">open ↗</a><button type="button" class="place-x" aria-label="Close map">×</button></p>`;
  $('.place-cap span', box).textContent = place;
  card.append(box);
  const show = on => {
    card.classList.toggle('show-place', on);
    btn.setAttribute('aria-expanded', on);
    if (on && !$('iframe', box)) { // map loads on first open only
      const f = document.createElement('iframe');
      f.title = `Map of ${place}`;
      f.src = `https://maps.google.com/maps?q=${q}&z=15&output=embed`;
      box.append(f);
    }
  };
  btn.addEventListener('click', () => show(!card.classList.contains('show-place')));
  $('.place-x', box).addEventListener('click', () => { show(false); btn.focus(); });
  card.addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
  if (finePointer) {
    $('.where', card).addEventListener('mouseenter', () => show(true));
    card.addEventListener('mouseleave', () => show(false));
  }
});

/* ---------- filmography: vertical scroll drives horizontal strip ---------- */
const filmo = $('#filmography'), track = $('.track');
let filmoDist = 0;
const stackedReel = matchMedia('(max-width: 600px)'); // phones: the reel runs down the page instead of sideways
function sizeFilmo() {
  if (stackedReel.matches) { filmoDist = 0; filmo.style.height = ''; track.style.transform = ''; return; }
  filmoDist = Math.max(0, track.scrollWidth - innerWidth + innerWidth * 0.1);
  filmo.style.height = `${innerHeight + filmoDist}px`;
}

/* ---------- copy email ---------- */
$$('[data-copy]').forEach(b => b.addEventListener('click', async e => {
  const text = b.dataset.copy;
  try { await navigator.clipboard.writeText(text); toast('email copied'); }
  catch { toast(text); } // clipboard blocked (e.g. http): just show it
  const r = b.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top, 8);
}));

/* ---------- lights down ---------- */
const themeBtn = $('.theme-btn');
function setTheme(dark, announce) {
  body.classList.toggle('dark', dark);
  themeBtn.setAttribute('aria-pressed', dark);
  themeBtn.setAttribute('aria-label', dark ? 'Lights up' : 'Lights down');
  localStorage.setItem('theme', dark ? 'dark' : 'light');
  emit('u:theme', dark);
  if (announce) { sfx(dark ? 'lightsDown' : 'lightsUp'); toast(dark ? 'lights down, the show is starting' : 'lights up'); }
}
setTheme(body.classList.contains('dark'));
themeBtn.addEventListener('click', () => setTheme(!body.classList.contains('dark'), true));

/* ---------- mobile menu ---------- */
const menuBtn = $('.menu-btn');
const setMenu = open => { body.classList.toggle('menu-open', open); menuBtn.setAttribute('aria-expanded', open); };
menuBtn.addEventListener('click', () => setMenu(!body.classList.contains('menu-open')));
$$('.topbar nav a').forEach(a => a.addEventListener('click', () => setMenu(false)));

/* ---------- rewind ---------- */
$('.rewind').addEventListener('click', () => { sfx('rewind'); scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });

/* ---------- letter → mailto ---------- */
$('#letterForm').addEventListener('submit', e => {
  e.preventDefault();
  const msg = $('#msg').value.trim(), from = $('#from').value.trim();
  if (!msg || !from) return;
  const href = `mailto:upasana2063@gmail.com?subject=${encodeURIComponent(`A letter from ${from}`)}&body=${encodeURIComponent(`Dear Upasana,\n\n${msg}\n\nyours,\n${from}`)}`;
  const r = $('.seal').getBoundingClientRect();
  burst(r.left + 20, r.top + 20, 24);
  sfx('letter');
  toast('sealed and sent');
  setTimeout(() => (location.href = href), 600);
});
new IntersectionObserver(([e]) => emit('u:envelope', e.isIntersecting ? 1 : 0), { threshold: 0.4 }).observe($('#letter'));

/* ---------- HUD, nav, scroll ---------- */
const scenes = $$('main > .scene');
const navLinks = $$('.topbar nav a');
const pad = n => String(n).padStart(2, '0');
function current() {
  const mid = innerHeight / 2;
  let idx = 0;
  scenes.forEach((s, i) => { if (s.getBoundingClientRect().top <= mid) idx = i; });
  return idx;
}
let lastIdx = -1;
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  $('#progressFill').style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  $('.rewind').classList.toggle('show', scrollY > innerHeight * 0.8);
  if (filmoDist) {
    // measured live: sections above (typewriter text, fonts) change height after load
    const p = Math.min(1, Math.max(0, -filmo.getBoundingClientRect().top / filmoDist));
    track.style.transform = `translateX(${-p * filmoDist}px)`;
  }
  tearTicket();
  travel();
  const fr = Math.floor(scrollY / 3); // 24 fps timecode from scroll distance
  $('#tc').textContent = `${pad(Math.floor(fr / 86400))}:${pad(Math.floor(fr / 1440) % 60)}:${pad(Math.floor(fr / 24) % 60)}:${pad(fr % 24)}`;
  const idx = current();
  if (idx !== lastIdx) {
    lastIdx = idx;
    $('#hudNum').textContent = pad(idx);
    $('#hudName').textContent = scenes[idx].dataset.name;
    emit('u:scene', idx);
    if (body.classList.contains('opened')) sfx('cue');
    navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === `#${scenes[idx].id}`));
  }
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { sizeFilmo(); onScroll(); });
addEventListener('load', () => { sizeFilmo(); onScroll(); });
document.fonts.ready.then(() => { sizeFilmo(); onScroll(); });
sizeFilmo(); onScroll();

/* ---------- keyboard ---------- */
const notes = $('#notes');
addEventListener('keydown', e => {
  if (e.target.closest('input, textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowright' || k === 'arrowleft') {
    e.preventDefault();
    const i = Math.min(scenes.length - 1, Math.max(0, current() + (k === 'arrowright' ? 1 : -1)));
    scenes[i].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  } else if (k === 'r') { emit('u:roll'); sfx('whoosh'); toast('barrel roll!'); }
  else if (k === 'l') setTheme(!body.classList.contains('dark'), true);
  else if (k === 'm') toggleMusic();
  else if (k === 's') sfxBtn.click();
  else if (k === 'f') { burst(innerWidth / 2, innerHeight / 2, 30); emit('u:bloom'); }
  else if (k === '`') { notes.open ? notes.close() : notes.showModal(); }
  else if (k === 'escape') setMenu(false);
});
addEventListener('u:charmpop', e => { $('#charmCount').textContent = e.detail; toast(['picked one!', 'so pretty', 'for your hair'][e.detail % 3]); });
addEventListener('u:kernels', e => ($('#kernelCount').textContent = e.detail));

/* ---------- skills: cast chips, languages say hi ---------- */
const tappable = (el, fn, label) => {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  if (label) el.setAttribute('aria-label', label);
  el.addEventListener('click', fn);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
};
$$('.chips, .langs').forEach(ul => ul.setAttribute('role', 'group'));
const chips = $$('.chip');
$('#castTotal').textContent = chips.length;
chips.forEach(c => {
  c.setAttribute('aria-pressed', 'false');
  tappable(c, () => {
    const on = c.getAttribute('aria-pressed') !== 'true';
    c.setAttribute('aria-pressed', on);
    const n = chips.filter(x => x.getAttribute('aria-pressed') === 'true').length;
    $('#castCount').textContent = n;
    sfx(on ? 'spotOn' : 'spotOff');
    const r = c.getBoundingClientRect();
    if (on) burst(r.left + r.width / 2, r.top, n === chips.length ? 40 : 8);
    if (n === chips.length) toast("that's a wrap, she's got them all");
    else if (on) toast(`cast: ${c.textContent.toLowerCase()}`);
  });
});
$$('.langs li').forEach(li => {
  const b = $('b', li), level = b.textContent;
  let t;
  tappable(li, () => {
    b.textContent = li.dataset.say;
    replay(b, 'saying');
    clearTimeout(t);
    t = setTimeout(() => (b.textContent = level), 2200);
  }, `${li.firstChild.textContent.trim()}, ${level}. Say hello`);
});

/* ---------- strengths: flip a card to see where it shows; play them as a trailer ---------- */
const strengths = $$('.strength');
function flip(card, on = !card.classList.contains('flipped')) {
  sfx('flick');
  replay(card, 'flipping');
  setTimeout(() => card.classList.toggle('flipped', on), reduce ? 0 : 220); // swap faces at the edge-on point
  card.setAttribute('aria-pressed', on);
}
strengths.forEach(c => {
  c.setAttribute('aria-pressed', 'false');
  tappable(c, () => flip(c));
});
const trailerBtn = $('#playTrailer');
trailerBtn.addEventListener('click', async () => {
  const wait = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));
  trailerBtn.disabled = true;
  strengths.forEach(c => flip(c, false));
  toast('lights down…');
  sfx('braam');
  await wait(700);
  for (const c of strengths) {
    c.classList.add('spot');
    flip(c, true);
    await wait(1700);
    flip(c, false);
    c.classList.remove('spot');
    await wait(350);
  }
  const r = $('.next').getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + 30, 30);
  sfx('braam');
  toast('coming soon to your team');
  trailerBtn.disabled = false;
});

/* ---------- off-screen: every hobby is a tap toy ---------- */
const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); el.addEventListener('animationend', () => el.classList.remove(cls), { once: true }); };
const overlay = cls => { if (reduce) return; const d = document.createElement('div'); d.className = cls; d.addEventListener('animationend', () => d.remove()); body.appendChild(d); };
let take = 0, bite = 0;

/* ---------- soundtrack: Bohemian Rhapsody through YouTube's own player (no song file hosted here) ---------- */
// Queen Official's video. YouTube refuses to play it on local addresses (error 150) but allows it on a real domain.
const VIDEO = 'fJ9rUzIMcZQ';
// Each scene plays its own part of the song. Start times (seconds) are approximate: nudge them here if a jump lands early or late.
const PARTS = [
  [0, 'intro'],                 // 00 opening
  [49, 'ballad'],               // 01 the script
  [110, 'ballad, verse two'],   // 02 filmography
  [156, 'guitar solo'],         // 03 education
  [182, 'opera'],               // 04 skills
  [212, 'opera, crescendo'],    // 05 the trailer
  [246, 'hard rock'],           // 06 off-screen
  [294, 'outro'],               // 07 the letter
];
const musicCard = $('.music-card'), playerBox = $('.player-box'), npBtn = $('.np-btn'), vinylBtn = $('[data-hobby="music"]');
let yt, ytReady = false, wantPlay = false, playing = false, sceneIdx = 0, partTimer;
// on by default; the visitor's own off switch is remembered for next visit
const autoplay = localStorage.getItem('music') !== 'off';
let silent = false; // waiting for the first tap: browsers (phones above all) only allow sound that starts inside one
function loadPlayer() {
  if ($('#yt-api')) return;
  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player('player', {
      host: 'https://www.youtube-nocookie.com', videoId: VIDEO, playerVars: { playsinline: 1, rel: 0 }, // privacy-enhanced mode
      events: {
        onReady: () => { ytReady = true; if (wantPlay) { wantPlay = false; startAt(sceneIdx); } },
        onStateChange: e => { if (e.data !== YT.PlayerState.BUFFERING) setPlaying(e.data === YT.PlayerState.PLAYING); },
        onError: () => { wantPlay = false; playerBox.hidden = true; $('.yt-fallback').hidden = false; toast('YouTube won’t play it on this address, so here’s a link'); },
      },
    });
  };
  const s = document.createElement('script');
  s.id = 'yt-api'; s.src = 'https://www.youtube.com/iframe_api';
  document.head.append(s);
}
// ready before anyone taps, so the tap that enters the hall can start sound straight away (phones insist on that)
if (autoplay) loadPlayer(); else addEventListener('load', () => setTimeout(loadPlayer, 1500));
// autoplay: the record starts with the tap that enters the hall. If the player is not ready by then it starts
// when it is, and any later tap retries inside that tap, for browsers that only allow sound right inside one.
const ua = navigator.userActivation; // missing on older Safari: then a click / key press counts as the tap
if (autoplay) addEventListener('u:enter', () => {
  playerBox.hidden = false; // iOS will not start a hidden player
  if (ytReady) startAt(sceneIdx); else { wantPlay = true; silent = true; }
}, { once: true });
const TAPS = ['touchend', 'click', 'keydown'];
const firstTap = e => {
  if (!silent || (ua ? !ua.isActive : e.type === 'touchend')) return; // a scroll is not a tap: keep waiting
  silent = false;
  TAPS.forEach(t => removeEventListener(t, firstTap, true));
  if (e.target.closest?.('.np-btn, [data-hobby="music"]') || e.key?.toLowerCase() === 'm') return; // that control starts it itself
  if (ytReady) startAt(sceneIdx); else wantPlay = true;
  setTimeout(() => { if (!playing) toast('♪ press play on the video in Music to start the song'); }, 3000); // a browser that still refuses
};
TAPS.forEach(t => addEventListener(t, firstTap, true));
/* player dock: lay the pinned player over its slot while the slot is on screen (see .player-box in style.css) */
const slot = $('.player-slot');
let slotOnScreen = false;
function placePlayer() {
  playerBox.classList.toggle('over-slot', slotOnScreen);
  if (!slotOnScreen) return playerBox.style.removeProperty('top'), playerBox.style.removeProperty('left'), playerBox.style.removeProperty('width');
  const r = slot.getBoundingClientRect();
  Object.assign(playerBox.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px` });
}
new IntersectionObserver(([e]) => { slotOnScreen = e.isIntersecting; placePlayer(); }).observe(slot);
addEventListener('scroll', () => slotOnScreen && placePlayer(), { passive: true });
addEventListener('resize', placePlayer);
new MutationObserver(() => (slot.hidden = playerBox.hidden)).observe(playerBox, { attributes: true, attributeFilter: ['hidden'] });
function startAt(i) { yt.seekTo(PARTS[i][0], true); yt.playVideo(); }
function setPlaying(on) {
  if (on === playing) return;
  playing = on;
  if (on) silent = false; // playing: a later tap must not restart it
  musicCard.classList.add('started');
  musicCard.classList.toggle('playing', on);
  for (const b of [vinylBtn, npBtn]) {
    b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', `${on ? 'Pause' : 'Play'} the soundtrack: Bohemian Rhapsody by Queen`);
  }
  npBtn.classList.toggle('playing', on);
  $('#hudSong').textContent = on ? PARTS[sceneIdx][1] : '';
  emit('u:music', on);
  toast(on ? `♪ ${PARTS[sceneIdx][1]}` : 'soundtrack paused');
}
function toggleMusic() {
  localStorage.setItem('music', playing || wantPlay ? 'off' : 'on'); // remember her choice
  loadPlayer();
  playerBox.hidden = false; // YouTube's rules: the player stays on the page while it plays
  if (!ytReady) { wantPlay = !wantPlay; toast(wantPlay ? 'cueing the record…' : 'soundtrack off'); return; }
  if (playing) yt.pauseVideo();
  else if (yt.getCurrentTime() < 1) startAt(sceneIdx); // first play starts at this scene's part
  else yt.playVideo();
}
// moving to another scene jumps to its part, once you have stayed there a moment
addEventListener('u:scene', e => {
  sceneIdx = e.detail;
  clearTimeout(partTimer);
  if (!playing) return;
  partTimer = setTimeout(() => {
    const [start, name] = PARTS[sceneIdx], end = PARTS[sceneIdx + 1]?.[0] ?? Infinity, t = yt.getCurrentTime();
    $('#hudSong').textContent = name;
    if (t >= start && t < end) return; // already in this part: keep listening
    yt.seekTo(start, true);
    toast(`♪ ${name}`);
  }, 900);
});
addEventListener('u:open', () => setTimeout(() => toast(autoplay ? (silent ? '♪ tap anywhere to start the soundtrack' : '♪ soundtrack on · ♪ up top to stop') : '♪ tap the equaliser up top for the soundtrack'), 2600), { once: true });
npBtn.addEventListener('click', toggleMusic);
addEventListener('u:vinyl', toggleMusic); // the 3D record in the scene
const HOBBY = {
  movies: (b, ico) => { sfx('clap'); replay(ico, 'play-jiggle'); toast(`scene 06, take ${++take}. action!`); },
  music: () => toggleMusic(),
  travel: (b, ico) => { sfx('whoosh'); replay(ico, 'play-fly'); toast('wheels up ✈'); },
  food: (b, ico) => { sfx('popcorn'); replay(ico, 'play-jiggle'); toast(['nom', 'one more bite?', 'dessert next', 'okay, full now'][bite++ % 4]); },
  dance: (b, ico) => { replay(ico, 'play-spin'); overlay('disco-lights'); toast('dance floor is open'); },
  photos: (b, ico) => { sfx('shutter'); overlay('flash'); $$('.snap').forEach(s => { s.style.translate = ''; replay(s, 'play-jiggle'); develop(s, true); }); toast('click! say cheese'); },
};
/* polaroids: tap to re-develop, drag (mouse/pen) to scatter them on the table */
let devs = 0, snapZ = 2;
function develop(s, quiet) {
  if (!quiet) sfx('paper');
  replay(s, 'developing');
  if (!quiet) toast(['shake it… developing', 'almost there…', devs ? 'fresh print' : 'psst, you can drag them too'][devs++ % 3]);
}
$$('.snap').forEach(s => {
  s.tabIndex = 0;
  s.setAttribute('role', 'button');
  s.setAttribute('aria-label', `Develop photo: ${$('figcaption', s).textContent}`);
  let sx, sy, ox = 0, oy = 0, moved = false, down = false;
  s.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') return; // touch keeps page scrolling; a tap still develops
    [ox = 0, oy = 0] = s.style.translate.split(' ').map(parseFloat).filter(n => !isNaN(n));
    sx = e.clientX - ox; sy = e.clientY - oy; moved = false; down = true;
    try { s.setPointerCapture(e.pointerId); } catch {} // keeps the drag when the cursor outruns the photo
    s.classList.add('lifted');
    s.style.zIndex = ++snapZ;
  });
  s.addEventListener('pointermove', e => {
    if (!down) return;
    const x = e.clientX - sx, y = e.clientY - sy;
    if (Math.hypot(x - ox, y - oy) > 4) moved = true;
    if (moved) s.style.translate = `${x}px ${y}px`;
  });
  const drop = () => { down = false; s.classList.remove('lifted'); };
  s.addEventListener('pointerup', drop);
  s.addEventListener('pointercancel', drop);
  s.addEventListener('click', () => { if (!moved) develop(s); moved = false; });
  s.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); develop(s); } });
});
$$('[data-hobby]').forEach(b => b.addEventListener('click', () => {
  HOBBY[b.dataset.hobby](b, $('svg', b));
  const r = b.getBoundingClientRect();
  burst(r.left + r.width / 2, r.top + r.height / 2, 10);
}));

/* ---------- custom cursor + flower trail ---------- */
if (matchMedia('(pointer: fine)').matches && !reduce) {
  body.classList.add('custom-cursor');
  const dot = $('.cursor .dot'), ring = $('.cursor .ring');
  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, lastTrail = 0;
  addEventListener('pointermove', e => {
    x = e.clientX; y = e.clientY;
    dot.style.transform = `translate(${x}px, ${y}px)`;
    body.classList.toggle('hover-ui', !!e.target.closest('a, button, input, textarea, [role=button]'));
    const now = performance.now();
    if (now - lastTrail > 70) {
      lastTrail = now;
      const s = charm('trail', [0, 1, 5][(now / 70 | 0) % 3]);
      s.style.left = `${x}px`; s.style.top = `${y}px`;
      s.addEventListener('animationend', () => s.remove());
      body.appendChild(s);
    }
  });
  (function follow() {
    rx += (x - rx) * 0.18; ry += (y - ry) * 0.18;
    ring.style.transform = `translate(${rx}px, ${ry}px)`;
    requestAnimationFrame(follow);
  })();
}
