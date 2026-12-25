// synth-audio.js — all sound is synthesised in code with WebAudio: a slow
// sea-shanty pad, footsteps, sword whoosh, shard chime, quest fanfare,
// hurt thud and boss slam. Nothing loads; audio starts on first input.

let ctx = null, master = null, padTimer = 0;

export function startAudio() {
  if (ctx) { ctx.resume?.(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startPad();
  } catch { ctx = null; }
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function noise(dur, vol, filterFreq, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.8;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

// A slow two-chord pad (D major add9 → B minor) under everything, with a
// soft wave-noise swell. Chords crossfade every eight seconds.
const CHORDS = [[146.8, 220, 293.7, 369.9], [123.5, 185, 246.9, 293.7], [130.8, 196, 261.6, 329.6], [110, 164.8, 220, 277.2]];
let chordIndex = 0;
function startPad() {
  const play = () => {
    if (!ctx) return;
    const chord = CHORDS[chordIndex++ % CHORDS.length];
    for (const f of chord) tone(f, 8.5, 'triangle', 0.035);
    tone(chord[0] / 2, 8.5, 'sine', 0.05);
    noise(7.5, 0.012, 500);
    padTimer = setTimeout(play, 8000);
  };
  play();
}

export const sfx = {
  step: () => noise(0.07, 0.05, 700 + Math.random() * 300),
  swing: () => noise(0.16, 0.14, 1800),
  hit: () => { noise(0.1, 0.18, 900); tone(180, 0.12, 'square', 0.06, 90); },
  hurt: () => tone(220, 0.25, 'sawtooth', 0.12, 110),
  shard: () => { tone(1318, 0.35, 'sine', 0.14); tone(1760, 0.5, 'sine', 0.12, null, 0.08); },
  discover: () => { tone(659, 0.6, 'triangle', 0.12); tone(988, 0.9, 'triangle', 0.1, null, 0.14); },
  quest: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.55, 'triangle', 0.14, null, i * 0.11)),
  talk: () => tone(440 + Math.random() * 80, 0.09, 'triangle', 0.05),
  slam: () => { noise(0.6, 0.4, 140); tone(70, 0.7, 'sine', 0.4, 38); },
  splash: () => noise(0.3, 0.08, 900),
  wake: () => { tone(98, 1.6, 'sawtooth', 0.1, 196); noise(1.4, 0.12, 300); },
};
export { padTimer };
