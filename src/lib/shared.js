export const APP_NAME = 'TypeRush Arena';
export const TICK = 1 / 60;
export const TRACK = 2400;
export const LANES = [3, 4, 2, 5, 1, 6, 0, 7];

export const TIERS = {
  Beginner: [20, 30],
  Easy: [30, 40],
  Medium: [40, 55],
  Hard: [55, 75],
  Expert: [75, 100],
  Pro: [100, 120],
};

export const ACC = {
  Beginner: 0.97,
  Easy: 0.975,
  Medium: 0.98,
  Hard: 0.985,
  Expert: 0.99,
  Pro: 0.994,
};

export const NAMES = [
  'NeonFox', 'TurboKat', 'Apex9', 'Vandal', 'Glitch', 'Rexa',
  'Pixel', 'Drift', 'Nova', 'Zephyr', 'Blitz', 'Ghost',
];

export const COLS = [
  0x22e6ff, 0xff2bd6, 0xffd400, 0x5dffa0,
  0xff6a00, 0x9b5dff, 0xff4d6d, 0xffffff,
];

export const CT = [
  { n: 'Mitsubishi Lancer Evo X', cls: 'D', rank: 1031, stars: 3, s: [0.98, 0.98, 0.98], w: 1 },
  { n: 'Chevrolet Camaro LT', cls: 'D', rank: 1238, stars: 3, s: [1.04, 0.94, 1.04], w: 0 },
  { n: 'BMW Z4 LCI E89', cls: 'D', rank: 1111, stars: 3, s: [0.96, 0.9, 1.02], w: 0 },
  { n: 'Nissan 370Z Nismo', cls: 'C', rank: 1640, stars: 4, s: [1.0, 0.92, 1.04], w: 1 },
  { n: 'Apex GT', cls: 'C', rank: 1890, stars: 4, s: [1, 1, 1], w: 0 },
  { n: 'Vortex R', cls: 'B', rank: 2450, stars: 4, s: [1.08, 0.84, 1.08], w: 1 },
  { n: 'Titan RS', cls: 'A', rank: 3120, stars: 5, s: [1.04, 0.96, 1.06], w: 1 },
  { n: 'Phantom Hyper', cls: 'S', rank: 4280, stars: 6, s: [0.98, 0.86, 1.15], w: 1 },
];

