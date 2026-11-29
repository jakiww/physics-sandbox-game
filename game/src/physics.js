// Tumbleworks physics — a small verlet point-and-stick engine.
//
// A body is a set of points joined by sticks (distance constraints). Shapes stay
// rigid because their points are braced by cross sticks; wheels roll because their
// rim points are free to spin around a hub. No external library, no canvas tricks:
// gravity, collision and joints are all plain arithmetic here, so the simulation
// is deterministic for a given seed and step count.

export const GRAVITY = 0.45;
export const AIR_DRAG = 0.999;

export function makePoint(x, y, radius, mass = 1, pinned = false) {
  return {
    x, y, px: x, py: y,
    r: radius,
    invMass: pinned ? 0 : 1 / mass,
    pinned,
    // Scratch velocity, filled by stepVerlet so collisions can read it.
    vx: 0, vy: 0,
    // Sleep flag, decided once per step by updateSleep(): a sleeping body
    // is frozen whole (see below). A body sleeps only while it is slow
    // and grounded — resting on static geometry or on another sleeping
    // body — so knocking the support away wakes the whole stack at once.
    asleep: false,
  };
}

export function makeStick(a, b, stiffness = 1) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { a, b, rest: Math.hypot(dx, dy), stiffness };
}

export class World {
  constructor(width, height, groundY) {
    this.width = width;
    this.height = height;
    this.groundY = groundY;
    this.points = [];
    this.sticks = [];
    // Static line segments the points collide with: ramps, platforms, walls.
    // Each is {x1, y1, x2, y2, oneWay} — oneWay only blocks from above.
    this.segments = [];
    this.time = 0;
  }

  addPoint(p) { this.points.push(p); return p; }
  addStick(s) { this.sticks.push(s); return s; }
  addSegment(x1, y1, x2, y2, oneWay = false) {
    const seg = { x1, y1, x2, y2, oneWay };
    this.segments.push(seg);
    return seg;
  }

  removePoints(list) {
    const gone = new Set(list);
    this.points = this.points.filter((p) => !gone.has(p));
    this.sticks = this.sticks.filter((s) => !gone.has(s.a) && !gone.has(s.b));
  }

  // One fixed step: two substeps, each integrating, satisfying sticks and
  // colliding. Splitting the step halves the penetration each collision
  // resolves, which is what keeps a stack of crates standing instead of
  // pancaking: a single big step lets the top row sink too far between
  // resolutions and slide off its support.
  step() {
    this.time += 1;
    // Neighbour map for the sleep rule (see updateSleep): rebuilt each
    // step because sticks come and go as parts are spawned and erased.
    this._adj = this._buildAdj();
    // Contacts found by this step's collisions; updateSleep reads them.
    this.contacts = [];
    for (let s = 0; s < 2; s++) {
      this.integrate(GRAVITY / 2);
      for (let i = 0; i < 3; i++) this.satisfySticks();
      this.collide();
    }
    this.updateSleep();
  }

  _buildAdj() {
    const adj = new Map();
    for (const s of this.sticks) {
      if (!adj.has(s.a)) adj.set(s.a, []);
      if (!adj.has(s.b)) adj.set(s.b, []);
      adj.get(s.a).push(s.b);
      adj.get(s.b).push(s.a);
    }
    return adj;
  }

  // Wake every point reachable from p through sticks: a body whose
  // support was removed must fall as one body, not point by point.
  // Public so the grab tool can wake a body the player picks up.
  wakeComponent(p) {
    this._wakeComponent(p);
  }

  _wakeComponent(p) {
    const adj = this._adj || this._buildAdj();
    const seen = new Set([p]);
    const stack = [p];
    while (stack.length) {
      const cur = stack.pop();
      cur.asleep = false;
      const nbrs = adj.get(cur);
      if (!nbrs) continue;
      for (const n of nbrs) {
        if (!seen.has(n)) { seen.add(n); stack.push(n); }
      }
    }
  }

