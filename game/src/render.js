// Tumbleworks renderer — every pixel of the game is drawn here on one canvas.
//
// No image files: the sky, hills, wood grain, steel shine and sparks are all
// procedural. Parts are drawn from their verlet points, so a crate that tips
// really tips and a plank that bends really bends.

import { partCenter, partAngle } from './parts.js';

export function drawSky(ctx, w, h, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.55, '#a8d8f0');
  sky.addColorStop(1, '#f6e3b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sun with a soft halo.
  ctx.save();
  ctx.globalAlpha = 0.9;
  const glow = ctx.createRadialGradient(1080, 90, 10, 1080, 90, 90);
  glow.addColorStop(0, 'rgba(255, 236, 150, 0.95)');
  glow.addColorStop(1, 'rgba(255, 236, 150, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(970, 0, 220, 200);
  ctx.fillStyle = '#ffdf5e';
  ctx.beginPath();
  ctx.arc(1080, 90, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Drifting clouds.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 290 + time * 0.12) % (w + 320)) - 160;
    const cy = 60 + (i % 3) * 46;
    cloud(ctx, cx, cy, 1 + (i % 2) * 0.35);
  }

  // Distant hills.
  ctx.fillStyle = '#8fbf7a';
  ctx.beginPath();
  ctx.moveTo(0, 560);
  ctx.quadraticCurveTo(220, 470, 460, 545);
  ctx.quadraticCurveTo(700, 610, 940, 520);
  ctx.quadraticCurveTo(1120, 460, 1280, 540);
  ctx.lineTo(1280, 760);
  ctx.lineTo(0, 760);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7aab68';
  ctx.beginPath();
  ctx.moveTo(0, 610);
  ctx.quadraticCurveTo(300, 540, 620, 600);
  ctx.quadraticCurveTo(920, 650, 1280, 580);
  ctx.lineTo(1280, 760);
  ctx.lineTo(0, 760);
  ctx.closePath();
  ctx.fill();
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y - 8 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 48 * s, y, 20 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y + 8 * s, 20 * s, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGround(ctx, world) {
  const g = world.groundY;
  // Earth body.
  const earth = ctx.createLinearGradient(0, g, 0, world.height);
  earth.addColorStop(0, '#8a6a3f');
  earth.addColorStop(1, '#5e4423');
  ctx.fillStyle = earth;
  ctx.fillRect(0, g, world.width, world.height - g);
  // Grass lip.
  ctx.fillStyle = '#5da24a';
  ctx.fillRect(0, g, world.width, 12);
  ctx.fillStyle = '#79c25f';
  ctx.fillRect(0, g, world.width, 5);
  // Pebbles in the dirt.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let x = 20; x < world.width; x += 57) {
    ctx.beginPath();
    ctx.ellipse(x, g + 34 + ((x * 7) % 26), 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cliffs and ramps (static segments) as earth slabs.
  for (const s of world.segments) {
    ctx.strokeStyle = '#8a6a3f';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
    ctx.strokeStyle = '#5da24a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1 - 8);
    ctx.lineTo(s.x2, s.y2 - 8);
    ctx.stroke();
  }
}

function drawCrate(ctx, part) {
  const c = partCenter(part);
  const angle = partAngle(part);
  const size = 46;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);
  const wood = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  wood.addColorStop(0, '#d9a860');
  wood.addColorStop(1, '#9a6a2c');
  ctx.fillStyle = wood;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.strokeStyle = '#5e3d16';
  ctx.lineWidth = 3;
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  // Cross braces and grain.
  ctx.strokeStyle = 'rgba(94, 61, 22, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-size / 2 + 4, -size / 2 + 4);
  ctx.lineTo(size / 2 - 4, size / 2 - 4);
  ctx.moveTo(size / 2 - 4, -size / 2 + 4);
  ctx.lineTo(-size / 2 + 4, size / 2 - 4);
  ctx.stroke();
  ctx.fillStyle = '#3d2710';
  for (const [nx, ny] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) {
    ctx.beginPath();
    ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBall(ctx, part) {
  const p = part.points[0];
  const r = p.r;
  const shine = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
  shine.addColorStop(0, '#f2f6fa');
  shine.addColorStop(0.5, '#9fb0c0');
  shine.addColorStop(1, '#4a5a6a');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c3844';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(p.x - r * 0.35, p.y - r * 0.42, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlank(ctx, part) {
  const [a, b] = part.points;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(angle);
  const wood = ctx.createLinearGradient(0, -7, 0, 7);
  wood.addColorStop(0, '#e8bd76');
  wood.addColorStop(1, '#a8742f');
  ctx.fillStyle = wood;
  ctx.fillRect(-len / 2, -7, len, 14);
  ctx.strokeStyle = '#6b451a';
  ctx.lineWidth = 2;
  ctx.strokeRect(-len / 2, -7, len, 14);
  ctx.strokeStyle = 'rgba(107, 69, 26, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-len / 2 + 6, -2);
  ctx.lineTo(len / 2 - 6, -2);
  ctx.moveTo(-len / 2 + 6, 3);
  ctx.lineTo(len / 2 - 6, 3);
  ctx.stroke();
  ctx.restore();
}

function drawWheel(ctx, part) {
  const hub = part.points[0];
  const rim = part.points.slice(1);
  const r = 32;
  ctx.save();
  // Tire.
  ctx.fillStyle = '#2e343c';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Yellow rim.
  ctx.fillStyle = '#e8b93a';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, r - 9, 0, Math.PI * 2);
  ctx.fill();
  // Spokes to the rim points.
  ctx.strokeStyle = '#8a5a10';
  ctx.lineWidth = 4;
  for (const p of rim) {
    ctx.beginPath();
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a2a05';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBomb(ctx, part, time) {
  const p = part.points[0];
  const r = p.r;
  const body = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
  body.addColorStop(0, '#ff9a7a');
  body.addColorStop(0.55, '#d63a1f');
  body.addColorStop(1, '#7a1503');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a0d00';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Fuse with a spark that flickers while lit.
  ctx.strokeStyle = '#5e3d16';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - r + 2);
  ctx.quadraticCurveTo(p.x + 8, p.y - r - 10, p.x + 14, p.y - r - 8);
  ctx.stroke();
  if (part.lit) {
    const flick = 3 + Math.sin(time * 0.9) * 1.5;
    ctx.fillStyle = '#ffd45e';
    ctx.beginPath();
    ctx.arc(p.x + 14, p.y - r - 8, flick + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7a2e';
    ctx.beginPath();
    ctx.arc(p.x + 14, p.y - r - 8, flick, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', p.x, p.y + 4);
}

export function drawPart(ctx, part, time) {
  switch (part.kind) {
    case 'crate': drawCrate(ctx, part); break;
    case 'ball': drawBall(ctx, part); break;
    case 'plank': drawPlank(ctx, part); break;
    case 'wheel': drawWheel(ctx, part); break;
    case 'bomb': drawBomb(ctx, part, time); break;
    default: break;
  }
}

export function drawFlag(ctx, flag, time) {
  const wave = Math.sin(time * 0.15) * 4;
  // A tall pole when the flag stands on a pole (poleTo = ground or ledge y);
  // otherwise the short 60px stick of a hand-held flag.
  const poleBottom = flag.poleTo ?? flag.y + 60;
  ctx.strokeStyle = '#3d2710';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(flag.x, poleBottom);
  ctx.lineTo(flag.x, flag.y);
  ctx.stroke();
  ctx.fillStyle = '#ffd45e';
  ctx.beginPath();
  ctx.moveTo(flag.x, flag.y);
  ctx.quadraticCurveTo(flag.x + 22, flag.y + 6 + wave, flag.x + 40, flag.y + 2);
  ctx.lineTo(flag.x, flag.y + 22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a5a10';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawStar(ctx, star, time) {
  const pulse = 1 + Math.sin(time * 0.2) * 0.08;
  ctx.save();
  ctx.translate(star.x, star.y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffd45e';
  ctx.strokeStyle = '#8a5a10';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 22 : 9;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  for (const pt of particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawGhost(ctx, ghost) {
  if (!ghost) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle || 0);
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = '#ffd45e';
  ctx.lineWidth = 2;
  if (ghost.kind === 'plank') {
    ctx.fillStyle = '#d9a860';
    ctx.fillRect(-55, -7, 110, 14);
    ctx.strokeRect(-55, -7, 110, 14);
  } else if (ghost.kind === 'ball' || ghost.kind === 'bomb') {
    ctx.fillStyle = ghost.kind === 'bomb' ? '#d63a1f' : '#9fb0c0';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (ghost.kind === 'wheel') {
    ctx.fillStyle = '#e8b93a';
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#c98f4a';
    ctx.fillRect(-23, -23, 46, 46);
    ctx.strokeRect(-23, -23, 46, 46);
  }
  ctx.restore();
}
