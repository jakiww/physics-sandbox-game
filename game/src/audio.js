// Tumbleworks sounds — everything is synthesised with WebAudio, no audio files.
//
// A thud is a low sine drop plus a burst of filtered noise; a pop is a quick
// square blip; a win is three rising triangle notes. The context is created
// lazily on the first user gesture, so browsers never block the game on load.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  } catch {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, dur, type, gain, slideTo = null) {
  if (!ctx || muted) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

function noiseBurst(dur, gain, filterFreq) {
  if (!ctx || muted) return;
  try {
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start(t);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

// A wooden knock, scaled by impact speed (0..1). Collapses fire dozens of
// impacts in one frame, so thuds closer than 40ms apart are dropped —
// otherwise the mix clips into a single harsh crackle.
let lastThud = 0;
export function playThud(strength) {
  if (strength < 0.12) return;
  const now = ctx ? ctx.currentTime : 0;
  if (now - lastThud < 0.04) return;
  lastThud = now;
  tone(140, 0.09, 'sine', 0.25 * strength, 70);
  noiseBurst(0.06, 0.18 * strength, 900);
}

// A soft pop when a part is placed.
export function playPop() {
  tone(520, 0.07, 'square', 0.08, 780);
}

// A click for toolbar buttons.
export function playClick() {
  tone(700, 0.04, 'triangle', 0.1, 900);
}

// The blast: a deep boom plus noise.
export function playBoom() {
  tone(90, 0.5, 'sine', 0.5, 30);
  noiseBurst(0.4, 0.4, 500);
}

// Three rising notes for a challenge win.
export function playWin() {
  const notes = [523, 659, 784];
  notes.forEach((f, i) => {
    setTimeout(() => tone(f, 0.22, 'triangle', 0.22), i * 110);
  });
}

// A sad little two-note drop for a failed challenge.
export function playLose() {
  tone(330, 0.18, 'triangle', 0.18, 220);
  setTimeout(() => tone(220, 0.3, 'triangle', 0.18, 140), 140);
}
