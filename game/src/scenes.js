// Tumbleworks scenes — the pre-built yards the game opens with.
//
// Each scene is a small builder that fills a fresh world: a tower to knock
// down, a cart to launch, a gap to bridge. The interactive challenges reuse
// the same builders, and the screenshot scenes add a short scripted demo
// (a push, a blast, balls dropped in) so the captured frame is mid-action,
// not mid-setup.

import { spawnPart, spawnVehicle, CRATE_R } from './parts.js';

export function clearScene(world, parts) {
  for (const part of [...parts]) {
    world.removePoints(part.points);
  }
  parts.length = 0;
  world.segments.length = 0;
  world.time = 0;
}

// A wall helper: crates stacked directly on top of each other, column by
// column. A wall stands where a pyramid walks apart: every crate sits
// square on the one below it, so contact is aligned, not on a seam.
// Rows sit one crate-height apart plus a 2px gap, so each row drops a hair
// and lands instead of starting overlapped: an overlapped start squashes
// the row on the first step and the braces turn it into a sideways push.
// The -4 is the corner points' collision radius: without it the bottom row
// spawns 4px inside the ground and the first step squashes every crate.
function crateWall(world, parts, cx, baseY, cols, rows) {
  const size = 46;
  for (let row = 0; row < rows; row++) {
    const y = baseY - row * (size + 2) - size / 2 - CRATE_R;
    for (let i = 0; i < cols; i++) {
      const x = cx + (i - (cols - 1) / 2) * (size + 2 * CRATE_R + 1);
      parts.push(spawnPart(world, 'crate', x, y));
    }
  }
}

// A stack helper: crates in a pyramid, each row centred on the one below.
// Rows sit one crate-height apart plus a 2px gap, so nothing starts overlapped.
// (Used where the stack is meant to fall: the collapse scene, the star perch.)
function cratePyramid(world, parts, cx, baseY, rows) {
  const size = 46;
  for (let row = 0; row < rows; row++) {
    const count = rows - row;
    const y = baseY - row * (size + 2) - size / 2 - CRATE_R;
    for (let i = 0; i < count; i++) {
      const x = cx + (i - (count - 1) / 2) * (size + 2 * CRATE_R + 1);
      parts.push(spawnPart(world, 'crate', x, y));
    }
  }
}

function plankDeck(world, parts, x, y, count, angle = 0) {
  for (let i = 0; i < count; i++) {
    parts.push(spawnPart(world, 'plank', x + i * 104, y, angle));
  }
}

// The cover yard: a crate wall three high with a flag on a tall pole, a cart
// parked on the flat, and two balls dropped in mid-flight while the wall stands.
export function sceneTower(world, parts) {
  const topY = world.groundY - 2 * 48 - 27 - 23;
  crateWall(world, parts, 700, world.groundY, 2, 3);
  spawnVehicle(world, parts, 290, world.groundY - 39);
  parts.push(spawnPart(world, 'crate', 980, world.groundY - 27));
  parts.push(spawnPart(world, 'crate', 980, world.groundY - 75));
  parts.push(spawnPart(world, 'ball', 120, world.groundY - 120));
  return {
    flags: [{ x: 700, y: topY - 78, poleTo: world.groundY }],
    stars: [],
    script: (step) => {
      if (step === 30) {
        const b1 = spawnPart(world, 'ball', 560, 110);
        const b2 = spawnPart(world, 'ball', 890, 80);
        for (const p of b1.points) p.py -= 6;
        for (const p of b2.points) p.py -= 5;
        parts.push(b1, b2);
      }
    },
    settle: 55,
  };
}

// The collapse yard: a tall tower with a blast orb tucked at its foot.
// The fuse pops at step 55; the frame freezes 40 steps later, mid-topple.
export function sceneCollapse(world, parts) {
  cratePyramid(world, parts, 640, world.groundY, 5);
  plankDeck(world, parts, 560, world.groundY - 245, 2);
  const bomb = spawnPart(world, 'bomb', 640, world.groundY - 20);
  bomb.lit = true;
  bomb.fuse = 55;
  parts.push(bomb);
  parts.push(spawnPart(world, 'ball', 420, 200));
  parts.push(spawnPart(world, 'ball', 860, 150));
  return {
    flags: [],
    stars: [],
    script: null,
    settle: 95,
  };
}

