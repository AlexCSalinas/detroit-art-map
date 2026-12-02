import { $ } from './dom';

let toastTimer = 0;

export const hud = {
  show(on: boolean) { $('hud').hidden = !on; },
  place(text: string) { const el = $('place'); if (el.textContent !== text) el.textContent = text; },
  hint(text: string) { const el = $('hint'); if (el.textContent !== text) el.textContent = text; },
  stamps(have: number, total: number) {
    const el = $('stamps');
    el.innerHTML = `Stamps ${have}/${total} <span class="dots">${Array.from({ length: total }, (_, i) => `<i class="${i < have ? 'on' : ''}"></i>`).join('')}</span>`;
  },
  /** Interact prompt; null hides it. */
  prompt(text: string | null) {
    const el = $('prompt');
    el.hidden = text == null;
    if (text != null && $('promptText').textContent !== text) $('promptText').textContent = text;
    $('actBtn').hidden = text == null;
  },
  guide(g: { label: string; angle: number; dist: number } | null) {
    const el = $('guide');
    el.hidden = !g;
    if (!g) return;
    $('guideArrow').style.transform = `rotate(${g.angle}rad)`;
    if ($('guideText').textContent !== g.label) $('guideText').textContent = g.label;
    $('guideDist').textContent = g.dist < 15 ? 'here' : `${Math.round(g.dist / 10) * 10} m`;
  },
  toast(msg: string, ms = 4500) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (t.hidden = true), ms);
  },
};
