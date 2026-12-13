// Shared gameplay logic. Same formulas as the solo client. Pure + seeded. 60 sim ticks per second.
export const TRACK = 2400;
export const TIERS = { Beginner: [20, 30], Easy: [30, 40], Medium: [40, 55], Hard: [55, 75], Expert: [75, 100], Pro: [100, 120] };
export const ACC = { Beginner: .97, Easy: .975, Medium: .98, Hard: .985, Expert: .99, Pro: .994 };
export const TF = { Beginner: 1.04, Easy: 1.12, Medium: 1.17, Hard: 1.21, Expert: 1.25, Pro: 1.28 };
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const WE = 'the cat run fast sky blue road car go win now fire star moon sun key type speed fly light wind hand fun jump gold dash rush beat'.split(' ');
const WM = 'engine nitro racing street driver neon bridge future rocket thunder control highway victory machine silver turbo circuit quantum horizon velocity chrome signal pulse legend'.split(' ');
export const SENT=["The engine hums quietly before the lights turn green.", "A fast typist leaves every careless mistake in the dust.", "Neon signs flicker above the wet road as the cars roll forward.", "Keep your eyes on the next word, not the one you just typed.", "Accuracy builds nitro, and nitro turns a good race into a great one.", "The finish line is closer than it looks, so do not slow down now.", "Every champion started with a slow lap and a lot of patience.", "Smooth rhythm beats frantic speed when the track begins to curve.", "Rain taps the windshield while the city glows in violet and gold.", "A single typo can cost a full second, so breathe and keep steady.", "Tonight the highway belongs to whoever types with a calm mind.", "The crowd cheers as the leader pulls ahead by a few meters.", "Shift your focus forward and let your fingers find the rhythm.", "A bright tunnel opens ahead, and the engines roar in reply.", "Practice makes the hands quick and the mind quiet.", "The checkpoint flashes green as the pack rushes through the gate.", "Mountain wind pushes at the car, but the wheel stays steady.", "Sunset paints the coastal road in long ribbons of orange light.", "Strong racers learn from each mistake and never repeat it twice.", "The desert highway stretches out like a silver thread to the horizon.", "Count the seconds, trust the practice, and finish with a clean run.", "Your best lap often comes right after your worst one.", "Cold air, warm tires, and a long straight road to test your speed.", "A steady pace will carry you farther than a sudden burst.", "The skyline blurs into streaks of blue as the speedometer climbs.", "Do not chase the cars ahead; type your own race and let them come.", "Fresh paint, sharp turns, and a trophy waiting at the end.", "Every second counts, and every correct letter pushes you onward.", "The pit crew waits in silence while the final lap begins.", "Lightning flickers over the arena as the engines roar to life.", "Read a few words ahead and your fingers will follow without effort.", "At full speed the world turns into a tunnel of light and sound.", "Good form is quiet, steady, and surprisingly fast.", "The last corner is the longest, but the line is in sight.", "A clean start decides more races than a daring finish.", "Race day begins with a deep breath and a firm grip on the keys."];
const PARA=["Typing fast is mostly a matter of rhythm. Beginners tend to hit each key as a separate task, while skilled typists see whole words and let their fingers flow in a steady beat. Slow down just enough to stay accurate, and the speed will arrive on its own as the pattern becomes familiar.", "The city never sleeps, and tonight its streets are a racetrack. Rain slicks the asphalt, neon reflects in every puddle, and the drivers wait for the signal. When the lights change, the only thing that matters is the next letter, then the one after that, all the way to the line.", "A good racer reads the road far ahead of the car. In the same way, a good typist reads a few words ahead of the cursor. This habit keeps the hands moving smoothly through hard words, awkward punctuation, and long numbers without sudden stops or wild guesses.", "Mistakes are part of every race. What separates winners from the rest is how they recover. They notice the error, fix it calmly, and return to their rhythm at once. Panic only creates more errors, so a steady mind is the fastest upgrade you can install.", "On the coast road the sun sinks slowly into the sea, painting the sky in orange and pink. The cars glide along the curves in a long line, each driver focused on a single goal. Far ahead, the finish gate glows like a lantern, waiting for the first to arrive.", "Practice works best in short, focused sessions. Ten careful minutes beat an hour of tired, sloppy typing. Pay attention to the letters you miss most often, slow down on them, and let the pattern settle into memory. Progress is quiet, but it adds up faster than you expect.", "High in the mountains the road winds between dark pines and silver cliffs. Engines echo through a long tunnel, then burst back into the open air. The racers lean into each bend, trusting their training, and every correct keystroke carries them one step closer to the summit.", "Speed is exciting, but control is what wins. A calm typist keeps the hands relaxed, the shoulders low, and the eyes on the text. Nitro rewards a clean streak, so protect it. One careless slip resets the combo, while a long perfect run turns the race around."];
export function passage(d,r,n=75,tt='words'){
  if(tt==='sentences'||tt==='paragraphs'){const L=tt==='sentences'?SENT:PARA,goal=n*7.5;let o=[],len=0,last=-1;while(len<goal||!o.length){let i=Math.floor(r()*L.length);if(i===last)i=(i+1)%L.length;last=i;o.push(L[i]);len+=L[i].length+1}let t=o.join(' ');if(d==='easy')t=t.toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/ +/g,' ');return t}
  const L=d==='easy'?WE:WM,o=[];
  for(let i=0;i<n;i++){
    let w=L[Math.floor(r()*L.length)];
    if(d==='hard'||d==='expert'){if(r()<.2)w=w[0].toUpperCase()+w.slice(1);if(r()<.15)w+=r()<.5?',':'.'}
    if(d==='expert'&&r()<.12)w+=Math.floor(r()*90+10);
    o.push(w)
  }
  return o.join(' ')
}
export const mkRacer = () => ({ pos: 0, prev: 0, speed: 0, idx: 0, wrong: 0, streak: 0, pen: 0, nitro: 0, nt: 0, ks: [], correct: 0, errs: 0, total: 0, fin: -1, wpm: 0, auto: false, bot: false, mode: 'ok', left: 0, next: 0, ph: 0, w0: 0, acc: 1, rank: 1 });
export function mkBot(tier, r) {
  const [lo, hi] = TIERS[tier], b = mkRacer(); b.bot = true;
  b.acc = Math.min(.997, ACC[tier] + r() * .004);
  b.w0 = (lo + r() * (hi - lo)) * (1 + 4 * (1 - b.acc)) * TF[tier];
  b.ph = r() * 6; b.next = 20 * (1 + r()); return b
}
export function key(a, ch, tick, text) {
  a.total++;
  if (a.wrong > 0 || ch !== text[a.idx]) { a.wrong++; a.errs++; a.streak = 0; a.pen = 45 }
  else { a.idx++; a.correct++; a.streak++; a.ks.push(tick); a.nitro = Math.min(100, a.nitro + (a.streak >= 10 ? 3 : 1.5)) }
}
export function back(a) { if (a.wrong > 0) a.wrong-- }
export function nitro(a) { if (a.nt <= 0 && a.nitro >= 40) { a.nt = 180; a.nitro = 0 } }
export function simRacer(a, tick, timed, trackLen = TRACK) {
  while (a.ks.length && a.ks[0] < tick - 300) a.ks.shift();
  const w = Math.max(2, Math.min(5, tick / 60)); a.wpm = a.ks.length / 5 / (w / 60);
  if (a.pen > 0) a.pen--; if (a.nt > 0) a.nt--; else if (a.nitro >= 100 && (a.bot || a.auto)) nitro(a);
  let m = a.streak >= 50 ? 1.2 : a.streak >= 25 ? 1.12 : a.streak >= 10 ? 1.05 : 1; if (a.pen > 0) m *= .6; if (a.nt > 0) m *= 1.35;
  a.speed += (Math.min(130, a.wpm * 1.1 + 3) * m - a.speed) * .08; a.prev = a.pos; a.pos += a.speed / 60;
  if (!timed && a.pos >= trackLen && a.fin < 0) a.fin = tick
}
export function botStep(b, tick, text, r) {
  if (tick < b.next || b.fin >= 0) return;
  const g = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r()), nx = text[b.idx] || ' ';
  const ms = 60000 / (b.w0 * 5) * Math.exp(.25 * g) * (1 + .1 * Math.sin(tick / 900 + b.ph)) * (' ,.'.includes(nx) ? 1.3 : 1);
  b.next = tick + ms * .06;
  if (b.mode === 'ok') { if (r() > b.acc) { key(b, '~', tick, text); b.mode = 'wrong'; b.left = Math.floor(r() * 3) } else key(b, nx, tick, text) }
  else if (b.mode === 'wrong') { if (b.left-- > 0) key(b, '~', tick, text); else b.mode = 'back' }
  else { back(b); if (b.wrong === 0) b.mode = 'ok' }
}
