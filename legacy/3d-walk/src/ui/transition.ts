import { $ } from './dom';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fade to Michigan blue, show a travel card (optionally the I-94 drive-by), run `swap`, fade back. */
export async function transition(text: string, swap: () => void | Promise<void>, opts: { drive?: 'east' | 'west'; quick?: boolean } = {}) {
  const fade = $('fade');
  $('fadeText').textContent = text;
  $('i94').hidden = !opts.drive;
  if (opts.drive) $('i94sign').innerHTML = opts.drive === 'east' ? '<small>EAST</small>Detroit' : '<small>WEST</small>Ann Arbor';
  fade.classList.add('on');
  await wait(reduced ? 50 : opts.quick ? 450 : 650);
  await swap();
  await wait(opts.drive && !reduced ? 2300 : opts.quick ? 350 : 700);
  fade.classList.remove('on');
  await wait(reduced ? 50 : 400);
}