export const TR = {
  neon: { bg: 0x0a0720, skyTop: 0x040212, skyBot: 0x24104a, fd: 0.0075, am: 0x7766bb, dl: 0xff9dec, e: [0x22e6ff, 0xff2bd6], p: [0x22e6ff, 0xff2bd6, 0xffd400, 0x5dffa0, 0x9b5dff], env: 'city' },
  tokyo: { bg: 0x14051a, skyTop: 0x06020d, skyBot: 0x3b0c2e, fd: 0.0095, am: 0x884466, dl: 0xff4d6d, e: [0xff2040, 0x22e6ff], p: [0xff2040, 0xff9d00, 0xff2bd6, 0xffffff, 0xffd400], env: 'city' },
  coast: { bg: 0xff7a3d, skyTop: 0x1b2d5e, skyBot: 0xff8c42, fd: 0.0045, am: 0xffbb88, dl: 0xffe0a0, e: [0xffd400, 0xff2bd6], p: [0xffd400, 0xff6a00, 0xff2bd6, 0xffffff, 0x22e6ff], env: 'ocean' },
  mountain: { bg: 0x0c1a2a, skyTop: 0x071320, skyBot: 0x2e4a66, fd: 0.011, am: 0x6688aa, dl: 0xaaccff, e: [0x5dffa0, 0x22e6ff], p: [0x5dffa0, 0x22e6ff, 0xffffff, 0x9b5dff, 0x5dffa0], env: 'alps' },
  dubai: { bg: 0xd9904a, skyTop: 0x336699, skyBot: 0xf4b266, fd: 0.0042, am: 0xffd4a3, dl: 0xfff0c0, e: [0xffd400, 0xffffff], p: [0xffd400, 0xffffff, 0x22e6ff, 0xffa040, 0xffffff], env: 'desert' },
  cyber: { bg: 0x05020f, skyTop: 0x020108, skyBot: 0x26063b, fd: 0.011, am: 0x663399, dl: 0xff2bd6, e: [0xff2bd6, 0x22e6ff], p: [0xff2bd6, 0x22e6ff, 0x9b5dff, 0xff2040, 0x5dffa0], env: 'city' },
  nevada: { bg: 0xc96236, skyTop: 0x285485, skyBot: 0xe68a4c, fd: 0.0045, am: 0xffaa77, dl: 0xffe5b4, e: [0xff9d00, 0xffd400], p: [0xd96b38, 0xb84a24, 0xff9d00, 0xf2b880, 0x8a3319], env: 'canyon' },
  iceland: { bg: 0x10283d, skyTop: 0x05101c, skyBot: 0x3a7ca5, fd: 0.0065, am: 0x88bbdd, dl: 0xd0f0ff, e: [0x5dffa0, 0x22e6ff], p: [0x88e0ff, 0x5dffa0, 0xffffff, 0x4db8ff, 0xa8f0ff], env: 'ice' },
  venice: { bg: 0x221c35, skyTop: 0x0e1428, skyBot: 0x704264, fd: 0.006, am: 0x9977aa, dl: 0xffc899, e: [0xffd400, 0x22e6ff], p: [0xffd400, 0xff8855, 0x22e6ff, 0xe8c5a0, 0xffffff], env: 'venice' },
  tahiti: { bg: 0x386641, skyTop: 0x2b6cb0, skyBot: 0x9ae6b4, fd: 0.004, am: 0xffe5b4, dl: 0xfff5d6, e: [0xffd400, 0x5dffa0], p: [0x6a994e, 0xa7c957, 0xbc6c25, 0xdda15e, 0xffffff], env: 'desert', glbUrl: '/maps/tahiti_dirt_track.glb' },
};

export const TN = {
  neon: ['Neon City', 'Glowing skyscrapers and gentle S-curves'],
  tokyo: ['Tokyo Night', 'Wet neon expressway under red towers'],
  coast: ['Sunset Coast', 'Oceanfront highway & golden-hour curves'],
  mountain: ['Alps Drift', 'Snow peaks, pine ridges & glowing tunnel'],
  dubai: ['Dubai Highway', 'Sunlit desert towers & high-speed straights'],
  cyber: ['Cyberpunk Arena', 'Twistiest circuit in magenta & cyan'],
  nevada: ['Nevada Canyon', 'Asphalt classic: red-rock mesas & desert heat'],
  iceland: ['Icelandic Ice', 'Glacier highway under northern lights'],
  venice: ['Venice Harbor', 'Twilight canals, stone arches & warm lanterns'],
  tahiti: ['Tahiti Dirt Track', '3D tropical dirt circuit (.glb)'],
};

export const LAY = {
  neon: [1.6, 0.0042, 0.5, 0.0031],
  tokyo: [2.6, 0.0075, 0.3, 0.004],
  coast: [1.8, 0.003, 1.2, 0.0025],
  mountain: [2.4, 0.0045, 2.0, 0.0035],
  dubai: [0.5, 0.0021, 0.3, 0.0022],
  cyber: [3, 0.009, 1.8, 0.006],
  nevada: [1.9, 0.0035, 1.1, 0.0028],
  iceland: [2.1, 0.004, 0.9, 0.0032],
  venice: [2.3, 0.0055, 0.4, 0.003],
  tahiti: [1.7, 0.0038, 0.8, 0.0028],
};

export const LC = {
  neon: [1, 0.85, 0.63],
  tokyo: [1, 0.4, 0.3],
  coast: [1, 0.7, 0.3],
  mountain: [0.6, 1, 0.8],
  dubai: [1, 0.9, 0.6],
  cyber: [1, 0.17, 0.84],
  nevada: [1, 0.65, 0.3],
  iceland: [0.5, 0.95, 1],
  venice: [1, 0.8, 0.5],
  tahiti: [1, 0.9, 0.65],
};

