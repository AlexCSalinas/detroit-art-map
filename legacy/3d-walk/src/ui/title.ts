import * as THREE from 'three';
import { state, type Look } from '../core/state';
import { Character } from '../player/character';
import { $ } from './dom';

const SHIRTS = ['#FFCB05', '#00274C', '#c8102e', '#2a8c8c', '#7a4fd0', '#f2efe6', '#e0393e', '#4f7f5a'];
const ACCENTS = ['#00274C', '#FFCB05', '#1d1d1f', '#c8742c', '#e0393e', '#2a6fdb', '#f2efe6', '#4f7f5a'];
const SKINS = ['#f1c9a5', '#d9a77c', '#b07a52', '#8a5a3b', '#5e3b26'];

/** Title screen + character customizer. Resolves when the player presses Play. */
export function titleScreen(touch: boolean, onLook: (l: Look) => void): { ready(): void; played: Promise<void> } {
  $('controlsHelp').innerHTML = touch
    ? '<b>Move:</b> left thumb stick · <b>Look:</b> drag on the right · <b>Interact:</b> the big maize button'
    : '<b>Move:</b> WASD or arrows (Shift to run) · <b>Look:</b> drag, or double-click for mouselook · <b>Interact:</b> E · <b>Answer:</b> 1–3';
  const play = $<HTMLButtonElement>('play');
  play.disabled = true;

  let preview: { stop(): void } | null = null;
  $('customize').addEventListener('click', () => {
    $('title').hidden = true;
    $('custom').hidden = false;
    preview = startPreview(onLook);
  });
  $('customDone').addEventListener('click', () => {
    preview?.stop();
    $('custom').hidden = true;
    $('title').hidden = false;
    play.focus();
  });

  const played = new Promise<void>((res) => play.addEventListener('click', () => { $('title').hidden = true; res(); }, { once: true }));
  return {
    ready() { play.disabled = false; $('loading').textContent = ''; play.focus(); },
    played,
  };
}

function startPreview(onLook: (l: Look) => void) {
  const canvas = $<HTMLCanvasElement>('preview');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.setSize(canvas.clientWidth, canvas.clientHeight, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7a60', 2.2));
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, canvas.clientWidth / canvas.clientHeight, 0.1, 50);
  cam.position.set(0, 1.7, 6.2);
  cam.lookAt(0, 1.15, 0);
  const ch = new Character(state.look);
  scene.add(ch.root);

  const apply = (patch: Partial<Look>) => {
    const l = { ...state.look, ...patch };
    state.saveLook(l);
    ch.setLook(l);
    onLook(l);
    sync();
  };
  const sync = () => {
    document.querySelectorAll<HTMLElement>('#custom [data-k]').forEach((group) => {
      const k = group.dataset.k as keyof Look;
      group.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === state.look[k])));
    });
  };
  const fill = (k: 'body' | 'accent' | 'skin', colors: string[]) => {
    const el = document.querySelector<HTMLElement>(`#custom .swatches[data-k=${k}]`)!;
    if (!el.children.length) el.append(...colors.map((c) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.v = c; b.style.background = c; b.setAttribute('aria-label', c);
      b.addEventListener('click', () => apply({ [k]: c }));
      return b;
    }));
  };
  fill('body', SHIRTS); fill('accent', ACCENTS); fill('skin', SKINS);
  document.querySelectorAll<HTMLButtonElement>('#custom .seg button').forEach((b) => (b.onclick = () => apply({ accessory: b.dataset.v as Look['accessory'] })));
  sync();

  let raf = 0, t = 0, last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    ch.root.rotation.y = Math.sin(t * 0.6) * 0.9 + 0.4;
    ch.animate(dt, 3);
    r.render(scene, cam);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return { stop() { cancelAnimationFrame(raf); r.dispose(); } };
}
