import type { Stop } from '../content/stops';
import { $ } from './dom';

/** Museum audio-guide style tour card: overview, "look closer", context, then a short quiz. */
export class TourCard {
  stop: Stop | null = null;
  /** Non-stop info cards (district intros) use this key instead of a stop. */
  infoKey: string | null = null;
  private step = 0;
  private solved = false;

  constructor(private onCorrect: (s: Stop) => void, private isStamped: (id: string) => boolean, private onClose: () => void) {
    $('cardClose').addEventListener('click', () => this.onClose());
    $('cardNext').addEventListener('click', () => { this.step++; this.renderQuiz(); });
  }

  get open() { return !$('card').hidden; }

  show(s: Stop, index: number) {
    if (this.stop === s && this.open) return;
    this.stop = s;
    this.infoKey = null;
    this.solved = this.isStamped(s.id);
    this.step = this.solved ? s.quizzes.length - 1 : 0;
    const card = $('card');
    card.classList.remove('info');
    card.style.setProperty('--acc', s.accent);
    $('cardNum').textContent = String(index + 1).padStart(2, '0');
    document.querySelector('.card-kicker')!.textContent = 'Detroit Art Tour · Audio guide';
    $('cardTitle').textContent = s.title;
    $('cardArtist').textContent = s.artist;
    $('cardYear').textContent = s.year;
    $('cardWhere').textContent = s.location;
    $('cardBody').textContent = s.body;
    const look = s.lookCloser ?? [];
    $('cardMore').hidden = !look.length && !s.context;
    $('cardLook').replaceChildren(...look.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
    $('cardLook').hidden = !look.length;
    document.querySelector<HTMLElement>('.card-sub')!.hidden = !look.length;
    $('cardContext').textContent = s.context ?? '';
    $('cardContext').hidden = !s.context;
    const src = $('cardSrc');
    src.replaceChildren();
    if (s.sources.length) {
      src.append('Sources: ');
      s.sources.forEach((u, i) => {
        const a = Object.assign(document.createElement('a'), { href: u, target: '_blank', rel: 'noopener', textContent: new URL(u).hostname.replace(/^www\./, '') });
        src.append(...(i ? [' · ', a] : [a]));
      });
    }
    this.renderQuiz();
    card.hidden = false;
    card.scrollTop = 0;
  }

  /** District intro or signage card without a quiz. */
  showInfo(key: string, kicker: string, title: string, body: string, accent = '#FFCB05') {
    this.stop = null;
    this.infoKey = key;
    const card = $('card');
    card.classList.add('info');
    card.style.setProperty('--acc', accent);
    $('cardNum').textContent = 'i';
    document.querySelector('.card-kicker')!.textContent = kicker;
    $('cardTitle').textContent = title;
    $('cardBody').textContent = body;
    $('cardMore').hidden = true;
    $('cardSrc').replaceChildren();
    card.hidden = false;
  }

  hide() { this.stop = null; this.infoKey = null; $('card').hidden = true; }

  private renderQuiz() {
    const s = this.stop!;
    const q = s.quizzes[this.step];
    const n = s.quizzes.length;
    $('cardStep').textContent = n > 1 ? `Question ${this.step + 1} of ${n}` : 'Question';
    $('cardQ').textContent = q.question;
    $('cardNext').hidden = true;
    const opts = $('cardOpts');
    opts.replaceChildren(...q.options.map((o, j) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<kbd>${j + 1}</kbd>`;
      b.append(o);
      b.addEventListener('click', () => this.answer(j));
      return b;
    }));
    if (this.solved) { opts.children[q.correct]?.classList.add('right'); this.feedback('Stamp collected ✓', 'ok'); }
    else this.feedback('', 'ok');
  }

  answer(j: number) {
    const s = this.stop;
    if (!s || this.solved) return;
    const q = s.quizzes[this.step];
    if (j >= q.options.length) return;
    const btns = $('cardOpts').children;
    if (j !== q.correct) {
      btns[j].classList.add('wrong');
      this.feedback('Not quite. Reread the card and try again.', 'no');
      return;
    }
    btns[j].classList.add('right');
    if (this.step < s.quizzes.length - 1) {
      this.feedback('Correct!', 'ok');
      $('cardNext').hidden = false;
      $<HTMLButtonElement>('cardNext').focus();
    } else {
      this.solved = true;
      this.feedback('Correct! Stamp collected ✓', 'ok');
      this.onCorrect(s);
    }
  }

  /** Keyboard: Enter/E advances to the next question when offered. */
  next(): boolean {
    if ($('cardNext').hidden) return false;
    $('cardNext').click();
    return true;
  }

  private feedback(text: string, cls: 'ok' | 'no') {
    const f = $('cardFeedback');
    f.textContent = text;
    f.className = cls;
  }
}