  // Decide, once per step, which stick-connected bodies sleep. A body
  // sleeps only while it is slow and grounded: touching static geometry
  // (floor, walls, ramps) or resting on another sleeping body. Grounding
  // is a flood fill over this step's contacts, so it is computed for the
  // whole stack at once — a body whose support is gone is simply not
  // grounded any more and wakes whole, instead of waking point by point
  // and being re-frozen by its neighbours. A rolling wheel never sleeps
  // mid-roll: its hub is moving, so the body is not slow.
  updateSleep() {
    // Connected components of the stick graph are the bodies.
    const compOf = new Map();
    const comps = [];
    for (const p of this.points) {
      if (compOf.has(p)) continue;
      const idx = comps.length;
      const members = [];
      const stack = [p];
      compOf.set(p, idx);
      while (stack.length) {
        const cur = stack.pop();
        members.push(cur);
        for (const n of this._adj.get(cur) || []) {
          if (!compOf.has(n)) { compOf.set(n, idx); stack.push(n); }
        }
      }
      comps.push(members);
    }
    // A body is "slow" when its centre barely moves and no single point
    // is flying: the centre speed is the mean of the points' velocities,
    // so the settling jitter of a stack (points tugging in opposite
    // directions) cancels out, while a rolling wheel's hub keeps the
    // centre moving and a spinning wheel's rim keeps the max high.
    const slow = comps.map((m) => {
      let ax = 0;
      let ay = 0;
      let mx = 0;
      for (const q of m) {
        const vx = q.x - q.px;
        const vy = q.y - q.py;
        ax += vx;
        ay += vy;
        mx = Math.max(mx, Math.hypot(vx, vy));
      }
      const n = m.length;
      return Math.hypot(ax / n, ay / n) < 0.6 && mx < 2.0;
    });
    // Seed: slow bodies touching static geometry. A contact pair [p, null]
    // means p touched the floor, a wall or a segment this step.
    const grounded = new Array(comps.length).fill(false);
    for (const [a, b] of this.contacts) {
      if (b !== null) continue;
      const c = compOf.get(a);
      if (c !== undefined && slow[c]) grounded[c] = true;
    }
    // Spread: a slow body resting on a grounded body is grounded too.
    let changed = true;
    while (changed) {
      changed = false;
      for (const [a, b] of this.contacts) {
        if (b === null) continue;
        const ca = compOf.get(a);
        const cb = compOf.get(b);
        if (ca === undefined || cb === undefined || ca === cb) continue;
        if (grounded[ca] && !grounded[cb] && slow[cb]) {
          grounded[cb] = true;
          changed = true;
        }
        if (grounded[cb] && !grounded[ca] && slow[ca]) {
          grounded[ca] = true;
          changed = true;
        }
      }
    }
    comps.forEach((members, i) => {
      if (grounded[i] && slow[i]) {
        for (const q of members) {
          q.asleep = true;
          q.px = q.x;
          q.py = q.y;
          q.vx = 0;
          q.vy = 0;
        }
      } else {
        for (const q of members) q.asleep = false;
      }
    });
  }

  integrate(gravity) {
    for (const p of this.points) {
      if (p.pinned || p.invMass === 0) continue;
      // A sleeping body is frozen whole: no gravity, no velocity. It is
      // woken by updateSleep when its grounding goes away, or by a hard
      // hit in collide().
      if (p.asleep) {
        p.px = p.x;
        p.py = p.y;
        p.vx = 0;
        p.vy = 0;
        continue;
      }
      const vx = (p.x - p.px) * AIR_DRAG;
      const vy = (p.y - p.py) * AIR_DRAG;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + gravity;
      p.vx = vx;
      p.vy = vy;
    }
  }

