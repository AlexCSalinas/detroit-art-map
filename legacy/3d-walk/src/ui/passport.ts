import type { Stop } from '../content/stops';
import { $ } from './dom';

/** The Detroit Art Passport: one stamp per stop, finish message when complete. */
export class Passport {
  constructor(private stops: Stop[], private has: (id: string) => boolean, onReset: () => void, private onClose: () => void) {
    $('passportClose').addEventListener('click', () => this.close());
    $('passportReset').addEventListener('click', () => {
      if (confirm('Clear all passport stamps?')) { onReset(); this.render(false); }
    });
  }

  get isOpen() { return !$('passport').hidden; }

  open(finished = false) {
    this.render(finished);
    $('passport').hidden = false;
    $<HTMLButtonElement>('passportClose').focus();
  }

  close() { $('passport').hidden = true; this.onClose(); }

  private render(finished: boolean) {
    const n = this.stops.filter((s) => this.has(s.id)).length, total = this.stops.length;
    $('passportTitle').textContent = finished ? 'Passport complete!' : `Your stamps · ${n}/${total}`;
    $('passportMsg').textContent = finished || n === total
      ? 'You visited every stop on the Detroit art tour. Head to the maize portal on Campus Martius to ride back to Ann Arbor.'
      : 'Walk up to a pavilion, read its card and answer the question to earn its stamp.';
    const got = this.stops.filter((s) => this.has(s.id));
    $('recap').hidden = !got.length;
    ($('recap') as HTMLDetailsElement).open = finished;
    $('recapList').replaceChildren(...got.map((s) => {
      const li = document.createElement('li');
      li.style.setProperty('--acc', s.accent);
      const b = document.createElement('b');
      b.textContent = `${s.title}: `;
      li.append(b, s.context || s.body.split('. ')[0] + '.');
      return li;
    }));
    $('stampGrid').replaceChildren(...this.stops.map((s, i) => {
      const d = document.createElement('div');
      const on = this.has(s.id);
      d.className = 'stamp' + (on ? ' on' : '');
      d.style.setProperty('--acc', s.accent);
      d.style.setProperty('--rot', `${((i * 37) % 17) - 8}deg`);
      d.innerHTML = on ? `<div></div>` : `<div>${String(i + 1).padStart(2, '0')}</div>`;
      if (on) { d.firstElementChild!.textContent = s.title; const sm = document.createElement('small'); sm.textContent = `${s.year} · Detroit`; d.firstElementChild!.append(sm); }
      return d;
    }));
  }
}