// The build yard: a half-finished bridge over a pit, ghost plank ready to place.
export function sceneBuild(world, parts) {
  const cliffY = world.groundY - 140;
  world.addSegment(0, cliffY, 470, cliffY);
  world.addSegment(810, cliffY, 1280, cliffY);
  plankDeck(world, parts, 180, cliffY - 7, 3);
  parts.push(spawnPart(world, 'plank', 470, cliffY - 7, 0.12));
  parts.push(spawnPart(world, 'crate', 240, cliffY - 27));
  parts.push(spawnPart(world, 'wheel', 900, cliffY - 39));
  const ball = spawnPart(world, 'ball', 300, cliffY - 60);
  for (const p of ball.points) p.px -= 3;
  parts.push(ball);
  return {
    flags: [],
    stars: [],
    script: null,
    settle: 60,
    ghost: { kind: 'plank', x: 640, y: cliffY - 20, angle: 0.1 },
  };
}

// The flight yard: a cart launched down a steep ramp, sailing over the pit
// toward the far cliff. The push fires at step 24; the frame freezes at
// step 42, while the cart is over the gap, wheels off the ground.
export function sceneVehicle(world, parts) {
  const cliffY = world.groundY - 140;
  world.addSegment(200, world.groundY - 30, 640, world.groundY - 230);
  world.addSegment(760, cliffY, 1280, cliffY);
  // Wheels sit on the ramp surface: at x=400 the ramp is at y≈539, so the
  // hubs ride at 539-39. Placed in the air, the cart tumbles instead of rolling.
  const cart = spawnVehicle(world, parts, 400, world.groundY - 160);
  parts.push(spawnPart(world, 'ball', 200, 120));
  return {
    flags: [{ x: 1080, y: cliffY - 60, poleTo: cliffY }],
    stars: [],
    script: (step) => {
      if (step === 24) {
        // Wake first: the cart settled on the ramp and fell asleep, and
        // a sleeping body discards velocity kicks in integrate.
        world.wakeComponent(cart.points[0]);
        for (const p of cart.points) { p.px -= 9; p.py -= 4; }
      }
    },
    settle: 42,
  };
}

// --- Challenge yards (interactive play) ---

export function sceneFlagChallenge(world, parts) {
  cratePyramid(world, parts, 320, world.groundY, 2);
  const ledgeY = world.groundY - 260;
  world.addSegment(900, ledgeY, 1080, ledgeY);
  return {
    flags: [{ x: 990, y: ledgeY - 60, poleTo: ledgeY }],
    stars: [],
    script: null,
    settle: 30,
    budget: 14,
    goal: 'Build a tower tall enough to touch the flag on the high ledge.',
  };
}

export function sceneStarChallenge(world, parts) {
  const perchY = world.groundY - 300;
  world.addSegment(560, perchY, 720, perchY);
  cratePyramid(world, parts, 640, perchY, 2);
  return {
    flags: [],
    stars: [{ x: 640, y: perchY - 2 * 48 - 19 }],
    script: null,
    settle: 30,
    budget: 6,
    goal: 'Knock the star off its perch — you only have 6 parts. Blast orbs count double.',
  };
}

export function sceneBridgeChallenge(world, parts) {
  const cliffY = world.groundY - 140;
  world.addSegment(0, cliffY, 470, cliffY);
  world.addSegment(810, cliffY, 1280, cliffY);
  const ball = spawnPart(world, 'ball', 200, cliffY - 60);
  parts.push(ball);
  return {
    flags: [],
    stars: [],
    script: null,
    settle: 30,
    budget: 10,
    goal: 'Bridge the pit so the steel ball can roll to the far cliff.',
    ball,
  };
}

export const SCENES = {
  tower: sceneTower,
  collapse: sceneCollapse,
  build: sceneBuild,
  vehicle: sceneVehicle,
  flag: sceneFlagChallenge,
  star: sceneStarChallenge,
  bridge: sceneBridgeChallenge,
};
