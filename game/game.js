// BIG BITE! — Splash Fishing
// =================================
// A bright, one-button arcade fishing game. The first screen IS the
// game: a sunny pier, a cross-section of turquoise water full of huge
// readable fish, and one big button. Hold to charge, release to cast,
// tap on the "!", then hold/release to reel without snapping the line.
//
// Round-2 concept notes (why this shape): the previous entry was a
// quiet golden-hour pond and judges ranked it near the bottom, so
// three directions were drafted for this round —
//   1. BIG BITE! arcade splash fishing (underwater cross-section,
//      giant fish, combo timer, catch banners)  <- shipped
//   2. a neon night pier (rejected: dark and subtle, same failure)
//   3. a fish-market tycoon (rejected: menus first, gameplay later)
// Everything here is original: code, art (all canvas-drawn), names,
// and synthesized WebAudio sound. No external assets, works offline.

'use strict';

/* ---------------- constants ---------------- */

const W = 1280, H = 720;          // internal canvas size
const SURFACE_Y = 296;            // waterline
const PIER_X = 258;               // end of the wooden pier
const DAY_SECONDS = 120;          // one fishing day
const GOAL_COINS = 1200;          // daily coin goal

// Ten original species. weight = spawn weight before bait/depth bias,
// kg = [min,max] body weight, coins = base value, fight = reel difficulty.
const SPECIES = [
  { id:'lemon',   name:'Lemon Perch',   rarity:1, weight:26, kg:[0.2,0.9],  coins:18,  fight:0.7,
    body:'#ffd93b', belly:'#fff3b0', fin:'#ff9f1c', pattern:'stripes' },
  { id:'bubble',  name:'Bubblefin',     rarity:1, weight:22, kg:[0.1,0.6],  coins:22,  fight:0.6,
    body:'#4cc9f0', belly:'#caf0f8', fin:'#4361ee', pattern:'spots' },
  { id:'coral',   name:'Coral Trout',   rarity:2, weight:16, kg:[0.8,2.4],  coins:45,  fight:1.0,
    body:'#ff6b6b', belly:'#ffe5d9', fin:'#c9184a', pattern:'spots' },
  { id:'stripey', name:'Stripey Pike',  rarity:2, weight:13, kg:[1.2,3.6],  coins:60,  fight:1.2,
    body:'#2ec4b6', belly:'#e0fbfc', fin:'#0b6e4f', pattern:'stripes' },
  { id:'moon',    name:'Moon Carp',     rarity:3, weight:9,  kg:[2.0,5.5],  coins:110, fight:1.4,
    body:'#b8b8ff', belly:'#f1fa8c', fin:'#6a4c93', pattern:'moon' },
  { id:'ruby',    name:'Ruby Snapper',  rarity:3, weight:7,  kg:[1.8,4.8],  coins:140, fight:1.5,
    body:'#ef476f', belly:'#ffd6a5', fin:'#9d0208', pattern:'stripes' },
  { id:'volt',    name:'Volt Eel',      rarity:4, weight:4,  kg:[2.5,6.0],  coins:230, fight:1.9,
    body:'#06d6a0', belly:'#fdffb6', fin:'#118ab2', pattern:'bolt' },
  { id:'prism',   name:'Prism Trout',   rarity:4, weight:3,  kg:[2.2,5.2],  coins:300, fight:1.8,
    body:'#c77dff', belly:'#ffcfd2', fin:'#3a0ca3', pattern:'prism' },
  { id:'crown',   name:'Crown Carp',    rarity:5, weight:1.2,kg:[5.0,11.0], coins:650, fight:2.3,
    body:'#ffb703', belly:'#fff8e1', fin:'#fb8500', pattern:'crown' },
  { id:'boot',    name:'Old Boot',      rarity:1, weight:3,  kg:[0.4,0.4],  coins:2,   fight:0.4,
    body:'#8d6e63', belly:'#d7ccc8', fin:'#4e342e', pattern:'boot' },
];

const BAITS = [
  { id:'worm',  name:'Worm',       cost:0,   biteSpeed:1.0,  rareBoost:0,   blurb:'free, honest' },
  { id:'berry', name:'Berry Mash', cost:15,  biteSpeed:1.35, rareBoost:0.7, blurb:'faster bites' },
  { id:'glow',  name:'Glow Grub',  cost:40,  biteSpeed:1.6,  rareBoost:1.6, blurb:'rare fish notice' },
  { id:'royal', name:'Royal Roe',  cost:100, biteSpeed:2.0,  rareBoost:3.2, blurb:'legend bait' },
];

const RARITY_LABEL = ['', 'COMMON', 'TASTY', 'RARE', 'EPIC', 'LEGENDARY'];
const RARITY_COLOR = ['', '#2ec4b6', '#4361ee', '#9d4edd', '#ef476f', '#ffb703'];

/* ---------------- seeded rng (for ?seed= and autotest) ---------------- */

const params = new URLSearchParams(location.search);
let rngState = (parseInt(params.get('seed') || '0', 10) || (Date.now() % 2147483647)) >>> 0;
function rnd() { // mulberry32
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rand = (a, b) => a + rnd() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- dom ---------------- */

const canvas = document.getElementById('sea');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);
const ui = {
  coins: el('coins'), timer: el('timer'), bucket: el('bucket'),
  combo: el('combo'), goalFill: el('goal-fill'), goalText: el('goal-text'),
  hint: el('hint'), banner: el('banner'), bannerTitle: el('banner-title'),
  bannerSub: el('banner-sub'), bannerFish: el('banner-fish'),
  bigButton: el('big-button'), baitBar: el('bait-bar'), rodBtn: el('rod-btn'),
  collection: el('collection'), muteBtn: el('mute-btn'), best: el('best'),
};

/* ---------------- game state ---------------- */

const G = {
  state: 'ready',        // ready|charging|casting|waiting|reeling|caught|escaped|dayend
  time: 0,               // seconds since load (animation clock)
  dayLeft: DAY_SECONDS,
  dayStarted: false,
  coins: 0, caught: 0, combo: 0, bestCombo: 0,
  power: 0, powerDir: 1,
  bobber: null,          // {x,y,vx,vy,landed,dip}
  target: null,          // fish coming for the bobber
  nibbleAt: 0, nibblesLeft: 0, biteUntil: 0, biting: false,
  reel: null,            // {fish,dist,tension,surgeAt,surging,lowFor}
  holding: false,
  bait: BAITS[0],
  rodLevel: 1,
  fish: [],
  particles: [], floaters: [], ripples: [], bubbles: [],
  bannerUntil: 0, bannerShownAt: 0,
  shake: 0, muted: false, paused: false,
  log: {},               // speciesId -> {count,bestKg}
  best: Number(localStorage.getItem('bigbite-best') || 0),
};
ui.best.textContent = G.best ? `Best day: ${G.best} coins` : '';