export const AV = ['🏎️', '🚀', '🦊', '🐉', '⚡', '🔥', '👾', '🎯'];

export const TRACK_AUDIO_FILES = {
  neon: '/audio/Neon_city.mp3',
  tokyo: '/audio/Tokyo_night.mp3',
  coast: '/audio/Sunset_coast.mp3',
  mountain: '/audio/Mountain_drift.mp3',
  dubai: '/audio/Dubai_highway.mp3',
  cyber: '/audio/Cyberpunk_arena.mp3',
  nevada: '/audio/Dubai_highway.mp3',
  iceland: '/audio/Mountain_drift.mp3',
  venice: '/audio/Sunset_coast.mp3',
  tahiti: '/audio/Sunset_coast.mp3',
};

export const ERROR_MESSAGES = {
  'no-room': 'Room not found',
  full: 'Room is full',
  'in-progress': 'Race already started',
  'keyboard-only': 'This room is keyboard-only',
  name: 'Name must be 3-16 letters or numbers',
  'not-all-ready': 'Everyone must be Ready',
  'need-2-racers': 'Need 2+ racers (add a bot)',
  'not-host': 'Only the host can do that',
  'rate-limited': 'Slow down',
  profanity: 'That custom text was rejected',
  'text-too-short': 'Custom text needs at least 10 characters',
};

export function rng(s) {
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WE = 'the cat run fast sky blue road car go win now fire star moon sun key type speed fly light wind hand fun jump gold dash rush beat'.split(' ');
const WM = 'engine nitro racing street driver neon bridge future rocket thunder control highway victory machine silver turbo circuit quantum horizon velocity chrome signal pulse legend'.split(' ');
const SENT = [
  'The engine hums quietly before the lights turn green.',
  'A fast typist leaves every careless mistake in the dust.',
  'Neon signs flicker above the wet road as the cars roll forward.',
  'Keep your eyes on the next word, not the one you just typed.',
  'Accuracy builds nitro, and nitro turns a good race into a great one.',
  'The finish line is closer than it looks, so do not slow down now.',
  'Every champion started with a slow lap and a lot of patience.',
  'Smooth rhythm beats frantic speed when the track begins to curve.',
  'Rain taps the windshield while the city glows in violet and gold.',
  'A single typo can cost a full second, so breathe and keep steady.',
  'Tonight the highway belongs to whoever types with a calm mind.',
  'The crowd cheers as the leader pulls ahead by a few meters.',
  'Shift your focus forward and let your fingers find the rhythm.',
  'A bright tunnel opens ahead, and the engines roar in reply.',
  'Practice makes the hands quick and the mind quiet.',
  'The checkpoint flashes green as the pack rushes through the gate.',
  'Mountain wind pushes at the car, but the wheel stays steady.',
  'Sunset paints the coastal road in long ribbons of orange light.',
  'Strong racers learn from each mistake and never repeat it twice.',
  'The desert highway stretches out like a silver thread to the horizon.',
  'Count the seconds, trust the practice, and finish with a clean run.',
  'Your best lap often comes right after your worst one.',
  'Cold air, warm tires, and a long straight road to test your speed.',
  'A steady pace will carry you farther than a sudden burst.',
  'The skyline blurs into streaks of blue as the speedometer climbs.',
  'Do not chase the cars ahead; type your own race and let them come.',
  'Fresh paint, sharp turns, and a trophy waiting at the end.',
  'Every second counts, and every correct letter pushes you onward.',
  'The pit crew waits in silence while the final lap begins.',
  'Lightning flickers over the arena as the engines roar to life.',
  'Read a few words ahead and your fingers will follow without effort.',
  'At full speed the world turns into a tunnel of light and sound.',
  'Good form is quiet, steady, and surprisingly fast.',
  'The last corner is the longest, but the line is in sight.',
  'A clean start decides more races than a daring finish.',
  'Race day begins with a deep breath and a firm grip on the keys.',
];
const PARA = [
  'Typing fast is mostly a matter of rhythm. Beginners tend to hit each key as a separate task, while skilled typists see whole words and let their fingers flow in a steady beat. Slow down just enough to stay accurate, and the speed will arrive on its own as the pattern becomes familiar.',
  'The city never sleeps, and tonight its streets are a racetrack. Rain slicks the asphalt, neon reflects in every puddle, and the drivers wait for the signal. When the lights change, the only thing that matters is the next letter, then the one after that, all the way to the line.',
  'A good racer reads the road far ahead of the car. In the same way, a good typist reads a few words ahead of the cursor. This habit keeps the hands moving smoothly through hard words, awkward punctuation, and long numbers without sudden stops or wild guesses.',
  'Mistakes are part of every race. What separates winners from the rest is how they recover. They notice the error, fix it calmly, and return to their rhythm at once. Panic only creates more errors, so a steady mind is the fastest upgrade you can install.',
  'On the coast road the sun sinks slowly into the sea, painting the sky in orange and pink. The cars glide along the curves in a long line, each driver focused on a single goal. Far ahead, the finish gate glows like a lantern, waiting for the first to arrive.',
  'Practice works best in short, focused sessions. Ten careful minutes beat an hour of tired, sloppy typing. Pay attention to the letters you miss most often, slow down on them, and let the pattern settle into memory. Progress is quiet, but it adds up faster than you expect.',
  'High in the mountains the road winds between dark pines and silver cliffs. Engines echo through a long tunnel, then burst back into the open air. The racers lean into each bend, trusting their training, and every correct keystroke carries them one step closer to the summit.',
  'Speed is exciting, but control is what wins. A calm typist keeps the hands relaxed, the shoulders low, and the eyes on the text. Nitro rewards a clean streak, so protect it. One careless slip resets the combo, while a long perfect run turns the race around.',
];

export function passage(d, r, n = 75, tt = 'words') {
  if (tt === 'sentences' || tt === 'paragraphs') {
    const L = tt === 'sentences' ? SENT : PARA;
    const goal = n * 7.5;
    const o = [];
    let len = 0;
    let last = -1;
    while (len < goal || !o.length) {
      let i = Math.floor(r() * L.length);
      if (i === last) i = (i + 1) % L.length;
      last = i;
      o.push(L[i]);
      len += L[i].length + 1;
    }
    let t = o.join(' ');
    if (d === 'easy') t = t.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/ +/g, ' ');
    return t;
  }
  const L = d === 'easy' ? WE : WM;
  const o = [];
  for (let i = 0; i < n; i++) {
    let w = L[Math.floor(r() * L.length)];
    if (d === 'hard' || d === 'expert') {
      if (r() < 0.2) w = w[0].toUpperCase() + w.slice(1);
      if (r() < 0.15) w += r() < 0.5 ? ',' : '.';
    }
    if (d === 'expert' && r() < 0.12) w += Math.floor(r() * 90 + 10);
    o.push(w);
  }
  return o.join(' ');
}

