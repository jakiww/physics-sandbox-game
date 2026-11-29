// Tumbleworks parts — the things a player can build with.
//
// Every part is a small rigid body made of verlet points and sticks (see
// physics.js). Crates are braced squares, planks are long two-point beams,
// wheels are a hub with a rim that really rolls, balls are single heavy
// points, and blast orbs are balls with a fuse. A part also carries its
// render hints so render.js can draw wood, steel and sparks from the same data.

import { makePoint, makeStick } from './physics.js';

let nextPartId = 1;

// The collision radius of a crate's corner points. It sets the spacing a
// stack needs: two crates side by side must sit further apart than twice
// this, or their facing corners overlap and shove each other apart.
export const CRATE_R = 4;

export const PART_DEFS = {
  crate: { name: 'Crate', size: 46, mass: 2, color: '#c98f4a', key: '1' },
  ball: { name: 'Ball', size: 30, mass: 3, color: '#8fa3b5', key: '2' },
  plank: { name: 'Plank', size: 110, mass: 1.5, color: '#d9a860', key: '3' },
  wheel: { name: 'Wheel', size: 64, mass: 2.5, color: '#e8b93a', key: '4' },
  bomb: { name: 'Blast', size: 26, mass: 2, color: '#d63a1f', key: '5' },
};

function registerPart(world, kind, points, sticks, extra = {}) {
  const part = {
    id: nextPartId++,
    kind,
    points,
    sticks,
    ...extra,
  };
  for (const p of points) world.addPoint(p);
  for (const s of sticks) world.addStick(s);
  return part;
}

// A square crate: four corner points, four edges, two cross braces, plus a
// midpoint on each edge. The midpoints are the fix for stacking: a crate
// resting on corner points alone balances on two points, an unstable
// equilibrium where any rounding noise tips it off. With edge midpoints
// the bottom edge meets the crate below at three points spread across its
// width, so a small tilt meets a restoring push instead of a fall.
export function spawnCrate(world, x, y) {
  const h = PART_DEFS.crate.size / 2;
  const a = makePoint(x - h, y - h, CRATE_R, 0.4);
  const b = makePoint(x + h, y - h, CRATE_R, 0.4);
  const c = makePoint(x + h, y + h, CRATE_R, 0.4);
  const d = makePoint(x - h, y + h, CRATE_R, 0.4);
  const tm = makePoint(x, y - h, 2.5, 0.4);
  const rm = makePoint(x + h, y, 2.5, 0.4);
  const bm = makePoint(x, y + h, 2.5, 0.4);
  const lm = makePoint(x - h, y, 2.5, 0.4);
  const sticks = [
    makeStick(a, tm), makeStick(tm, b),
    makeStick(b, rm), makeStick(rm, c),
    makeStick(c, bm), makeStick(bm, d),
    makeStick(d, lm), makeStick(lm, a),
    makeStick(a, c, 1), makeStick(b, d, 1),
  ];
  return registerPart(world, 'crate', [a, b, c, d, tm, rm, bm, lm], sticks, { cx: x, cy: y });
}

// A steel ball: one heavy point with a big collision radius.
export function spawnBall(world, x, y) {
  const p = makePoint(x, y, PART_DEFS.ball.size / 2, PART_DEFS.ball.mass);
  return registerPart(world, 'ball', [p], [], { cx: x, cy: y });
}

// A plank: two end points joined by a stiff stick, drawn as a thick beam.
export function spawnPlank(world, x, y, angle = 0) {
  const half = PART_DEFS.plank.size / 2;
  const dx = Math.cos(angle) * half;
  const dy = Math.sin(angle) * half;
  const m = PART_DEFS.plank.mass / 2;
  const a = makePoint(x - dx, y - dy, 7, m);
  const b = makePoint(x + dx, y + dy, 7, m);
  return registerPart(world, 'plank', [a, b], [makeStick(a, b, 1)], { cx: x, cy: y });
}

// A wheel: hub point plus four rim points, spokes and a rim ring. The rim
// points roll against the ground while the hub stays centred.
export function spawnWheel(world, x, y) {
  const r = PART_DEFS.wheel.size / 2;
  const hub = makePoint(x, y, 8, PART_DEFS.wheel.mass * 0.4);
  const rim = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    rim.push(makePoint(x + Math.cos(a) * r, y + Math.sin(a) * r, 7, PART_DEFS.wheel.mass * 0.15));
  }
  const sticks = [];
  for (let i = 0; i < 4; i++) {
    sticks.push(makeStick(hub, rim[i], 0.95));
    sticks.push(makeStick(rim[i], rim[(i + 1) % 4], 0.9));
  }
  return registerPart(world, 'wheel', [hub, ...rim], sticks, { cx: x, cy: y });
}

// A blast orb: a ball with a short fuse. When it pops, the world blasts.
export function spawnBomb(world, x, y) {
  const p = makePoint(x, y, PART_DEFS.bomb.size / 2, PART_DEFS.bomb.mass);
  return registerPart(world, 'bomb', [p], [], { cx: x, cy: y, fuse: 90, lit: false });
}

export function spawnPart(world, kind, x, y, angle = 0) {
  switch (kind) {
    case 'crate': return spawnCrate(world, x, y);
    case 'ball': return spawnBall(world, x, y);
    case 'plank': return spawnPlank(world, x, y, angle);
    case 'wheel': return spawnWheel(world, x, y);
    case 'bomb': return spawnBomb(world, x, y);
    default: return null;
  }
}

// A cart that holds together: a plank deck with a wheel under each end,
// linked by chassis sticks from the deck ends to the wheel hubs. It rolls
// as one vehicle instead of falling apart at the first push.
export function spawnVehicle(world, parts, x, y) {
  const deck = spawnPart(world, 'plank', x, y - 30, 0);
  const left = spawnPart(world, 'wheel', x - 38, y, 0);
  const right = spawnPart(world, 'wheel', x + 38, y, 0);
  parts.push(deck, left, right);
  const links = [
    makeStick(deck.points[0], left.points[0], 0.9),
    makeStick(deck.points[1], right.points[0], 0.9),
    makeStick(deck.points[0], right.points[0], 0.6),
    makeStick(deck.points[1], left.points[0], 0.6),
  ];
  for (const s of links) world.addStick(s);
  const allPoints = [...deck.points, ...left.points, ...right.points];
  return { deck, left, right, links, points: allPoints };
}

export function removePart(world, parts, part) {
  world.removePoints(part.points);
  const i = parts.indexOf(part);
  if (i >= 0) parts.splice(i, 1);
}

export function partCenter(part) {
  let x = 0, y = 0;
  for (const p of part.points) { x += p.x; y += p.y; }
  return { x: x / part.points.length, y: y / part.points.length };
}

export function partAngle(part) {
  if (part.kind === 'plank') {
    const [a, b] = part.points;
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  if (part.kind === 'crate') {
    const [a, b] = part.points;
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  return 0;
}