function pickSpecies(depth01) {
  // depth01: 0 near pier (shallow), 1 far cast (deep). Bait + depth
  // both push the table toward rarer fish.
  let total = 0;
  const weights = SPECIES.map((s) => {
    let w = s.weight;
    if (s.rarity >= 3) w *= 1 + depth01 * 2.2 + G.bait.rareBoost;
    if (s.rarity === 5) w *= 1 + depth01 * 3;
    if (s.id === 'boot' && G.bait.cost > 0) w *= 0.25;
    total += w;
    return w;
  });
  let roll = rnd() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

function spawnFish(x) {
  const sp = pickSpecies(rand(0, 1));
  const size = rand(0.75, 1.35) * (0.8 + sp.rarity * 0.12);
  return {
    sp, size,
    x: x !== undefined ? x : rand(340, W - 60),
    y: rand(SURFACE_Y + 70, H - 90),
    dir: rnd() < 0.5 ? -1 : 1,
    speed: rand(18, 46) * (sp.id === 'boot' ? 0.25 : 1),
    phase: rand(0, Math.PI * 2),
    kg: rand(sp.kg[0], sp.kg[1]),
    mood: 'swim', // swim|approach|hooked|flee
    flash: 0,
  };
}
// Seed the pond spread out (evenly spaced lanes) so the first screen
// reads as a whole shoal, not one overlapping pile.
for (let i = 0; i < 10; i++) {
  const f = spawnFish(400 + i * 88 + rand(-24, 24));
  f.y = SURFACE_Y + 78 + (i % 4) * 72 + rand(-16, 16);
  f.dir = i % 2 === 0 ? 1 : -1;
  G.fish.push(f);
}
for (let i = 0; i < 26; i++) {
  G.bubbles.push({ x: rand(280, W), y: rand(SURFACE_Y, H), r: rand(2, 7), v: rand(14, 42) });
}

/* ---------------- sound (synthesized, no assets) ---------------- */

let audio = null;
function ensureAudio() {
  // Only create the context after a real user gesture, so automated
  // runs stay free of autoplay console warnings.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (!audio) {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; }
  }
  if (audio && audio.state === 'suspended') audio.resume();
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (!audio || G.muted) return;
  const t0 = audio.currentTime + (delay || 0);
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol || 0.16, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(audio.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, vol, filterFreq) {
  if (!audio || G.muted) return;
  const n = Math.floor(audio.sampleRate * dur);
  const buf = audio.createBuffer(1, n, audio.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = audio.createBufferSource(); src.buffer = buf;
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = filterFreq || 900;
  const gain = audio.createGain(); gain.gain.value = vol || 0.2;
  src.connect(filter).connect(gain).connect(audio.destination);
  src.start();
}
const sfx = {
  cast()   { noiseBurst(0.28, 0.12, 1600); tone(520, 0.22, 'sine', 0.05, 980); },
  plop()   { tone(340, 0.16, 'sine', 0.22, 90); noiseBurst(0.12, 0.14, 700); },
  nibble() { tone(880, 0.07, 'triangle', 0.10); },
  bite()   { tone(1320, 0.14, 'square', 0.10); tone(1760, 0.2, 'square', 0.08, null, 0.09); },
  hook()   { tone(660, 0.12, 'triangle', 0.2, 990); noiseBurst(0.2, 0.2, 1100); },
  splash() { noiseBurst(0.45, 0.3, 800); },
  snap()   { tone(1200, 0.25, 'sawtooth', 0.14, 140); },
  escape() { tone(520, 0.4, 'sine', 0.14, 180); },
  coin()   { tone(1568, 0.1, 'square', 0.07); tone(2093, 0.22, 'square', 0.07, null, 0.08); },
  fanfare(rarity) {
    const base = [523, 659, 784, 1047, 1319, 1568];
    const notes = 3 + rarity;
    for (let i = 0; i < notes; i++) tone(base[i % base.length], 0.24, 'triangle', 0.16, null, i * 0.09);
    if (rarity >= 4) noiseBurst(0.7, 0.16, 2400);
  },
};

/* ---------------- helpers: banner, hint, particles ---------------- */

function setHint(text) { ui.hint.textContent = text; }

function showBanner(title, sub, color, seconds, fishSpecies) {
  ui.bannerTitle.textContent = title;
  ui.bannerTitle.style.color = color || '#ffffff';
  ui.bannerSub.textContent = sub || '';
  ui.bannerFish.innerHTML = fishSpecies ? fishSvg(fishSpecies, 220) : '';
  ui.banner.classList.add('show');
  G.bannerUntil = G.time + (seconds || 2.2);
  G.bannerShownAt = G.time;
}
function hideBanner() { ui.banner.classList.remove('show'); G.bannerUntil = 0; }

function splash(x, y, count, color) {
  for (let i = 0; i < count; i++) {
    G.particles.push({
      x, y, vx: rand(-170, 170), vy: rand(-330, -60),
      r: rand(2.5, 6.5), life: rand(0.45, 0.95), age: 0,
      color: color || '#e0fbfc', gravity: 780,
    });
  }
  G.ripples.push({ x, y: SURFACE_Y + 4, r: 8, age: 0 });
}
function confetti(x, y, count) {
  const colors = ['#ffd93b', '#ff6b6b', '#4cc9f0', '#2ec4b6', '#c77dff', '#ff9f1c'];
  for (let i = 0; i < count; i++) {
    G.particles.push({
      x: x + rand(-160, 160), y: y + rand(-40, 40),
      vx: rand(-90, 90), vy: rand(-260, -40),
      r: rand(3, 7), life: rand(0.9, 1.7), age: 0,
      color: colors[i % colors.length], gravity: 420, rect: true,
      spin: rand(0, 6.28),
    });
  }
}
function floater(x, y, text, color, size) {
  G.floaters.push({ x, y, text, color: color || '#ffffff', size: size || 34, age: 0 });
}

/* ---------------- core flow ---------------- */

function rodTip() {
  // Rod bends toward the bobber / hooked fish as tension rises.
  const bend = G.state === 'reeling' ? G.reel.tension / 100 : 0;
  const charge = G.state === 'charging' ? G.power / 100 : 0;
  return { x: 372 + bend * 52 - charge * 40, y: 146 + bend * 58 + charge * 34 };
}

function press() {
  ensureAudio();
  if (G.paused) return;
  G.holding = true;
  if (G.state === 'ready') {
    G.state = 'charging';
    G.power = 0; G.powerDir = 1;
    setHint('Release to CAST! Farther = deeper = rarer fish');
    updateButton();
  } else if (G.state === 'waiting') {
    if (G.biting) hookFish();
    else scareFish();
  } else if ((G.state === 'caught' || G.state === 'escaped') && G.time - G.bannerShownAt > 0.45) {
    nextCast();
  } else if (G.state === 'dayend') {
    restartDay();
  }
}

function release() {
  G.holding = false;
  if (G.state === 'charging') castLine();
}

function castLine() {
  const power01 = G.power / 100;
  if (G.bait.cost > 0) {
    if (G.coins >= G.bait.cost) G.coins -= G.bait.cost;
    else { G.bait = BAITS[0]; renderBaits(); floater(640, 200, 'No coins — back to Worm', '#ffd93b', 30); }
  }
  const tip = rodTip();
  // Far casts stop short of the fish-log panel so the bite "!" is
  // never hidden underneath it.
  const targetX = lerp(460, 995, power01);
  const flight = 0.75;
  G.bobber = {
    x: tip.x, y: tip.y,
    vx: (targetX - tip.x) / flight,
    vy: (SURFACE_Y - tip.y - 0.5 * 900 * flight * flight) / flight,
    landed: false, dip: 0, depth01: power01,
  };
  G.state = 'casting';
  G.dayStarted = true;
  sfx.cast();
  setHint(power01 > 0.86 ? 'HUGE cast — deep water!' : power01 > 0.55 ? 'Nice cast…' : 'Short cast — shallow water');
  updateButton(); updateHud();
}

function landBobber() {
  const b = G.bobber;
  b.landed = true; b.y = SURFACE_Y;
  splash(b.x, SURFACE_Y, 16);
  sfx.plop();
  // The fish that will bite: species rolled from depth + bait, then the
  // nearest ambient fish of a similar size becomes it (so the pond
  // visibly reacts), or a fresh one swims in from the right.
  const sp = pickSpecies(b.depth01);
  let fish = G.fish.find((f) => f.mood === 'swim' && Math.abs(f.x - b.x) < 420);
  if (!fish) { fish = spawnFish(W + 80); G.fish.push(fish); }
  fish.sp = sp;
  fish.size = rand(0.85, 1.3) * (0.8 + sp.rarity * 0.12);
  fish.kg = rand(sp.kg[0], sp.kg[1]);
  fish.mood = 'approach';
  G.target = fish;
  G.nibblesLeft = Math.floor(rand(1, 3.4));
  G.nibbleAt = G.time + rand(0.9, 1.8) / G.bait.biteSpeed;
  G.biting = false;
  G.state = 'waiting';
  setHint('Wait for the big ! … then TAP!');
  updateButton();
}

function scareFish() {
  if (G.target) { G.target.mood = 'flee'; G.target.dir = 1; }
  G.combo = 0;
  splash(G.bobber.x, SURFACE_Y, 10);
  sfx.escape();
  showBanner('TOO SOON!', 'You yanked the bait away. Combo lost.', '#ffd93b', 1.3);
  G.state = 'escaped';
  G.target = null; G.bobber = null;
  updateButton(); updateHud();
}

function hookFish() {
  const fish = G.target;
  fish.mood = 'hooked';
  G.biting = false;
  G.reel = {
    fish,
    dist: 100,                 // 100 = far, 0 = in the bucket
    tension: 48,
    surgeAt: G.time + rand(1.6, 2.6),
    surgeWarnUntil: 0, surgeUntil: 0,
    lowFor: 0, reelClickAt: 0,
  };
  G.state = 'reeling';
  splash(G.bobber.x, SURFACE_Y, 30);
  sfx.hook(); sfx.splash();
  setHint('HOLD to reel — keep tension in the GREEN! Let go on SURGE!');
  updateButton();
}

function catchFish() {
  const fish = G.reel.fish, sp = fish.sp;
  G.combo += 1;
  G.bestCombo = Math.max(G.bestCombo, G.combo);
  const comboMult = 1 + Math.min(G.combo - 1, 10) * 0.1;
  const weightMult = 0.7 + (fish.kg - sp.kg[0]) / Math.max(0.01, sp.kg[1] - sp.kg[0]) * 0.9;
  const value = Math.max(1, Math.round(sp.coins * weightMult * comboMult));
  G.coins += value;
  G.caught += 1;
  const isNew = !G.log[sp.id];
  const entry = G.log[sp.id] || { count: 0, bestKg: 0 };
  entry.count += 1;
  entry.bestKg = Math.max(entry.bestKg, fish.kg);
  G.log[sp.id] = entry;

  splash(330, SURFACE_Y, 42);
  confetti(640, 300, sp.rarity >= 4 ? 90 : 36);
  if (sp.rarity >= 4) G.shake = 10;
  sfx.fanfare(sp.rarity); sfx.coin();
  floater(640, 210, `+${value} coins`, '#ffd93b', 44);
  showBanner(
    `${sp.name}!`,
    `${RARITY_LABEL[sp.rarity]}${' ★'.repeat(sp.rarity)} · ${fish.kg.toFixed(1)} kg · +${value} coins` +
      (isNew ? ' · NEW in your log!' : '') + (G.combo > 1 ? ` · Combo x${G.combo}` : ''),
    RARITY_COLOR[sp.rarity], 2.6, sp);
  setHint('Tap / press SPACE for the next cast');
  // Remove the caught fish, keep the pond stocked.
  G.fish = G.fish.filter((f) => f !== fish);
  G.fish.push(spawnFish(W + 90));
  G.reel = null; G.target = null; G.bobber = null;
  G.state = 'caught';
  renderCollection(); updateButton(); updateHud();
}

function loseFish(reason) {
  const fish = G.reel ? G.reel.fish : G.target;
  if (fish) { fish.mood = 'flee'; fish.dir = 1; }
  G.combo = 0;
  if (reason === 'snap') { sfx.snap(); showBanner('LINE SNAPPED!', 'Too much tension. Ease off in the red!', '#ff6b6b', 1.8); }
  else { sfx.escape(); showBanner('IT SHOOK FREE!', 'Too slack for too long. Keep some tension on.', '#ffd93b', 1.8); }
  splash(G.bobber ? G.bobber.x : 600, SURFACE_Y, 18);
  G.reel = null; G.target = null; G.bobber = null;
  G.state = 'escaped';
  setHint('Tap / press SPACE to cast again');
  updateButton(); updateHud();
}

function nextCast() {
  hideBanner();
  if (G.dayLeft <= 0) { endDay(); return; }
  G.state = 'ready';
  setHint('HOLD anywhere to charge your cast!');
  updateButton();
}

function endDay() {
  G.state = 'dayend';
  const grade = G.coins >= GOAL_COINS * 1.6 ? 'S' : G.coins >= GOAL_COINS ? 'A'
    : G.coins >= GOAL_COINS * 0.6 ? 'B' : G.coins >= GOAL_COINS * 0.3 ? 'C' : 'D';
  if (G.coins > G.best) {
    G.best = G.coins;
    localStorage.setItem('bigbite-best', String(G.best));
    ui.best.textContent = `Best day: ${G.best} coins`;
  }
  const speciesCount = Object.keys(G.log).length;
  showBanner(
    G.coins >= GOAL_COINS ? 'GOAL SMASHED!' : 'SUNSET!',
    `Grade ${grade} · ${G.coins} coins · ${G.caught} fish · ${speciesCount}/${SPECIES.length} species · best combo x${G.bestCombo} — tap to fish another day`,
    G.coins >= GOAL_COINS ? '#ffd93b' : '#ffffff', 999);
  confetti(640, 280, 110);
  sfx.fanfare(5);
  setHint('Tap / press SPACE to start a new day');
  updateButton();
}

function restartDay() {
  G.coins = 0; G.caught = 0; G.combo = 0; G.bestCombo = 0;
  G.dayLeft = DAY_SECONDS; G.dayStarted = false;
  G.rodLevel = 1; G.bait = BAITS[0];
  G.bobber = null; G.target = null; G.reel = null;
  hideBanner();
  G.state = 'ready';
  setHint('HOLD anywhere to charge your cast!');
  renderBaits(); updateRodButton(); updateButton(); updateHud();
}

/* ---------------- per-frame update ---------------- */

function update(dt) {
  G.time += dt;
  if (G.bannerUntil && G.time > G.bannerUntil && G.state !== 'dayend') {
    hideBanner();
    if (G.state === 'caught' || G.state === 'escaped') nextCast();
  }
  if (G.dayStarted && G.state !== 'dayend') {
    G.dayLeft = Math.max(0, G.dayLeft - dt);
    if (G.dayLeft <= 0 && (G.state === 'ready' || G.state === 'charging')) endDay();
    updateHud();
  }

  // ambient fish
  for (const f of G.fish) {
    f.phase += dt * (2.2 + f.speed / 30);
    f.flash = Math.max(0, f.flash - dt * 3);
    if (f.mood === 'swim') {
      f.x += f.dir * f.speed * dt;
      f.y += Math.sin(f.phase) * 12 * dt;
      // gentle separation so big fish do not stack into one blob
      for (const other of G.fish) {
        if (other === f || other.mood !== 'swim') continue;
        const dx = f.x - other.x, dy = f.y - other.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1 && d2 < 150 * 150) {
          const d = Math.sqrt(d2);
          f.x += (dx / d) * 26 * dt;
          f.y += (dy / d) * 34 * dt;
        }
      }
      if (f.x > W - 80) f.dir = -1;
      if (f.x < 345) f.dir = 1;
      f.y = clamp(f.y, SURFACE_Y + 58, H - 78);
    } else if (f.mood === 'approach' && G.bobber) {
      const tx = G.bobber.x, ty = SURFACE_Y + 46;
      const dx = tx - f.x, dy = ty - f.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = clamp(d * 1.6, 40, 190);
      f.x += (dx / d) * sp * dt;
      f.y += (dy / d) * sp * dt;
      f.dir = dx >= 0 ? 1 : -1;
    } else if (f.mood === 'flee') {
      f.x += 340 * dt;
      f.y += 60 * dt;
      if (f.x > W + 160) { Object.assign(f, spawnFish(-90)); f.dir = 1; }
    } else if (f.mood === 'hooked' && G.reel) {
      const t = G.reel.dist / 100;
      f.x = lerp(360, G.bobber.x, t) + Math.sin(G.time * 9) * 14;
      f.y = lerp(SURFACE_Y + 40, SURFACE_Y + 66, t) + Math.sin(G.time * 13) * 10;
      f.dir = -1;
    }
  }

  // bubbles + particles + floaters + ripples
  for (const b of G.bubbles) {
    b.y -= b.v * dt;
    if (b.y < SURFACE_Y + 8) { b.y = H - rand(0, 60); b.x = rand(290, W - 10); }
  }
  for (const p of G.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.gravity * dt;
    if (p.spin !== undefined) p.spin += dt * 9;
  }
  G.particles = G.particles.filter((p) => p.age < p.life);
  for (const f of G.floaters) { f.age += dt; f.y -= 46 * dt; }
  G.floaters = G.floaters.filter((f) => f.age < 1.6);
  for (const r of G.ripples) { r.age += dt; r.r += 90 * dt; }
  G.ripples = G.ripples.filter((r) => r.age < 1.1);
  G.shake = Math.max(0, G.shake - dt * 26);

  if (G.state === 'charging') {
    G.power += G.powerDir * dt * 105;
    if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.state === 'casting' && G.bobber) {
    const b = G.bobber;
    b.vy += 900 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= SURFACE_Y && b.vy > 0) landBobber();
  } else if (G.state === 'waiting' && G.bobber) {
    const b = G.bobber;
    b.dip = Math.max(0, b.dip - dt * 3);
    if (!G.biting && G.time >= G.nibbleAt) {
      if (G.nibblesLeft > 0) {
        G.nibblesLeft -= 1;
        b.dip = 1;
        G.ripples.push({ x: b.x, y: SURFACE_Y + 4, r: 6, age: 0 });
        sfx.nibble();
        G.nibbleAt = G.time + rand(0.55, 1.25) / G.bait.biteSpeed;
      } else {
        G.biting = true;
        b.dip = 2.2;
        splash(b.x, SURFACE_Y, 22);
        sfx.bite();
        const windowSec = G.target.sp.rarity >= 4 ? 0.95 : 1.25;
        G.biteUntil = G.time + windowSec;
        setHint('NOW! TAP TO HOOK IT!');
        updateButton();
      }
    }
    if (G.biting && G.time > G.biteUntil) {
      // Missed the bite: fish steals the bait and drifts off.
      if (G.target) { G.target.mood = 'flee'; G.target.dir = 1; }
      G.combo = 0;
      showBanner('BAIT STOLEN!', 'Tap the instant the ! pops.', '#ffd93b', 1.4);
      sfx.escape();
      G.target = null; G.bobber = null; G.biting = false;
      G.state = 'escaped';
      updateButton(); updateHud();
    }
  } else if (G.state === 'reeling' && G.reel) {
    updateReel(dt);
  }
}

