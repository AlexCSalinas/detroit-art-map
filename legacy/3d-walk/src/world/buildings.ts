import * as THREE from 'three';
import { hash } from '../core/materials';
import type { Batch } from './batch';
import type { CollisionWorld } from './collision';
import type { Building, Palette, Poly } from './osm';

export type WindowStyle = 'punched' | 'curtain' | 'storefront' | 'none';
const STYLE_ID: Record<WindowStyle, number> = { punched: 0, curtain: 1, storefront: 2, none: 3 };

const FLOOR = 3.5;
const BAY = 3.2;
const PARAPET = 0.7;
/** uv sentinel for faces with no windows (roofs, trim, gables). */
const BLANK = -100;

const wallMats = new Map<string, THREE.MeshLambertMaterial>();

/**
 * Lambert material with procedural windows: wall uv is (bay, floor) so fract(uv) is one window
 * cell. Windows fade to an average tone at distance to avoid shimmer. `glow` lights a random
 * share of windows (Detroit at dusk).
 */
export function wallMaterial(style: WindowStyle, glow = 0, windowColor = '#3d4f60'): THREE.MeshLambertMaterial {
  const key = `${style}|${glow}|${windowColor}`;
  const hit = wallMats.get(key);
  if (hit) return hit;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.userData.keepUv = true;
  const win = new THREE.Color(windowColor);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWin = { value: win };
    sh.uniforms.uGlow = { value: glow };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWin = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uWin; uniform float uGlow; varying vec2 vWin;
float cell(vec2 f, vec2 a, vec2 b, vec2 w) {
  vec2 s = smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f));
  return s.x * s.y;
}
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float winMask = 0.0;
if (vWin.x > ${BLANK + 1}.0) {
  vec2 f = fract(vWin);
  vec2 w = max(fwidth(vWin), vec2(1e-4));
  float fl = floor(vWin.y);
  float avg;
  ${STYLE_ID[style] === 0 ? 'winMask = cell(f, vec2(.24, .26), vec2(.76, .84), w); avg = .3;' : ''}
  ${STYLE_ID[style] === 1 ? 'winMask = cell(f, vec2(.05, .12), vec2(.95, .97), w); avg = .75;' : ''}
  ${STYLE_ID[style] === 2 ? 'winMask = fl < 1.0 ? cell(f, vec2(.06, .04), vec2(.94, .78), w) : cell(f, vec2(.26, .3), vec2(.74, .84), w); avg = .35;' : ''}
  ${STYLE_ID[style] === 3 ? 'avg = 0.0;' : ''}
  winMask = mix(winMask, avg, smoothstep(.25, .6, max(w.x, w.y)));
  vec3 glass = uWin * (0.8 + 0.35 * f.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, glass, winMask);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (uGlow > 0.0 && vWin.x > ${BLANK + 1}.0) {
  float lit = step(0.72, h21(floor(vWin)));
  totalEmissiveRadiance += vec3(1.0, 0.78, 0.45) * uGlow * lit * winMask;
}`);
  };
  m.customProgramCacheKey = () => key;
  wallMats.set(key, m);
  return m;
}

export const PALETTES: Record<Palette, { walls: string[]; trim: string; roof: string[]; style: WindowStyle }> = {
  brick: { walls: ['#a8604a', '#9c5a3f', '#b36b4e', '#8f4c3a', '#a35846'], trim: '#e6dccb', roof: ['#7d7a74', '#6f6c66'], style: 'punched' },
  limestone: { walls: ['#e4dccb', '#d9cfb8', '#ece4d2', '#d6ccb4'], trim: '#f4efe3', roof: ['#8a8780', '#7f7c76'], style: 'punched' },
  sandstone: { walls: ['#d8c49a', '#cdb68a', '#d2bf96'], trim: '#efe3c4', roof: ['#5d6066', '#6a5a50'], style: 'punched' },
  concrete: { walls: ['#c9c5bd', '#b9b6ae', '#d4d0c6', '#bfc3c4'], trim: '#e1ded6', roof: ['#8f8d88', '#858a8c'], style: 'punched' },
  glass: { walls: ['#d7dde0', '#c8cfd4', '#e3e6e6'], trim: '#eef0f0', roof: ['#8f9396', '#7f8487'], style: 'curtain' },
  siding: { walls: ['#f2efe6', '#c9d6df', '#e8d9a8', '#b9c9b0', '#d8c3b5', '#a9b8c8', '#f0e4d0', '#cfc4e0'], trim: '#ffffff', roof: ['#5b4f4a', '#4a4f58', '#6b3f35', '#55575c'], style: 'punched' },
  storefront: { walls: ['#8c4b3a', '#b2603f', '#6f5b4d', '#c89b6d', '#7a3b33', '#9a7a5a', '#5f6b70'], trim: '#efe6d2', roof: ['#7d7a74', '#6f6c66'], style: 'storefront' },
};

/** Collects non-indexed triangles with position/normal/uv/color for one material. */
export class MeshBuilder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = [];

  tri(a: number[], b: number[], c: number[], ua: number[], ub: number[], uc: number[], color: THREE.Color, n?: number[]) {
    if (!n) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      n = [nx / l, ny / l, nz / l];
    }
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) { this.nor.push(...n); this.col.push(color.r, color.g, color.b); }
    this.uv.push(...ua, ...ub, ...uc);
  }

  /** Quad a-b-c-d counter-clockwise when seen from the front. */
  quad(a: number[], b: number[], c: number[], d: number[], uvs: number[][], color: THREE.Color) {
    this.tri(a, b, c, uvs[0], uvs[1], uvs[2], color);
    this.tri(a, c, d, uvs[0], uvs[2], uvs[3], color);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

const B4 = [[BLANK, BLANK], [BLANK, BLANK], [BLANK, BLANK], [BLANK, BLANK]];

function signedArea(r: [number, number][]) {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const [x0, z0] = r[i], [x1, z1] = r[(i + 1) % r.length]; a += x0 * z1 - x1 * z0; }
  return a / 2;
}

/** Outer rings positive area, holes negative, so the outward normal of edge e is (e.z, -e.x). */
export function orient(poly: Poly): Poly {
  return poly.map((r, i) => { const a = signedArea(r); return (i === 0 ? a < 0 : a > 0) ? [...r].reverse() : r; });
}

/** Vertical walls around every ring from y0 to y1. Windowed when `windows`. */
export function walls(mb: MeshBuilder, poly: Poly, y0: number, y1: number, color: THREE.Color, windows: boolean, vOffset = 0) {
  for (const r of poly) for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) continue;
    let uvs = B4;
    if (windows && len > 2.2) {
      const n = Math.max(1, Math.round(len / BAY));
      const v0 = vOffset, v1 = vOffset + (y1 - y0) / FLOOR;
      uvs = [[0, v0], [0, v1], [n, v1], [n, v0]];
    }
    // a-bottom, a-top, b-top, b-bottom gives an outward face for oriented rings
    mb.quad([ax, y0, az], [ax, y1, az], [bx, y1, bz], [bx, y0, bz], uvs, color);
  }
}

/** Flat cap over the polygon at height y (faces up, or down when `down`). */
export function cap(mb: MeshBuilder, poly: Poly, y: number, color: THREE.Color, down = false) {
  const contour = poly[0].map(([x, z]) => new THREE.Vector2(x, z));
  const holes = poly.slice(1).map((h) => h.map(([x, z]) => new THREE.Vector2(x, z)));
  const all = [...contour, ...holes.flat()];
  const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
  const up = [0, down ? -1 : 1, 0];
  for (const [i, j, k] of tris) {
    const a = [all[i].x, y, all[i].y], b = [all[j].x, y, all[j].y], c = [all[k].x, y, all[k].y];
    // y-up face: (b-a)×(c-a) must point +y
    const cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const flip = down ? cy > 0 : cy < 0;
    if (flip) mb.tri(a, c, b, [BLANK, BLANK], [BLANK, BLANK], [BLANK, BLANK], color, up);
    else mb.tri(a, b, c, [BLANK, BLANK], [BLANK, BLANK], [BLANK, BLANK], color, up);
  }
}

/** Minimum-area oriented rectangle of a ring: centre, half-extents, angle of the long axis. */
export function obb(r: [number, number][]) {
  let best = { area: Infinity, cx: 0, cz: 0, hu: 0, hv: 0, ang: 0 };
  for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    const ang = Math.atan2(bz - az, bx - ax);
    const c = Math.cos(ang), s = Math.sin(ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of r) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0);
    if (area < best.area) {
      const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
      best = { area, cx: uc * c - vc * s, cz: uc * s + vc * c, hu: (u1 - u0) / 2, hv: (v1 - v0) / 2, ang };
    }
  }
  if (best.hv > best.hu) best = { ...best, hu: best.hv, hv: best.hu, ang: best.ang + Math.PI / 2 };
  return best;
}

/** Gable roof over the oriented box, ridge along the long axis. */
function gableRoof(mb: MeshBuilder, r: [number, number][], eave: number, rise: number, roof: THREE.Color, wall: THREE.Color) {
  const o = obb(r);
  const c = Math.cos(o.ang), s = Math.sin(o.ang);
  const ov = 0.35;
  const P = (u: number, v: number, y: number) => [o.cx + u * c - v * s, y, o.cz + u * s + v * c];
  const U = o.hu + ov, V = o.hv + ov;
  const e = eave - 0.05;
  const a = P(-U, -V, e), b = P(U, -V, e), cc = P(U, V, e), d = P(-U, V, e);
  const ra = P(-U, 0, eave + rise), rb = P(U, 0, eave + rise);
  const tri = (p: number[], q: number[], w: number[], col: THREE.Color) => {
    // make each face point away from the box centre
    const nx = (q[1] - p[1]) * (w[2] - p[2]) - (q[2] - p[2]) * (w[1] - p[1]);
    const nz = (q[0] - p[0]) * (w[1] - p[1]) - (q[1] - p[1]) * (w[0] - p[0]);
    const mx = (p[0] + q[0] + w[0]) / 3 - o.cx, mz = (p[2] + q[2] + w[2]) / 3 - o.cz;
    if (nx * mx + nz * mz < 0) mb.tri(p, w, q, [BLANK, BLANK], [BLANK, BLANK], [BLANK, BLANK], col);
    else mb.tri(p, q, w, [BLANK, BLANK], [BLANK, BLANK], [BLANK, BLANK], col);
  };
  tri(a, b, rb, roof); tri(a, rb, ra, roof);
  tri(d, cc, rb, roof); tri(d, rb, ra, roof);
  // gable ends, inset to the wall line
  const ga = P(-o.hu, -o.hv, e), gd = P(-o.hu, o.hv, e), gr = P(-o.hu, 0, eave + rise - 0.1);
  const gb = P(o.hu, -o.hv, e), gc = P(o.hu, o.hv, e), gs = P(o.hu, 0, eave + rise - 0.1);
  tri(ga, gd, gr, wall); tri(gb, gc, gs, wall);
  // underside so the overhang isn't see-through from below
  tri(a, cc, b, roof); tri(a, d, cc, roof);
}

const tmpC = new THREE.Color();
function shade(hex: string, seed: number, amt = 0.06) {
  const c = new THREE.Color(hex);
  const k = 1 + (((seed % 1000) / 1000) - 0.5) * 2 * amt;
  return c.multiplyScalar(k);
}

/** Extrude one OSM building into the per-style MeshBuilders. Returns the solid height. */
export function buildBuilding(b: Building, out: Record<WindowStyle, MeshBuilder>, skipRender = false): number {
  const poly = orient(b.poly);
  const h = hash(b.id + b.poly[0].length);
  const pal = PALETTES[b.palette];
  const wall = shade(pal.walls[h % pal.walls.length], h >> 3);
  const trim = tmpC.set(pal.trim).clone();
  const roof = shade(pal.roof[(h >> 5) % pal.roof.length], h >> 7, 0.05);
  if (skipRender) return b.height;
  const mb = out[pal.style];
  if (b.kind === 'roof') { // free-standing canopy
    cap(mb, poly, b.height, roof); cap(mb, poly, b.minHeight, roof, true);
    walls(mb, poly, b.minHeight, b.height, trim, false);
    return 0;
  }
  if (b.gable && poly[0].length <= 16) {
    const o = obb(poly[0]);
    const rise = Math.min(o.hv * 0.9, 3.2);
    const eave = Math.max(b.minHeight + 2.6, b.height - rise);
    walls(mb, poly, b.minHeight, eave, wall, true, 0.15);
    walls(out.none, poly, b.minHeight, b.minHeight + 0.5, tmpC.set('#8a8277').clone(), false);
    gableRoof(out.none, poly[0], eave, rise, roof, wall);
    return eave + rise;
  }
  const flatTop = b.height;
  // base course in trim colour, then windowed walls, then parapet cap
  const base = b.minHeight === 0 && b.height > 8 ? 0.6 : 0;
  if (base) walls(out.none, poly, 0, base, trim.clone().multiplyScalar(0.92), false);
  walls(mb, poly, b.minHeight + base, flatTop, wall, b.height - b.minHeight > 2.8, base / FLOOR);
  if (b.height > 5 && !b.isPart) {
    walls(out.none, poly, flatTop, flatTop + PARAPET, trim, false);
    cap(out.none, poly, flatTop + PARAPET, trim);
    cap(out.none, poly, flatTop + 0.05, roof);
  } else cap(out.none, poly, flatTop, roof);
  if (b.minHeight > 0) cap(out.none, poly, b.minHeight, wall, true);
  return flatTop + PARAPET;
}

/** Build all buildings into tiled merged meshes and register footprints for collision. */
export function addBuildings(list: Building[], batch: Batch, world: CollisionWorld, opts: { glow?: number; skip?: Set<string> } = {}) {
  const mats: Record<WindowStyle, THREE.Material> = {
    punched: wallMaterial('punched', opts.glow ?? 0),
    curtain: wallMaterial('curtain', opts.glow ?? 0, '#5d7f96'),
    storefront: wallMaterial('storefront', opts.glow ?? 0, '#34424f'),
    none: wallMaterial('none'),
  };
  for (const b of list) {
    const skipped = opts.skip?.has(b.id) ?? false;
    const per: Record<WindowStyle, MeshBuilder> = { punched: new MeshBuilder(), curtain: new MeshBuilder(), storefront: new MeshBuilder(), none: new MeshBuilder() };
    const top = buildBuilding(b, per, skipped || b.hasParts);
    if (!b.isPart && b.kind !== 'roof' && !skipped) for (const r of b.poly) world.addPolygon(r, b.hasParts ? b.height + PARAPET : top);
    for (const k of Object.keys(per) as WindowStyle[]) if (per[k].pos.length) batch.add(per[k].geometry(), mats[k]);
  }
}
