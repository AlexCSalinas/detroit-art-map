/**
 * Unified input: keyboard, mouse drag / pointer lock, and the touch joystick + look pad
 * (wired up by ui/touch.ts). Gameplay reads `move`, `run` and `consumeLook()` each frame.
 */
export class Input {
  readonly keys = new Set<string>();
  /** Touch joystick vector, x = strafe right, y = forward; magnitude ≤ 1. */
  stick = { x: 0, y: 0 };
  stickRun = false;
  enabled = false;
  private lookX = 0;
  private lookY = 0;
  private handlers: { interact: (() => void)[]; answer: ((i: number) => void)[] } = { interact: [], answer: [] };

  constructor(canvas: HTMLCanvasElement) {
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (e.key.startsWith('Arrow') || k === ' ') e.preventDefault();
      if (e.repeat || !this.enabled) return;
      if (k === 'e' || k === 'enter') this.handlers.interact.forEach((f) => f());
      if (k >= '1' && k <= '9') this.handlers.answer.forEach((f) => f(+k - 1));
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());

    // Mouse: drag to look; double-click toggles pointer lock for mouselook.
    let drag: { x: number; y: number; id: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return; // touch handled by ui/touch.ts
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (document.pointerLockElement === canvas) { this.look(e.movementX, e.movementY); return; }
      if (!drag || e.pointerId !== drag.id) return;
      this.look(e.clientX - drag.x, e.clientY - drag.y);
      drag = { ...drag, x: e.clientX, y: e.clientY };
    });
    const end = () => (drag = null);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('dblclick', () => {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      else canvas.requestPointerLock?.();
    });
  }

  look(dx: number, dy: number) { this.lookX += dx; this.lookY += dy; }

  consumeLook(): [number, number] {
    const r: [number, number] = [this.lookX, this.lookY];
    this.lookX = this.lookY = 0;
    return r;
  }

  /** Forward/strafe intent in [-1,1]². */
  get move(): { x: number; y: number } {
    if (!this.enabled) return { x: 0, y: 0 };
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('w') || k.has('arrowup')) y += 1;
    if (k.has('s') || k.has('arrowdown')) y -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l }; }
    return { x: this.stick.x, y: this.stick.y };
  }

  get run(): boolean { return this.enabled && (this.keys.has('shift') || this.stickRun); }

  interact() { if (this.enabled) this.handlers.interact.forEach((f) => f()); }
  onInteract(f: () => void) { this.handlers.interact.push(f); }
  onAnswer(f: (i: number) => void) { this.handlers.answer.push(f); }

  release() { this.keys.clear(); this.stick = { x: 0, y: 0 }; this.stickRun = false; }
}