  satisfySticks() {
    for (const s of this.sticks) {
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) continue;
      const diff = ((dist - s.rest) / dist) * s.stiffness;
      const w1 = s.a.invMass;
      const w2 = s.b.invMass;
      const sum = w1 + w2;
      if (sum === 0) continue;
      const ox = dx * diff;
      const oy = dy * diff;
      s.a.x += (ox * w1) / sum;
      s.a.y += (oy * w1) / sum;
      s.b.x -= (ox * w2) / sum;
      s.b.y -= (oy * w2) / sum;
    }
  }

  collide() {
    const pts = this.points;
    // Point against point: treat every point as a circle. Every overlap
    // is recorded in this.contacts for updateSleep's grounding flood fill.
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        const min = a.r + b.r;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        // A resting contact has no overlap left (the push already drove
        // the points to exactly touching), so the grounding flood fill
        // must count near-contacts too, or a settled stack loses its
        // grounding the moment it stops overlapping and wakes itself.
        const near = min + 2;
        if (d2 >= near * near || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        this.contacts.push([a, b]);
        if (d >= min) continue;
        // A sleeping point is frozen solid, so a collision with one moves
        // only the awake partner — except a hard hit (a thrown ball, a
        // blast), which wakes the whole sleeping body first so the hit
        // lands on something that can fall over. Two sleeping points in
        // contact are already at rest and need no push.
        if (a.asleep && b.asleep) continue;
        if (a.asleep || b.asleep) {
          const moving = a.asleep ? b : a;
          const still = a.asleep ? a : b;
          const sp = Math.hypot(moving.x - moving.px, moving.y - moving.py);
          if (sp > 2.0) this._wakeComponent(still);
        }
        const w1 = a.asleep ? 0 : a.invMass;
        const w2 = b.asleep ? 0 : b.invMass;
        const sum = w1 + w2;
        if (sum === 0) continue;
        const ox = dx * push;
        const oy = dy * push;
        a.x -= (ox * w1) / sum;
        a.y -= (oy * w1) / sum;
        b.x += (ox * w2) / sum;
        b.y += (oy * w2) / sum;
        // Friction: scrub the tangential part of the relative velocity so
        // stacked bodies grip instead of sliding off each other. Without
        // this a tower of crates walks apart on its own.
        const nx = dx / d;
        const ny = dy / d;
        const tx = -ny;
        const ty = nx;
        const rvx = (a.x - a.px) - (b.x - b.px);
        const rvy = (a.y - a.py) - (b.y - b.py);
        const vt = rvx * tx + rvy * ty;
        const mu = 0.3;
        a.px += tx * vt * mu * (w1 / sum);
        a.py += ty * vt * mu * (w1 / sum);
        b.px -= tx * vt * mu * (w2 / sum);
        b.py -= ty * vt * mu * (w2 / sum);
      }
    }
    // Point against the floor, ceiling and side walls. A touch (not just
    // a penetration) counts as a static contact for grounding.
    for (const p of pts) {
      if (p.y + p.r >= this.groundY) {
        this.contacts.push([p, null]);
        if (p.y + p.r > this.groundY) {
          p.y = this.groundY - p.r;
          // Ground friction: scrub horizontal motion a little on contact.
          p.px += (p.x - p.px) * 0.12;
        }
      }
      if (p.y - p.r <= 0) {
        this.contacts.push([p, null]);
        if (p.y - p.r < 0) p.y = p.r;
      }
      if (p.x - p.r <= 0) {
        this.contacts.push([p, null]);
        if (p.x - p.r < 0) p.x = p.r;
      }
      if (p.x + p.r >= this.width) {
        this.contacts.push([p, null]);
        if (p.x + p.r > this.width) p.x = this.width - p.r;
      }
    }
    // Point against static segments (ramps and platforms).
    for (const p of pts) {
      for (const s of this.segments) {
        this.collideSegment(p, s);
      }
    }
  }

  collideSegment(p, s) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return;
    let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + dx * t;
    const cy = s.y1 + dy * t;
    const ox = p.x - cx;
    const oy = p.y - cy;
    const d = Math.hypot(ox, oy);
    // Near-contact counts for grounding (see collide): a point resting
    // exactly on the segment has no overlap left to measure.
    if (d >= p.r + 2) return;
    // One-way platforms only push points that arrive from above.
    if (s.oneWay && p.py - p.y <= 0 && p.y > cy) return;
    this.contacts.push([p, null]);
    if (d >= p.r) return;
    if (d === 0) { p.y = cy - p.r; return; }
    const push = (p.r - d) / d;
    p.x += ox * push;
    p.y += oy * push;
  }

  // A radial blast: shove every free point away from (x, y). Points of
  // sleeping bodies are woken first — a frozen body cannot take a kick.
  blast(x, y, radius, power) {
    for (const p of this.points) {
      if (p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d === 0) continue;
      if (p.asleep) this._wakeComponent(p);
      const fall = 1 - d / radius;
      const kick = (power * fall) / d;
      p.px -= dx * kick;
      p.py -= dy * kick;
    }
  }

  // A sharp jolt to the whole yard: the Shake button. Wakes everything.
  shake(power) {
    for (const p of this.points) {
      if (p.invMass === 0) continue;
      p.asleep = false;
      p.px -= (Math.random() - 0.5) * power;
      p.py -= Math.random() * power * 0.6;
    }
  }

  pointAt(x, y, maxDist = 26) {
    let best = null;
    let bestD = maxDist;
    for (const p of this.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD + p.r && d < bestD) { best = p; bestD = d; }
    }
    return best;
  }
}
