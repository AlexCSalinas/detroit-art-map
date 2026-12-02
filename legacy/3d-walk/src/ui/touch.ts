import type { Input } from '../player/input';
import { $ } from './dom';

/** Left: floating virtual joystick. Right: drag to look. Plus a big interact button and a run toggle. */
export function setupTouch(input: Input) {
  document.body.classList.add('touch');
  $('touch').hidden = false;
  const zone = $('stickZone'), base = $('stickBase'), knob = $('stickKnob');
  const R = 52;
  let stickId: number | null = null, cx = 0, cy = 0;
  let runToggle = false, autoRun = false;
  const home = () => { base.style.left = base.style.top = base.style.bottom = ''; knob.style.transform = ''; };

  zone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    stickId = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    const zr = zone.getBoundingClientRect();
    cx = e.clientX; cy = e.clientY;
    base.style.left = `${cx - zr.left - 64}px`;
    base.style.top = `${cy - zr.top - 64}px`;
    base.style.bottom = 'auto';
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(1, l / R);
    const dead = m < 0.12 ? 0 : 1;
    input.stick = { x: (dx / R) * dead, y: (-dy / R) * dead };
    autoRun = m > 0.95;
    input.stickRun = runToggle || autoRun;
  });
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    stickId = null; input.stick = { x: 0, y: 0 }; autoRun = false; input.stickRun = runToggle;
    home();
  };
  zone.addEventListener('pointerup', endStick);
  zone.addEventListener('pointercancel', endStick);

  const look = $('lookZone');
  const lookers = new Map<number, { x: number; y: number }>();
  look.addEventListener('pointerdown', (e) => { lookers.set(e.pointerId, { x: e.clientX, y: e.clientY }); look.setPointerCapture(e.pointerId); });
  look.addEventListener('pointermove', (e) => {
    const p = lookers.get(e.pointerId);
    if (!p) return;
    input.look((e.clientX - p.x) * 1.4, (e.clientY - p.y) * 1.4);
    lookers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const endLook = (e: PointerEvent) => lookers.delete(e.pointerId);
  look.addEventListener('pointerup', endLook);
  look.addEventListener('pointercancel', endLook);

  $('actBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); input.interact(); });

  const run = $('runBtn');
  run.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    runToggle = !runToggle;
    run.setAttribute('aria-pressed', String(runToggle));
    input.stickRun = runToggle || autoRun;
  });
}