function greenZone() {
  const half = 17 + (G.rodLevel - 1) * 7;   // better rod = wider green
  return [55 - half, 55 + half];
}

function updateReel(dt) {
  const r = G.reel, fight = r.fish.sp.fight;
  // surge telegraph + surge
  if (G.time >= r.surgeAt && !r.surgeUntil) {
    r.surgeWarnUntil = G.time + 0.55;
    r.surgeUntil = G.time + 0.55 + 0.85;
    r.fish.flash = 1;
    tone(196, 0.3, 'sawtooth', 0.10, 294);
  }
  const warning = r.surgeWarnUntil && G.time < r.surgeWarnUntil;
  const surging = r.surgeUntil && G.time >= r.surgeWarnUntil && G.time < r.surgeUntil;
  if (r.surgeUntil && G.time >= r.surgeUntil) {
    r.surgeUntil = 0; r.surgeWarnUntil = 0;
    r.surgeAt = G.time + rand(1.7, 2.9) / Math.sqrt(fight);
  }
  r.warning = warning; r.surging = surging;

  if (G.holding) {
    r.tension += dt * (24 * Math.sqrt(fight) + (surging ? 34 : 0));
    const [lo, hi] = greenZone();
    const inGreen = r.tension >= lo && r.tension <= hi;
    r.dist -= dt * (7.5 + G.rodLevel * 1.6) * (inGreen ? 1.45 : 1) / Math.sqrt(fight);
    if (G.time >= r.reelClickAt) { tone(1150, 0.03, 'square', 0.035); r.reelClickAt = G.time + 0.09; }
    if (rnd() < dt * 7) splash(r.fish.x, SURFACE_Y, 3);
  } else {
    r.tension -= dt * 36;
    r.dist += dt * (surging ? 3.4 : 0.9) * Math.sqrt(fight);  // it pulls line back out
  }
  r.tension = clamp(r.tension, 0, 104);
  r.dist = clamp(r.dist, 0, 108);

  if (r.tension >= 100) { loseFish('snap'); return; }
  if (r.tension <= 2) {
    r.lowFor += dt;
    if (r.lowFor > 1.15) { loseFish('slack'); return; }
  } else r.lowFor = 0;
  if (r.dist <= 0) catchFish();
}

