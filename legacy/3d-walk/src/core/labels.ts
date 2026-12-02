import * as THREE from 'three';

export interface LabelOpts { bg?: string; fg?: string; scale?: number; sub?: string }

/** Billboard text sign drawn to a canvas. Always readable, never occluded. */
export function label(text: string, { bg = '#00274C', fg = '#FFCB05', scale = 1, sub }: LabelOpts = {}): THREE.Sprite {
  const cv = document.createElement('canvas');
  const x = cv.getContext('2d')!;
  const font = '800 44px Archivo, system-ui, sans-serif';
  const subFont = '600 26px Archivo, system-ui, sans-serif';
  x.font = font;
  let w = x.measureText(text).width;
  if (sub) { x.font = subFont; w = Math.max(w, x.measureText(sub).width); }
  const W = Math.ceil(w) + 48, H = sub ? 112 : 80;
  cv.width = W; cv.height = H;
  x.fillStyle = bg;
  x.beginPath(); x.roundRect(0, 0, W, H, 16); x.fill();
  x.fillStyle = fg; x.textBaseline = 'middle';
  x.font = font; x.fillText(text, 24, sub ? 40 : 43);
  if (sub) { x.globalAlpha = 0.85; x.font = subFont; x.fillText(sub, 24, 84); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, fog: false }));
  const k = (2.4 * scale) / 80;
  sp.scale.set(W * k, H * k, 1);
  sp.renderOrder = 10;
  return sp;
}