export function key(a, ch, tick, text) {
  a.total++;
  if (a.wrong > 0 || ch !== text[a.idx]) {
    a.wrong++;
    a.errs++;
    a.streak = 0;
    a.pen = 45;
  } else {
    a.idx++;
    a.correct++;
    a.streak++;
    a.ks.push(tick);
    a.nitro = Math.min(100, a.nitro + (a.streak >= 10 ? 3 : 1.5));
  }
}

export function back(a) {
  if (a.wrong > 0) a.wrong--;
}

export function nitro(a) {
  if (a.nt <= 0 && a.nitro >= 40) {
    a.nt = 180;
    a.nitro = 0;
  }
}

export function simRacer(a, tick, timed = false) {
  while (a.ks.length && a.ks[0] < tick - 300) a.ks.shift();
  const w = Math.max(2, Math.min(5, tick / 60));
  a.wpm = a.ks.length / 5 / (w / 60);
  if (a.pen > 0) a.pen--;
  if (a.nt > 0) a.nt--;
  else if (a.nitro >= 100 && (a.bot || a.auto)) nitro(a);
  let m = a.streak >= 50 ? 1.2 : a.streak >= 25 ? 1.12 : a.streak >= 10 ? 1.05 : 1;
  if (a.pen > 0) m *= 0.6;
  if (a.nt > 0) m *= 1.35;
  a.speed += (Math.min(130, a.wpm * 1.1 + 3) * m - a.speed) * 0.08;
  a.prev = a.pos;
  a.pos += a.speed * TICK;
  if (!timed && a.pos >= TRACK && a.fin < 0) a.fin = tick;
}