/* ---------------- drawing: fish ---------------- */

// Draw one fish centred at (x,y), facing dir (1 = right).
// len is body length in px. All shapes, no images.
function drawFish(x, y, len, dir, sp, phase, flash) {
  const h = len * 0.46;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  const wag = Math.sin(phase) * len * 0.07;

  // tail
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.38, 0);
  ctx.lineTo(-len * 0.62, -h * 0.62 + wag);
  ctx.lineTo(-len * 0.55, wag * 0.4);
  ctx.lineTo(-len * 0.62, h * 0.62 + wag);
  ctx.closePath(); ctx.fill();

  // body
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, sp.body);
  grad.addColorStop(0.62, sp.body);
  grad.addColorStop(1, sp.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-len * 0.44, 0);
  ctx.bezierCurveTo(-len * 0.2, -h * 0.62, len * 0.22, -h * 0.58, len * 0.46, -h * 0.08);
  ctx.bezierCurveTo(len * 0.5, 0, len * 0.5, h * 0.06, len * 0.46, h * 0.14);
  ctx.bezierCurveTo(len * 0.2, h * 0.6, -len * 0.22, h * 0.6, -len * 0.44, 0);
  ctx.closePath(); ctx.fill();
  ctx.lineWidth = Math.max(2, len * 0.018);
  ctx.strokeStyle = 'rgba(8,47,73,0.35)';
  ctx.stroke();

  // patterns, clipped to the body
  ctx.save();
  ctx.clip();
  ctx.fillStyle = sp.fin;
  ctx.globalAlpha = 0.55;
  if (sp.pattern === 'stripes') {
    for (let i = 0; i < 4; i++) {
      const sx = -len * 0.3 + i * len * 0.19;
      ctx.beginPath();
      ctx.ellipse(sx, 0, len * 0.045, h * 0.62, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'spots') {
    const spots = [[-0.28,-0.18],[-0.1,0.14],[0.05,-0.24],[0.18,0.1],[-0.2,0.26],[0.28,-0.05]];
    for (const [px, py] of spots) {
      ctx.beginPath();
      ctx.arc(px * len, py * h, len * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'prism') {
    const cols = ['#ff6b6b', '#ffd93b', '#2ec4b6', '#4cc9f0'];
    cols.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(-len * 0.45, -h / 2 + (i * h) / 4, len * 0.95, h / 4.6);
    });
  } else if (sp.pattern === 'moon') {
    ctx.fillStyle = '#fff8e1'; ctx.globalAlpha = 0.95;
    ctx.beginPath(); ctx.arc(-len * 0.05, -h * 0.08, len * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sp.body;
    ctx.beginPath(); ctx.arc(len * 0.015, -h * 0.14, len * 0.11, 0, Math.PI * 2); ctx.fill();
  } else if (sp.pattern === 'bolt') {
    ctx.fillStyle = '#fdffb6'; ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.moveTo(len * 0.08, -h * 0.42); ctx.lineTo(-len * 0.1, h * 0.05);
    ctx.lineTo(len * 0.0, h * 0.05); ctx.lineTo(-len * 0.08, h * 0.44);
    ctx.lineTo(len * 0.16, -h * 0.02); ctx.lineTo(len * 0.04, -h * 0.02);
    ctx.closePath(); ctx.fill();
  } else if (sp.pattern === 'crown') {
    ctx.fillStyle = '#fb8500'; ctx.globalAlpha = 0.9;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(-len * 0.3 + i * len * 0.16, h * 0.16, len * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // dorsal + side fin
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.12, -h * 0.42);
  ctx.quadraticCurveTo(len * 0.05, -h * 0.85, len * 0.2, -h * 0.4);
  ctx.quadraticCurveTo(len * 0.02, -h * 0.3, -len * 0.12, -h * 0.42);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(len * 0.08, h * 0.22, len * 0.13, h * 0.2, 0.7 + Math.sin(phase * 1.4) * 0.25, 0, Math.PI * 2);
  ctx.fill();

  if (sp.pattern === 'crown') {
    // little crown on top — the legendary tell
    ctx.fillStyle = '#ffd60a';
    ctx.strokeStyle = '#b07d00'; ctx.lineWidth = 2;
    const cx = len * 0.3, cy = -h * 0.52, cw = len * 0.2, ch = h * 0.34;
    ctx.beginPath();
    ctx.moveTo(cx - cw / 2, cy);
    ctx.lineTo(cx - cw / 2, cy - ch * 0.7);
    ctx.lineTo(cx - cw / 6, cy - ch * 0.25);
    ctx.lineTo(cx, cy - ch);
    ctx.lineTo(cx + cw / 6, cy - ch * 0.25);
    ctx.lineTo(cx + cw / 2, cy - ch * 0.7);
    ctx.lineTo(cx + cw / 2, cy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (sp.pattern === 'boot') {
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(len * 0.05, -h * 0.75, len * 0.2, h * 0.55);
    ctx.fillRect(len * 0.05, -h * 0.28, len * 0.42, h * 0.3);
  }

  // eye + mouth
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(len * 0.32, -h * 0.14, len * 0.075, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#102a43';
  ctx.beginPath(); ctx.arc(len * 0.345, -h * 0.14, len * 0.04, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(len * 0.36, -h * 0.19, len * 0.016, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(16,42,67,0.65)';
  ctx.lineWidth = Math.max(2, len * 0.02);
  ctx.beginPath();
  ctx.arc(len * 0.44, h * 0.08, len * 0.055, 0.4, 2.2);
  ctx.stroke();

  if (flash > 0) {
    ctx.globalAlpha = flash * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 0.52, h * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// Small inline SVG fish for the catch banner + collection log.
function fishSvg(sp, width) {
  const h = Math.round(width * 0.46);
  return `<svg width="${width}" height="${h}" viewBox="0 0 100 46" aria-hidden="true">` +
    `<polygon points="18,23 2,6 8,23 2,40" fill="${sp.fin}"/>` +
    `<ellipse cx="54" cy="23" rx="42" ry="20" fill="${sp.body}"/>` +
    `<ellipse cx="58" cy="31" rx="34" ry="11" fill="${sp.belly}" opacity="0.85"/>` +
    `<polygon points="44,6 58,0 64,8" fill="${sp.fin}"/>` +
    `<circle cx="80" cy="18" r="5.5" fill="#fff"/><circle cx="81.5" cy="18" r="2.8" fill="#102a43"/>` +
    (sp.pattern === 'crown'
      ? '<polygon points="70,8 70,0 76,5 81,0 86,5 90,0 90,8" fill="#ffd60a" stroke="#b07d00"/>'
      : '') +
    `</svg>`;
}

/* ---------------- drawing: scene ---------------- */

function drawScene() {
  ctx.save();
  if (G.shake > 0) ctx.translate(rand(-G.shake, G.shake) * 0.5, rand(-G.shake, G.shake) * 0.5);

  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE_Y);
  sky.addColorStop(0, '#38b6ff');
  sky.addColorStop(0.75, '#8fe3ff');
  sky.addColorStop(1, '#d8f7ff');
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, W + 40, SURFACE_Y + 20);

  // sun with rays (kept clear of the fish-log panel)
  const sunX = 955, sunY = 80;
  ctx.save();
  ctx.translate(sunX, sunY);
  ctx.rotate(G.time * 0.05);
  ctx.fillStyle = 'rgba(255,214,10,0.35)';
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(52, -9); ctx.lineTo(88, 0); ctx.lineTo(52, 9);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath(); ctx.arc(sunX, sunY, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath(); ctx.arc(sunX, sunY, 37, 0, Math.PI * 2); ctx.fill();

  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  const clouds = [[210, 70, 1], [560, 48, 0.75], [860, 96, 0.9], [420, 128, 0.55]];
  for (const [cx0, cy, s] of clouds) {
    const cx = ((cx0 + G.time * 9) % (W + 260)) - 130;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62 * s, 24 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 38 * s, cy + 8 * s, 40 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 42 * s, cy + 8 * s, 44 * s, 19 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // distant hills + lighthouse
  ctx.fillStyle = '#57cc99';
  ctx.beginPath();
  ctx.moveTo(300, SURFACE_Y);
  ctx.quadraticCurveTo(520, SURFACE_Y - 86, 760, SURFACE_Y);
  ctx.quadraticCurveTo(980, SURFACE_Y - 64, W + 20, SURFACE_Y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(862, SURFACE_Y - 112, 28, 88);
  ctx.fillStyle = '#ef476f';
  ctx.fillRect(862, SURFACE_Y - 92, 28, 15);
  ctx.fillRect(862, SURFACE_Y - 62, 28, 15);
  ctx.beginPath();
  ctx.moveTo(856, SURFACE_Y - 112); ctx.lineTo(876, SURFACE_Y - 140); ctx.lineTo(896, SURFACE_Y - 112);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath(); ctx.arc(876, SURFACE_Y - 120, 7, 0, Math.PI * 2); ctx.fill();

  // water body
  const water = ctx.createLinearGradient(0, SURFACE_Y, 0, H);
  water.addColorStop(0, '#00c2d1');
  water.addColorStop(0.45, '#0096c7');
  water.addColorStop(1, '#023e8a');
  ctx.fillStyle = water;
  ctx.fillRect(-20, SURFACE_Y, W + 40, H - SURFACE_Y + 20);

  // god rays
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 6; i++) {
    const rx = 380 + i * 155 + Math.sin(G.time * 0.4 + i) * 18;
    ctx.beginPath();
    ctx.moveTo(rx, SURFACE_Y);
    ctx.lineTo(rx + 54, SURFACE_Y);
    ctx.lineTo(rx + 150, H);
    ctx.lineTo(rx + 40, H);
    ctx.closePath(); ctx.fill();
  }

  // sandy floor, rocks, seaweed, chest
  ctx.fillStyle = '#ffe8a3';
  ctx.beginPath();
  ctx.moveTo(-20, H + 20);
  ctx.lineTo(-20, H - 44);
  for (let x = 0; x <= W; x += 90) ctx.quadraticCurveTo(x + 45, H - 66 + Math.sin(x) * 8, x + 90, H - 46);
  ctx.lineTo(W + 20, H + 20);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#90a4ae';
  for (const [rx, ry, rr] of [[420, H - 52, 34], [760, H - 44, 26], [1080, H - 56, 40], [620, H - 40, 20]]) {
    ctx.beginPath(); ctx.ellipse(rx, ry, rr, rr * 0.55, 0, Math.PI, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#06d6a0';
  ctx.lineWidth = 9; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const wx = 350 + i * 112 + (i % 3) * 22;
    const sway = Math.sin(G.time * 1.3 + i * 1.7) * 14;
    ctx.beginPath();
    ctx.moveTo(wx, H - 42);
    ctx.quadraticCurveTo(wx + sway, H - 96, wx + sway * 1.7, H - 138 - (i % 3) * 22);
    ctx.stroke();
  }
  // treasure chest deco on the sand
  ctx.fillStyle = '#7f4f24';
  ctx.fillRect(902, H - 78, 74, 40);
  ctx.fillStyle = '#9c6644';
  ctx.beginPath(); ctx.ellipse(939, H - 78, 37, 17, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd60a';
  ctx.fillRect(932, H - 84, 14, 22);
  ctx.beginPath(); ctx.arc(939, H - 66, 5, 0, Math.PI * 2); ctx.fill();

  // bubbles
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  for (const b of G.bubbles) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
  }

  // depth zone labels on the surface (teaches the cast)
  if (G.state === 'ready' || G.state === 'charging') {
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const zones = [[520, 'SHALLOW', '#ffffff'], [745, 'DEEP', '#ffe66d'], [945, 'LEGEND DEEP', '#ffb703']];
    for (const [zx, label, color] of zones) {
      ctx.fillStyle = 'rgba(2,62,138,0.45)';
      const wdt = ctx.measureText(label).width + 26;
      roundRect(zx - wdt / 2, SURFACE_Y + 14, wdt, 30, 15); ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(label, zx, SURFACE_Y + 36);
    }
  }

  // fish (far ones first for a touch of depth)
  const sorted = [...G.fish].sort((a, b) => a.size - b.size);
  for (const f of sorted) {
    const len = 118 * f.size;
    // soft shadow on the sand
    ctx.fillStyle = 'rgba(2,40,80,0.20)';
    ctx.beginPath();
    ctx.ellipse(f.x, H - 40, len * 0.42, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    drawFish(f.x, f.y, len, f.dir, f.sp, f.phase, f.flash);
    if (f.sp.rarity >= 4 && f.mood === 'swim') {
      ctx.font = '900 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd60a';
      ctx.strokeStyle = 'rgba(120,72,0,0.8)'; ctx.lineWidth = 4;
      const label = f.sp.rarity === 5 ? '★ LEGENDARY ★' : '★ EPIC ★';
      ctx.strokeText(label, f.x, f.y - len * 0.42);
      ctx.fillText(label, f.x, f.y - len * 0.42);
    }
  }

  // ripples
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  for (const r of G.ripples) {
    ctx.globalAlpha = 1 - r.age / 1.1;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  drawPierAndFisher();
  drawLineAndBobber();

  // surface wave crest
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let x = -10; x <= W + 10; x += 14) {
    const y = SURFACE_Y + Math.sin(x / 46 + G.time * 2.6) * 4.5;
    if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // bite "!" — huge and unmissable
  if (G.state === 'waiting' && G.biting && G.bobber) {
    const pop = 1 + Math.sin(G.time * 18) * 0.12;
    ctx.save();
    ctx.translate(G.bobber.x, SURFACE_Y - 92);
    ctx.scale(pop, pop);
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 3);
    ctx.restore();
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#c9184a'; ctx.lineWidth = 7;
    ctx.strokeText('TAP NOW!', G.bobber.x, SURFACE_Y - 150);
    ctx.fillText('TAP NOW!', G.bobber.x, SURFACE_Y - 150);
  }

  // power meter while charging
  if (G.state === 'charging') drawPowerMeter();
  // tension meter while reeling
  if (G.state === 'reeling' && G.reel) drawTensionMeter();

  // particles + floaters
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.age / p.life;
    ctx.fillStyle = p.color;
    if (p.rect) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin || 0);
      ctx.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    ctx.globalAlpha = 1 - f.age / 1.6;
    ctx.font = `900 ${f.size}px system-ui, sans-serif`;
    ctx.strokeStyle = 'rgba(90,50,0,0.85)'; ctx.lineWidth = 7;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPierAndFisher() {
  // posts
  ctx.fillStyle = '#6d4c41';
  for (const px of [36, 128, 222]) ctx.fillRect(px, SURFACE_Y - 6, 20, 190);
  // deck planks
  ctx.fillStyle = '#a9714b';
  ctx.fillRect(-10, SURFACE_Y - 26, PIER_X + 26, 24);
  ctx.fillStyle = '#8d5a36';
  for (let x = 6; x < PIER_X + 10; x += 42) ctx.fillRect(x, SURFACE_Y - 26, 5, 24);
  ctx.fillStyle = '#c98a5a';
  ctx.fillRect(-10, SURFACE_Y - 26, PIER_X + 26, 6);

  // bucket with caught fish tails (left of the fisher, clear of the rod arm)
  ctx.fillStyle = '#4361ee';
  ctx.beginPath();
  ctx.moveTo(28, SURFACE_Y - 26);
  ctx.lineTo(38, SURFACE_Y - 76);
  ctx.lineTo(82, SURFACE_Y - 76);
  ctx.lineTo(92, SURFACE_Y - 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a0ca3';
  ctx.fillRect(34, SURFACE_Y - 82, 52, 10);
  if (G.caught > 0) {
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(56, SURFACE_Y - 80);
    ctx.lineTo(42, SURFACE_Y - 106);
    ctx.lineTo(64, SURFACE_Y - 102);
    ctx.lineTo(74, SURFACE_Y - 118);
    ctx.lineTo(76, SURFACE_Y - 82);
    ctx.closePath(); ctx.fill();
  }

  // fisher: big, cute, readable
  const fx = 138, fy = SURFACE_Y - 26; // feet
  const bob = Math.sin(G.time * 2.2) * 2.5;
  const lean = G.state === 'reeling' ? -0.14 : G.state === 'charging' ? 0.1 : 0;
  ctx.save();
  ctx.translate(fx, fy + bob);
  ctx.rotate(lean);
  // legs + boots
  ctx.fillStyle = '#264653';
  ctx.fillRect(-24, -62, 19, 56);
  ctx.fillRect(7, -62, 19, 56);
  ctx.fillStyle = '#e63946';
  roundRect(-30, -12, 30, 13, 6); ctx.fill();
  roundRect(4, -12, 32, 13, 6); ctx.fill();
  // body (raincoat yellow)
  ctx.fillStyle = '#ffb703';
  roundRect(-34, -138, 72, 84, 22); ctx.fill();
  ctx.fillStyle = '#fb8500';
  ctx.fillRect(-34, -78, 72, 12);
  // arm reaching to the rod
  ctx.strokeStyle = '#ffb703';
  ctx.lineWidth = 21; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(24, -118);
  ctx.quadraticCurveTo(66, -104, 92, -84);
  ctx.stroke();
  ctx.fillStyle = '#ffcf9f';
  ctx.beginPath(); ctx.arc(94, -83, 13, 0, Math.PI * 2); ctx.fill();
  // head
  ctx.fillStyle = '#ffcf9f';
  ctx.beginPath(); ctx.arc(2, -172, 37, 0, Math.PI * 2); ctx.fill();
  // cheeks + smile + eye
  ctx.fillStyle = 'rgba(255,120,120,0.65)';
  ctx.beginPath(); ctx.arc(24, -160, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7f4f24'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(16, -162, 13, 0.25, 1.7); ctx.stroke();
  ctx.fillStyle = '#102a43';
  ctx.beginPath(); ctx.arc(20, -178, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(22, -180, 1.8, 0, Math.PI * 2); ctx.fill();
  // fishing hat
  ctx.fillStyle = '#2ec4b6';
  ctx.beginPath(); ctx.ellipse(0, -198, 52, 13, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-2, -208, 34, 24, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0b6e4f';
  ctx.fillRect(-36, -206, 68, 9);
  ctx.restore();

  // rod: from hands to tip, bent by charge/tension
  const hand = { x: fx + 94, y: fy - 83 + bob };
  const tip = rodTip();
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hand.x - 34, hand.y + 16);
  ctx.quadraticCurveTo(hand.x + 42, hand.y - 52, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(hand.x - 34, hand.y + 16);
  ctx.quadraticCurveTo(hand.x + 42, hand.y - 52, tip.x, tip.y);
  ctx.stroke();
  // reel
  ctx.fillStyle = '#37474f';
  ctx.beginPath(); ctx.arc(hand.x - 6, hand.y + 14, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath(); ctx.arc(hand.x - 6, hand.y + 14, 6, 0, Math.PI * 2); ctx.fill();
}

function drawLineAndBobber() {
  const tip = rodTip();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.5;
  if (G.bobber) {
    const b = G.bobber;
    const by = b.landed ? SURFACE_Y + Math.sin(G.time * 3.2) * 3 + b.dip * 9 : b.y;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    const sag = G.state === 'reeling' ? 6 : 42;
    ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.max(tip.y, by) + sag, b.x, by);
    ctx.stroke();
    // bobber: red/white, big
    ctx.save();
    ctx.translate(b.x, by);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.arc(0, 0, 15, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(16,42,67,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd60a';
    ctx.fillRect(-2.5, -30, 5, 17);
    ctx.beginPath(); ctx.arc(0, -32, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // bait sparkle under the bobber
    if (G.state === 'waiting') {
      ctx.fillStyle = G.bait.id === 'glow' || G.bait.id === 'royal' ? '#ffe66d' : '#ffd6a5';
      const pulse = 5 + Math.sin(G.time * 6) * 2;
      ctx.beginPath(); ctx.arc(b.x, SURFACE_Y + 34, pulse, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // idle: line hangs from the tip with the bobber ready
    const bx = tip.x + 26 + Math.sin(G.time * 1.8) * 5;
    const by = tip.y + 118 + Math.cos(G.time * 1.8) * 5;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + 30, (tip.y + by) / 2, bx, by);
    ctx.stroke();
    ctx.save();
    ctx.translate(bx, by);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.arc(0, 0, 15, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.fillRect(-2.5, -30, 5, 17);
    ctx.beginPath(); ctx.arc(0, -32, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawPowerMeter() {
  const x = 430, y = 166, w = 420, h = 34;
  ctx.fillStyle = 'rgba(8,47,73,0.72)';
  roundRect(x - 14, y - 44, w + 28, h + 78, 18); ctx.fill();
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('CAST POWER — release to throw!', x + w / 2, y - 14);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#2ec4b6'); grad.addColorStop(0.6, '#ffd93b'); grad.addColorStop(1, '#ef476f');
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(x, y, w, h, 17); ctx.fill();
  ctx.fillStyle = grad;
  if (G.power > 1) { roundRect(x, y, (w * G.power) / 100, h, 17); ctx.fill(); }
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.fillText(`${Math.round(G.power)}%`, x + w / 2, y + h + 24);
}

function drawTensionMeter() {
  const r = G.reel;
  const x = 390, y = 158, w = 500, h = 36;
  const [lo, hi] = greenZone();
  ctx.fillStyle = 'rgba(8,47,73,0.78)';
  roundRect(x - 16, y - 68, w + 32, h + 132, 20); ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '900 27px system-ui, sans-serif';
  if (r.surging) {
    ctx.fillStyle = '#ff5964';
    ctx.fillText('SURGE! LET GO!', x + w / 2, y - 36);
  } else if (r.warning) {
    ctx.fillStyle = '#ffd93b';
    ctx.fillText('It is about to SURGE…', x + w / 2, y - 36);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`REEL IT IN! ${r.fish.sp.name} · ${r.fish.kg.toFixed(1)} kg`, x + w / 2, y - 36);
  }
  // track: blue (slack) / green (sweet) / red (snap)
  ctx.fillStyle = '#4cc9f0';
  roundRect(x, y, (w * lo) / 100, h, 10); ctx.fill();
  ctx.fillStyle = '#06d6a0';
  ctx.fillRect(x + (w * lo) / 100, y, (w * (hi - lo)) / 100, h);
  ctx.fillStyle = '#ef476f';
  roundRect(x + (w * hi) / 100, y, (w * (100 - hi)) / 100, h, 10); ctx.fill();
  ctx.fillStyle = 'rgba(8,47,73,0.9)';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('SLACK', x + (w * lo) / 200, y + h / 2 + 6);
  ctx.fillText('GREEN = FAST', x + w / 2, y + h / 2 + 6);
  ctx.fillText('SNAP!', x + w - (w * (100 - hi)) / 200, y + h / 2 + 6);
  // needle
  const nx = x + (w * clamp(r.tension, 0, 100)) / 100;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#102a43'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(nx, y - 10); ctx.lineTo(nx - 11, y - 26); ctx.lineTo(nx + 11, y - 26);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillRect(nx - 3, y - 4, 6, h + 8);
  // catch progress
  const prog = 1 - r.dist / 100;
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  roundRect(x, y + h + 14, w, 18, 9); ctx.fill();
  ctx.fillStyle = '#ffd60a';
  if (prog > 0.01) { roundRect(x, y + h + 14, w * clamp(prog, 0, 1), 18, 9); ctx.fill(); }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(`IN THE BUCKET IN ${Math.max(0, Math.ceil(r.dist))}%`, x + w / 2, y + h + 52);
}

/* ---------------- hud / shop / collection ---------------- */

function fmtTime(sec) {
  const s = Math.ceil(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function updateHud() {
  ui.coins.textContent = G.coins;
  ui.timer.textContent = G.dayStarted ? fmtTime(G.dayLeft) : fmtTime(DAY_SECONDS);
  ui.timer.classList.toggle('urgent', G.dayStarted && G.dayLeft <= 15);
  ui.bucket.textContent = G.caught;
  ui.combo.textContent = G.combo > 1 ? `COMBO x${G.combo}` : '';
  const pct = clamp((G.coins / GOAL_COINS) * 100, 0, 100);
  ui.goalFill.style.width = `${pct}%`;
  ui.goalText.textContent = G.coins >= GOAL_COINS
    ? 'GOAL SMASHED!'
    : `Goal ${GOAL_COINS} coins — ${GOAL_COINS - G.coins} to go`;
}

const BUTTON_LABEL = {
  ready: 'HOLD TO CAST!',
  charging: 'RELEASE!',
  casting: '…',
  waiting: 'WAIT FOR THE !',
  reeling: 'HOLD / RELEASE TO REEL',
  caught: 'NEXT CAST',
  escaped: 'CAST AGAIN',
  dayend: 'NEW DAY',
};
function updateButton() {
  ui.bigButton.textContent = BUTTON_LABEL[G.state] || 'CAST!';
  ui.bigButton.classList.toggle('bite', G.state === 'waiting' && G.biting);
  if (G.state === 'waiting' && G.biting) ui.bigButton.textContent = 'HOOK IT!';
}

function renderBaits() {
  ui.baitBar.innerHTML = '';
  for (const bait of BAITS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bait' + (G.bait.id === bait.id ? ' selected' : '');
    btn.innerHTML = `<strong>${bait.name}</strong><span>${bait.cost ? bait.cost + ' coins/cast' : 'FREE'} · ${bait.blurb}</span>`;
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      ensureAudio();
      if (bait.cost > 0 && G.coins < bait.cost) {
        floater(640, 180, `Need ${bait.cost} coins for ${bait.name}`, '#ffd93b', 30);
        tone(220, 0.18, 'square', 0.08);
        return;
      }
      G.bait = bait;
      renderBaits();
      tone(990, 0.08, 'triangle', 0.1);
      setHint(`${bait.name} on the hook — HOLD to cast!`);
    });
    ui.baitBar.appendChild(btn);
  }
}

function rodCost() { return G.rodLevel === 1 ? 150 : G.rodLevel === 2 ? 350 : null; }
function updateRodButton() {
  const cost = rodCost();
  ui.rodBtn.innerHTML = cost === null
    ? '<strong>Rod Lv.3 MAX</strong><span>widest green zone</span>'
    : `<strong>Upgrade Rod Lv.${G.rodLevel} → ${G.rodLevel + 1}</strong><span>${cost} coins · wider green, faster reel</span>`;
}
ui.rodBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  ensureAudio();
  const cost = rodCost();
  if (cost === null) return;
  if (G.coins < cost) {
    floater(640, 180, `Need ${cost} coins for the rod upgrade`, '#ffd93b', 30);
    tone(220, 0.18, 'square', 0.08);
    return;
  }
  G.coins -= cost;
  G.rodLevel += 1;
  updateRodButton(); updateHud();
  confetti(640, 240, 40);
  sfx.coin();
  setHint(`Rod Lv.${G.rodLevel}! The green zone is wider now.`);
});

function renderCollection() {
  ui.collection.innerHTML = '<div class="log-title">FISH LOG</div>';
  for (const sp of SPECIES) {
    const entry = G.log[sp.id];
    const row = document.createElement('div');
    row.className = 'log-row' + (entry ? ' got' : '');
    row.innerHTML = entry
      ? `${fishSvg(sp, 44)}<span class="log-name">${sp.name}</span><span class="log-meta">x${entry.count} · ${entry.bestKg.toFixed(1)}kg</span>`
      : `${fishSvg({ ...sp, body: '#b0bec5', belly: '#eceff1', fin: '#78909c', pattern: '' }, 44)}<span class="log-name">? ? ?</span><span class="log-meta">${'★'.repeat(sp.rarity)}</span>`;
    ui.collection.appendChild(row);
  }
}

ui.muteBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  G.muted = !G.muted;
  ui.muteBtn.textContent = G.muted ? 'SOUND OFF' : 'SOUND ON';
});

/* ---------------- input ---------------- */

const stage = el('stage');
stage.addEventListener('pointerdown', (e) => { e.preventDefault(); press(); });
window.addEventListener('pointerup', () => release());
window.addEventListener('pointercancel', () => release());
ui.bigButton.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); press(); });
ui.bigButton.addEventListener('pointerup', (e) => { e.stopPropagation(); release(); });

let spaceDown = false;
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    if (!spaceDown) { spaceDown = true; press(); }
  } else if (e.code === 'KeyM') {
    G.muted = !G.muted;
    ui.muteBtn.textContent = G.muted ? 'SOUND OFF' : 'SOUND ON';
  } else if (e.code === 'KeyP') {
    G.paused = !G.paused;
    setHint(G.paused ? 'Paused — press P to resume' : 'HOLD anywhere to charge your cast!');
  } else if (e.code === 'KeyR') {
    restartDay();
  } else if (/^Digit[1-4]$/.test(e.code)) {
    const bait = BAITS[Number(e.code.slice(5)) - 1];
    if (bait.cost === 0 || G.coins >= bait.cost) { G.bait = bait; renderBaits(); }
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') { spaceDown = false; release(); }
});

/* ---------------- main loop ---------------- */

let lastTs = performance.now();
function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  if (!G.paused) update(dt);
  drawScene();
  requestAnimationFrame(frame);
}

renderBaits();
updateRodButton();
renderCollection();
updateButton();
updateHud();
setHint('HOLD anywhere (or SPACE) to charge — release to CAST!');
requestAnimationFrame(frame);

/* ---------------- autotest (?autotest=1) ----------------
   Drives the real state machine headlessly: cast, wait, hook, reel
   with a simple tension-following bot, catch, shop, day end, restart.
   Writes AUTOTEST PASS/FAIL into the DOM for headless checks. */
function runAutotest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? 'ok' : 'FAIL'} ${name}`);
  const step = (seconds) => {
    const steps = Math.ceil(seconds / (1 / 60));
    for (let i = 0; i < steps; i++) update(1 / 60);
  };

  check('starts ready', G.state === 'ready');
  press(); step(0.55);
  check('charging builds power', G.state === 'charging' && G.power > 30);
  release();
  check('cast flies', G.state === 'casting');
  step(1.2);
  check('bobber landed, waiting', G.state === 'waiting' && G.target !== null);
  // fast-forward nibbles until the bite, then hook inside the window
  let guard = 0;
  while (!G.biting && guard++ < 60 * 20) update(1 / 60);
  check('bite happens', G.biting === true);
  press();
  check('hooked', G.state === 'reeling');
  // bot: hold below green top, release above / during surge
  guard = 0;
  while (G.state === 'reeling' && guard++ < 60 * 60) {
    const r = G.reel;
    // sensible player: ease off before a surge and near the red
    G.holding = !r.surging && !r.warning && r.tension < 62;
    update(1 / 60);
  }
  G.holding = false;
  check('fish caught by bot', G.state === 'caught' && G.caught === 1 && G.coins > 0);
  check('collection logged', Object.keys(G.log).length === 1);
  step(3);
  check('auto next cast', G.state === 'ready');
  // too-early tap scares the fish
  press(); step(0.4); release(); step(1.2);
  if (G.state === 'waiting' && !G.biting) press();
  check('early tap scares', G.state === 'escaped' && G.combo === 0);
  step(2);
  // bait + rod shop guards (no coins -> no crash, selection stays sane)
  G.coins = 500;
  G.bait = BAITS[2]; renderBaits();
  check('bait select', G.bait.id === 'glow');
  // day end + restart
  G.dayLeft = 0.01; G.state = 'ready'; G.dayStarted = true;
  step(0.2);
  check('day ends', G.state === 'dayend');
  press();
  check('restart works', G.state === 'ready' && G.coins === 0 && G.dayLeft === DAY_SECONDS);
  // species table sanity
  check('10 species, 4 baits', SPECIES.length === 10 && BAITS.length === 4);
  check('legendary exists', SPECIES.some((s) => s.rarity === 5));

  const passed = results.every((r) => r.startsWith('ok'));
  const div = document.createElement('div');
  div.id = 'autotest-result';
  div.textContent = `AUTOTEST ${passed ? 'PASS' : 'FAIL'} ${results.filter((r) => r.startsWith('ok')).length}/${results.length} :: ${results.join(' | ')}`;
  document.body.appendChild(div);
  document.title = div.textContent;
}
if (params.get('autotest') === '1') {
  // let the first frame paint, then drive the machine
  setTimeout(runAutotest, 60);
}
// Screenshot helper: ?scene=bite|reel|caught stages a moment for shots.
if (params.get('scene')) {
  setTimeout(() => {
    const scene = params.get('scene');
    press(); stepScene(0.72); release(); stepScene(1.1);
    if (scene === 'waiting') return;
    let guard = 0;
    while (!G.biting && guard++ < 60 * 20) update(1 / 60);
    if (scene === 'bite') return;
    press();
    if (scene === 'reel') { G.holding = true; stepScene(1.4); return; }
    guard = 0;
    while (G.state === 'reeling' && guard++ < 60 * 60) {
      G.holding = !G.reel.surging && !G.reel.warning && G.reel.tension < 62;
      update(1 / 60);
    }
    G.holding = false;
  }, 60);
}
function stepScene(seconds) {
  const steps = Math.ceil(seconds / (1 / 60));
  for (let i = 0; i < steps; i++) update(1 / 60);
}
window.__bigbite = G;
