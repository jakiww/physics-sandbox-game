// Tumbleworks — the game itself: loop, modes, challenges, HUD and scenes.
//
// Modes: Sandbox is free play in a pre-built yard. Flag Tower, Star Drop and
// Gap Bridge are challenges with a parts budget and a win banner. Screenshots
// use ?scene=tower|collapse|build|vehicle to open a staged yard, run the
// physics a fixed number of steps, and freeze the frame with ?freeze=N.

import { World } from './physics.js';
import { spawnPart, removePart, partCenter, PART_DEFS } from './parts.js';
import { SCENES, clearScene } from './scenes.js';
import { drawSky, drawGround, drawPart, drawFlag, drawStar, drawParticles, drawGhost } from './render.js';
import { ensureAudio, playThud, playPop, playClick, playBoom, playWin, playLose, toggleMute } from './audio.js';
import { Input } from './input.js';
import { mulberry32 } from './random.js';

const W = 1280;
const H = 800;
// The ground line sits above the toolbar so the whole yard stays visible.
const GROUND_Y = 660;

const MODE_INFO = {
  sandbox: { scene: 'tower', goal: 'Free build. No rules, no budget — just gravity.' },
  flag: { scene: 'flag', goal: 'Build a tower tall enough to touch the flag on the high ledge.' },
  star: { scene: 'star', goal: 'Knock the star off its perch — you only have 6 parts. Blast orbs count double.' },
  bridge: { scene: 'bridge', goal: 'Bridge the pit so the steel ball can roll to the far cliff.' },
};

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.world = new World(W, H, GROUND_Y);
    this.parts = [];
    this.particles = [];
    this.tool = 'crate';
    this.mode = 'sandbox';
    this.camera = { scale: 1, ox: 0, oy: 0 };
    this.hover = { x: 0, y: 0 };
    this.paused = false;
    this.won = false;
    this.budgetLeft = Infinity;
    this.challengeBall = null;
    this.starPoint = null;
    this.starHome = null;
    this.flags = [];
    this.stars = [];
    this.sceneGhost = null;
    this.time = 0;
    this.startTime = performance.now();
    this.lastThud = 0;
    this.shakeKick = 0;
    this.rng = mulberry32(1);
    this.freezeAt = null;
    this.statusEl = document.getElementById('status');
    this.input = new Input(this.canvas, this);
    this.bindChrome();
    this.loadFromQuery();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  bindChrome() {
    document.querySelectorAll('#toolbar .tool').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectTool(btn.dataset.tool);
        this.wakeAudio();
        playClick();
      });
    });
    document.querySelectorAll('#modes .mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setMode(btn.dataset.mode);
        this.wakeAudio();
        playClick();
      });
    });
    document.getElementById('btn-shake').addEventListener('click', () => this.shake());
    document.getElementById('btn-clear').addEventListener('click', () => this.clearAll());
    document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
  }

  loadFromQuery() {
    const q = new URLSearchParams(location.search);
    const seed = Number.parseInt(q.get('seed') || '1', 10);
    this.rng = mulberry32(Number.isNaN(seed) ? 1 : seed);
    const sceneName = q.get('scene');
    const freeze = Number.parseInt(q.get('freeze') || '', 10);
    if (!Number.isNaN(freeze)) this.freezeAt = freeze;
    if (sceneName && SCENES[sceneName]) {
      this.buildScene(sceneName);
      const scene = this.sceneMeta;
      const settle = scene.settle || 0;
      for (let step = 0; step < settle; step++) {
        if (scene.script) scene.script(step);
        this.stepWorld();
      }
      if (scene.ghost) this.sceneGhost = scene.ghost;
    } else {
      this.setMode('sandbox');
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.won = false;
    this.hideBanner();
    document.querySelectorAll('#modes .mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    this.buildScene(MODE_INFO[mode].scene);
    document.getElementById('goal-text').textContent = MODE_INFO[mode].goal;
    this.startTime = performance.now();
  }

  buildScene(name) {
    clearScene(this.world, this.parts);
    this.particles.length = 0;
    this.challengeBall = null;
    this.starPoint = null;
    this.starHome = null;
    this.sceneGhost = null;
    const meta = SCENES[name](this.world, this.parts);
    this.sceneMeta = meta;
    this.flags = meta.flags || [];
    this.stars = meta.stars || [];
    this.budgetLeft = meta.budget ?? Infinity;
    if (meta.ball) this.challengeBall = meta.ball;
    if (this.stars.length > 0) {
      const s = this.stars[0];
      this.starPoint = { x: s.x, y: s.y, px: s.x, py: s.y, r: 16, invMass: 1, pinned: false, vx: 0, vy: 0 };
      this.world.addPoint(this.starPoint);
      this.starHome = { x: s.x, y: s.y };
    }
    this.updateStats();
  }

  rebuildScene() {
    this.won = false;
    this.hideBanner();
    this.buildScene(MODE_INFO[this.mode].scene);
    this.startTime = performance.now();
  }

  clearAll() {
    clearScene(this.world, this.parts);
    this.flags = [];
    this.stars = [];
    this.starPoint = null;
    this.challengeBall = null;
    this.particles.length = 0;
    this.budgetLeft = Infinity;
    this.won = false;
    this.hideBanner();
    this.updateStats();
  }

  selectTool(tool) {
    this.tool = tool;
    document.querySelectorAll('#toolbar .tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === tool);
    });
  }

  placeAt(kind, x, y, angle) {
    if (this.mode !== 'sandbox' && this.budgetLeft <= 0) {
      this.flashGoal('Out of parts! Press R to rebuild the challenge.');
      return;
    }
    const cost = kind === 'bomb' ? 2 : 1;
    if (this.mode !== 'sandbox' && this.budgetLeft < cost) {
      this.flashGoal('Not enough parts left for that one.');
      return;
    }
    const part = spawnPart(this.world, kind, x, y, angle);
    if (!part) return;
    this.parts.push(part);
    if (this.mode !== 'sandbox') this.budgetLeft -= cost;
    playPop();
    this.updateStats();
  }

  eraseAt(x, y) {
    const hit = this.world.pointAt(x, y, 30);
    if (!hit) return;
    const part = this.parts.find((p) => p.points.includes(hit));
    if (part) {
      removePart(this.world, this.parts, part);
      this.spawnDust(x, y, 6, '#c9a06a');
      playPop();
      this.updateStats();
    }
  }

  shake() {
    this.world.shake(7);
    this.shakeKick = 10;
    playThud(0.8);
  }

  togglePause() {
    this.paused = !this.paused;
    document.getElementById('btn-pause').textContent = this.paused ? 'Resume' : 'Pause';
  }

  toggleHelp() {
    document.getElementById('help').classList.toggle('hidden');
  }

  toggleMute() {
    const muted = toggleMute();
    this.flashGoal(muted ? 'Sound off. Press M to turn it back on.' : 'Sound on.');
  }

  resetCamera() {
    this.camera = { scale: 1, ox: 0, oy: 0 };
  }

  wakeAudio() {
    ensureAudio();
  }

  flashGoal(text) {
    document.getElementById('goal-text').textContent = text;
  }

  showBanner(title, sub) {
    const el = document.getElementById('banner');
    el.innerHTML = '';
    el.appendChild(document.createTextNode(title));
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      el.appendChild(small);
    }
    el.classList.remove('hidden');
  }

  hideBanner() {
    document.getElementById('banner').classList.add('hidden');
  }

  spawnDust(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (this.rng() - 0.5) * 24,
        y: y - this.rng() * 6,
        vx: (this.rng() - 0.5) * 3,
        vy: -this.rng() * 2.4,
        life: 26 + this.rng() * 18,
        maxLife: 44,
        size: 2 + this.rng() * 3.5,
        color,
      });
    }
  }

  spawnSparks(x, y, n) {
    const colors = ['#ffd45e', '#ff7a2e', '#ff5a3c', '#fff3c4'];
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 2 + this.rng() * 7;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1,
        life: 20 + this.rng() * 22,
        maxLife: 42,
        size: 2 + this.rng() * 3,
        color: colors[Math.floor(this.rng() * colors.length)],
      });
    }
  }

  spawnConfetti(x, y, n) {
    const colors = ['#ffd45e', '#5da24a', '#7ec3ee', '#ff7a6b', '#e8b93a'];
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (this.rng() - 0.5) * 120,
        y: y + (this.rng() - 0.5) * 30,
        vx: (this.rng() - 0.5) * 4,
        vy: -2 - this.rng() * 4,
        life: 60 + this.rng() * 40,
        maxLife: 100,
        size: 3 + this.rng() * 3,
        color: colors[Math.floor(this.rng() * colors.length)],
      });
    }
  }

  explodeBomb(part) {
    const c = partCenter(part);
    this.world.blast(c.x, c.y, 190, 30);
    this.spawnSparks(c.x, c.y, 42);
    this.spawnDust(c.x, c.y, 16, '#8a8a8a');
    this.shakeKick = 14;
    playBoom();
    removePart(this.world, this.parts, part);
    this.updateStats();
  }

  stepWorld() {
    // Fuse countdown first so a bomb can pop on its step.
    for (const part of [...this.parts]) {
      if (part.kind === 'bomb' && part.lit) {
        part.fuse -= 1;
        if (part.fuse <= 0) this.explodeBomb(part);
      }
    }
    // Lit on contact: a blast orb lights when it lands on something hard.
    for (const part of this.parts) {
      if (part.kind === 'bomb' && !part.lit) {
        const p = part.points[0];
        if (p.y + p.r >= this.world.groundY - 2) part.lit = true;
      }
    }
    const before = new Map();
    for (const p of this.world.points) before.set(p, Math.hypot(p.vx, p.vy));
    this.world.step();
    this.time += 1;
    // Hard landings: dust puffs and a thud, throttled so chaos stays quiet.
    const now = performance.now();
    for (const p of this.world.points) {
      const speed = Math.hypot(p.x - p.px, p.y - p.py);
      const was = before.get(p) || 0;
      if (speed > 5 && was > 5 && p.y + p.r >= this.world.groundY - 3) {
        this.spawnDust(p.x, this.world.groundY - 2, 3, '#b9a06a');
        if (now - this.lastThud > 120) {
          this.lastThud = now;
          playThud(Math.min(1, speed / 12));
        }
      }
    }
    // Particles drift and fade.
    for (const pt of this.particles) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.12;
      pt.life -= 1;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    this.checkWin();
  }

  checkWin() {
    if (this.won || this.mode === 'sandbox') return;
    const elapsed = Math.floor((performance.now() - this.startTime) / 1000);
    const used = (this.sceneMeta?.budget ?? 0) - (this.budgetLeft === Infinity ? 0 : this.budgetLeft);
    if (this.mode === 'flag') {
      for (const f of this.flags) {
        for (const p of this.world.points) {
          if (Math.hypot(p.x - f.x, p.y - f.y) < 52) return this.win(`Flag reached! ${used} parts, ${elapsed}s.`);
        }
      }
    }
    if (this.mode === 'star' && this.starPoint) {
      if (this.starPoint.y > this.starHome.y + 90 || Math.abs(this.starPoint.x - this.starHome.x) > 130) {
        return this.win(`Star down! ${used} parts, ${elapsed}s.`);
      }
    }
    if (this.mode === 'bridge' && this.challengeBall) {
      const c = partCenter(this.challengeBall);
      if (c.x > 830 && c.y < this.world.groundY - 120) {
        return this.win(`Ball across! ${used} parts, ${elapsed}s.`);
      }
    }
  }

  win(text) {
    this.won = true;
    const c = this.flags[0] || this.starHome || { x: 640, y: 300 };
    this.spawnConfetti(c.x, c.y, 60);
    playWin();
    this.showBanner('Challenge complete!', text + ' Press R to play again.');
    this.statusEl.textContent = text;
  }

  updateStats() {
    document.getElementById('stat-parts').textContent =
      this.mode === 'sandbox' ? `${this.parts.length} parts` : `${this.budgetLeft} parts left`;
  }

  updateClock() {
    const s = Math.floor((performance.now() - this.startTime) / 1000);
    document.getElementById('stat-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  loop() {
    requestAnimationFrame(this.loop);
    const frozen = this.freezeAt !== null && this.world.time >= this.freezeAt;
    if (!this.paused && !frozen) this.stepWorld();
    this.updateClock();
    this.render();
  }

  render() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const kick = this.shakeKick;
    if (kick > 0.5) {
      this.shakeKick *= 0.86;
    } else {
      this.shakeKick = 0;
    }
    const jx = kick > 0.5 ? (this.rng() - 0.5) * kick : 0;
    const jy = kick > 0.5 ? (this.rng() - 0.5) * kick : 0;
    ctx.setTransform(this.camera.scale, 0, 0, this.camera.scale, this.camera.ox + jx, this.camera.oy + jy);
    drawSky(ctx, W, H, this.time);
    drawGround(ctx, this.world);
    for (const f of this.flags) drawFlag(ctx, f, this.time);
    if (this.starPoint) drawStar(ctx, { x: this.starPoint.x, y: this.starPoint.y }, this.time);
    for (const part of this.parts) drawPart(ctx, part, this.time);
    drawParticles(ctx, this.particles);
    drawGhost(ctx, this.sceneGhost);
    // Placement ghost follows the mouse when a part tool is armed.
    if (!this.sceneGhost && ['crate', 'ball', 'plank', 'wheel', 'bomb'].includes(this.tool)) {
      drawGhost(ctx, { kind: this.tool === 'ball' || this.tool === 'bomb' ? 'crate' : this.tool, x: this.hover.x, y: this.hover.y, angle: 0 });
    }
  }
}

new Game();