export function botStep(b, tick, text, r) {
  if (tick < b.next || b.fin >= 0) return;
  const g = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r());
  const nx = text[b.idx] || ' ';
  const ms = (60000 / (b.w0 * 5)) * Math.exp(0.25 * g) * (1 + 0.1 * Math.sin(tick / 900 + b.ph)) * (' ,.'.includes(nx) ? 1.3 : 1);
  b.next = tick + ms * 0.06;
  if (b.mode === 'ok') {
    if (r() > b.acc) {
      key(b, '~', tick, text);
      b.mode = 'wrong';
      b.left = Math.floor(r() * 3);
    } else {
      key(b, nx, tick, text);
    }
  } else if (b.mode === 'wrong') {
    if (b.left-- > 0) key(b, '~', tick, text);
    else b.mode = 'back';
  } else {
    back(b);
    if (b.wrong === 0) b.mode = 'ok';
  }
}

export function layout(trk, pos) {
  const L = LAY[trk] || LAY.neon;
  return [L[0] * 1e-4 * Math.sin(pos * L[1]), L[2] * 1e-4 * Math.sin(pos * L[3] + 1.3)];
}

export function achievements(s) {
  return [
    ['First race', s.races >= 1],
    ['First win', s.wins >= 1],
    ['10 races', s.races >= 10],
    ['50 WPM', s.best >= 50],
    ['80 WPM', s.best >= 80],
    ['100 WPM', s.best >= 100],
    ['98%+ accuracy race', s.bestAcc >= 98],
  ].map(([n, ok]) => ({ n, ok }));
}

export const ZS = { races: 0, wins: 0, best: 0, bestAcc: 0, chars: 0, wpmSum: 0 };

export function loadStats() {
  try {
    return Object.assign({}, ZS, JSON.parse(localStorage.getItem('tra_stats')));
  } catch {
    return { ...ZS };
  }
}

export function saveStat(win, wpm, acc, correct, total) {
  const s = loadStats();
  s.races++;
  if (win) s.wins++;
  s.best = Math.max(s.best, Math.round(wpm));
  if (total > 20) s.bestAcc = Math.max(s.bestAcc, Math.round(acc));
  s.chars += correct;
  s.wpmSum += wpm;
  try {
    localStorage.setItem('tra_stats', JSON.stringify(s));
  } catch {}
}

export function getDefaultCfg() {
  const isLowDevice =
    typeof window !== 'undefined' &&
    (window.innerWidth < 800 || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4);
  const rm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base = {
    q: isLowDevice ? 'medium' : 'high',
    fps: false,
    auto: false,
    bots: 3,
    tier: 'Medium',
    diff: 'medium',
    trk: 'neon',
    car: 0,
    col: 0,
    rm,
    mode: 'passage',
    dur: 60,
    wh: 0,
    ug: 8,
    sk: 0,
    vol: 0.6,
    mute: false,
    mvol: 0.7,
    f30: false,
    tt: 'words',
    ct: '',
    av: 0,
    customGlbId: null,
    customMapId: null,
    flip180: false,
  };
  try {
    const saved = JSON.parse(localStorage.getItem('tra'));
    if (saved) Object.assign(base, saved);
  } catch {}
  return base;
}

export function saveCfg(cfg) {
  try {
    localStorage.setItem('tra', JSON.stringify(cfg));
  } catch {}
}

export const friendIds = (rows, me) => ({
  friends: rows.filter((r) => r.status === 'accepted').map((r) => (r.requester === me ? r.addressee : r.requester)),
  incoming: rows.filter((r) => r.status === 'pending' && r.addressee === me).map((r) => r.requester),
});

export const inFilter = (n) => 'in.(' + n.map((x) => '"' + String(x).replace(/["\\]/g, '') + '"').join(',') + ')';
