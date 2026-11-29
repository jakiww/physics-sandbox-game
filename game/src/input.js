// Tumbleworks input — mouse, keyboard and wheel, mapped into world space.
//
// The canvas is stretched by CSS to fill the window while its backing store
// stays 1280x800, so every pointer position is scaled back into world
// coordinates here. The wheel zooms the yard around the cursor; 0 resets.

const TOOL_KEYS = { 1: 'crate', 2: 'ball', 3: 'plank', 4: 'wheel', 5: 'bomb', 6: 'grab', 7: 'erase' };

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.mouse = { x: 0, y: 0, down: false };
    this.grabbed = null;
    this.lastGrab = { x: 0, y: 0 };
    this.dragging = false;

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  toWorld(e) {
    const rect = this.canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
    const cam = this.game.camera;
    return { x: (cx - cam.ox) / cam.scale, y: (cy - cam.oy) / cam.scale };
  }

  onDown(e) {
    this.game.wakeAudio();
    const p = this.toWorld(e);
    this.mouse = { x: p.x, y: p.y, down: true };
    if (e.button === 2) {
      this.game.eraseAt(p.x, p.y);
      return;
    }
    if (e.button !== 0) return;
    const tool = this.game.tool;
    if (tool === 'grab') {
      const hit = this.game.world.pointAt(p.x, p.y, 30);
      if (hit) {
        // Waking the whole body first: a sleeping body is frozen solid
        // to its sticks, so dragging one point would otherwise drag
        // nothing at all.
        this.game.world.wakeComponent(hit);
        this.grabbed = hit;
        hit.pinned = true;
        this.lastGrab = { x: p.x, y: p.y };
        this.dragging = true;
      }
    } else if (tool === 'erase') {
      this.game.eraseAt(p.x, p.y);
    } else {
      // Shift-click drops a little row of five.
      if (e.shiftKey) {
        for (let i = -2; i <= 2; i++) this.game.placeAt(tool, p.x + i * 56, p.y, 0);
      } else {
        this.game.placeAt(tool, p.x, p.y, 0);
      }
    }
  }

  onMove(e) {
    const p = this.toWorld(e);
    this.mouse = { x: p.x, y: p.y, down: this.mouse.down };
    this.game.hover = p;
    if (this.grabbed) {
      const dx = p.x - this.lastGrab.x;
      const dy = p.y - this.lastGrab.y;
      this.grabbed.x = p.x;
      this.grabbed.y = p.y;
      // Keep the throw velocity: previous position trails the mouse.
      this.grabbed.px = p.x - dx;
      this.grabbed.py = p.y - dy;
      this.lastGrab = { x: p.x, y: p.y };
    }
  }

  onUp(e) {
    this.mouse.down = false;
    if (this.grabbed) {
      this.grabbed.pinned = false;
      this.grabbed = null;
      this.dragging = false;
    }
  }

  onWheel(e) {
    e.preventDefault();
    const cam = this.game.camera;
    const before = this.toWorld(e);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    cam.scale = Math.max(0.55, Math.min(1.8, cam.scale * factor));
    // Keep the world point under the cursor still under the cursor.
    const rect = this.canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
    cam.ox = cx - before.x * cam.scale;
    cam.oy = cy - before.y * cam.scale;
  }

  onKey(e) {
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (TOOL_KEYS[e.key]) {
      this.game.selectTool(TOOL_KEYS[e.key]);
      return;
    }
    switch (key) {
      case ' ': e.preventDefault(); this.game.togglePause(); break;
      case 's': this.game.shake(); break;
      case 'c': this.game.clearAll(); break;
      case 'r': this.game.rebuildScene(); break;
      case 'h': this.game.toggleHelp(); break;
      case 'm': this.game.toggleMute(); break;
      case '0': this.game.resetCamera(); break;
      case 'escape':
        // Drop a grabbed part in place, with no throw velocity.
        if (this.grabbed) {
          this.grabbed.px = this.grabbed.x;
          this.grabbed.py = this.grabbed.y;
          this.grabbed.pinned = false;
          this.grabbed = null;
          this.dragging = false;
        }
        break;
      default: break;
    }
  }
}
