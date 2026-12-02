import * as THREE from 'three';
import { rng, shinyMat } from '../core/materials';
import { label } from '../core/labels';
import { state } from '../core/state';
import { STOPS } from '../content/stops';
import info from '../content/detroit.json';
import { CollisionWorld } from '../world/collision';
import { Kit } from '../world/kit';
import { addBuildings } from '../world/buildings';
import { addGround } from '../world/ground';
import { addLamps, addTrees } from '../world/props';
import type { Area, Building, Line, Palette, Poly } from '../world/osm';
import { mass, rect } from '../world/landmarks/util';
import { buildPavilion } from './pavilions';
import type { GameApi, GameScene, Trigger } from './types';

/**
 * Hand-built, compressed Detroit at dusk. x = east, z = south; Campus Martius is the origin.
 * Woodward runs north (−z) from the riverfront through downtown to Midtown and the DIA.
 * Gratiot heads north-east to Eastern Market and Heidelberg St; E. Jefferson runs east
 * along the river past the Renaissance Center to Pewabic.
 */

const W = 22; // Woodward width
const RIVER_Z = 232;
const CM_R = 46; // Campus Martius plaza radius
const QLINE_X = -6.5;
const STATIONS = { downtown: -78, midtown: -850 } as const;

type Seg = [number, number][];
const WOODWARD_N: Seg = [[0, -CM_R - 14], [0, -960]];
const WOODWARD_S: Seg = [[0, CM_R + 14], [0, RIVER_Z - 22]];
const GRATIOT: Seg = [[30, -48], [140, -150], [260, -262], [360, -350], [560, -520]];
const JEFFERSON: Seg = [[-240, 180], [620, 180]];
const CROSS = [
  { z: 92, x0: -240, x1: 240, name: 'Fort St' },
  { z: -150, x0: -240, x1: 140, name: 'Grand River' },
  { z: -290, x0: -240, x1: 200, name: 'Grand Circus Park' },
  { z: -440, x0: -200, x1: 200, name: 'Montcalm St' },
  { z: -600, x0: -200, x1: 200, name: 'Mack Ave' },
  { z: -760, x0: -200, x1: 200, name: 'Warren Ave' },
  { z: -900, x0: -200, x1: 200, name: 'Kirby St' },
];
const HEIDELBERG: Seg = [[330, -250], [580, -250]];
const NS = [-200, -110, 110, 200];

export const DISTRICTS = {
  downtown: 'Downtown · Woodward Ave',
  midtown: 'Midtown',
  'eastern-market': 'Eastern Market',
  'east-side': 'Heidelberg St · East Side',
  jefferson: 'E. Jefferson Ave',
};

function segDist(x: number, z: number, pts: Seg) {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
    d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return d;
}

function circlePoly(x: number, z: number, r: number, n = 32): Poly {
  const ring: [number, number][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; ring.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); }
  return [ring];
}

export function createDetroit(game: GameApi): GameScene {
  const root = new THREE.Scene();
  const world = new CollisionWorld();
  world.bounds = { minX: -250, maxX: 610, minZ: -980, maxZ: RIVER_Z - 4 };
  const kit = new Kit(root, world, 200);
  const r = rng(11);
  const triggers: Trigger[] = [];
  const animate: ((dt: number, t: number) => void)[] = [];
  const sign = (t: string, x: number, y: number, z: number, s = 0.8, sub?: string) => { const l = label(t, { scale: s, sub }); l.position.set(x, y, z); root.add(l); return l; };

  // ---------- streets ----------
  const roads: Line[] = [];
  const road = (pts: Seg, width: number, name: string, kind = 'secondary') => roads.push({ id: name + roads.length, pts, width, name, kind });
  road(WOODWARD_N, W, 'Woodward Ave', 'primary');
  road(WOODWARD_S, W, 'Woodward Ave', 'primary');
  // Woodward splits around Campus Martius
  const loop: Seg = [];
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; loop.push([Math.cos(a) * (CM_R + 7), Math.sin(a) * (CM_R + 7)]); }
  road(loop, 12, 'Campus Martius', 'tertiary');
  road(GRATIOT, 16, 'Gratiot Ave', 'secondary');
  road(JEFFERSON, 18, 'E. Jefferson Ave', 'primary');
  road(HEIDELBERG, 9, 'Heidelberg St', 'residential');
  for (const c of CROSS) road([[c.x0, c.z], [c.x1, c.z]], 12, c.name, 'tertiary');
  for (const x of NS) road([[x, 175], [x, -940]], 12, '', 'tertiary');
  road([[330, -420], [330, -180]], 12, 'Russell St', 'tertiary');

  // ---------- open spaces ----------
  const areas: Area[] = [
    { id: 'cm', kind: 'plaza', poly: circlePoly(0, 0, CM_R) },
    { id: 'cm-lawn', kind: 'grass', poly: [circlePoly(0, 0, CM_R - 8)[0], circlePoly(0, 0, CM_R - 20)[0].reverse()] },
    { id: 'hart', kind: 'plaza', poly: rect(-60, 192, 60, RIVER_Z) },
    { id: 'gcp', kind: 'grass', poly: rect(-90, -330, -16, -300) },
    { id: 'gcp2', kind: 'grass', poly: rect(16, -330, 90, -300) },
    { id: 'em', kind: 'plaza', poly: rect(280, -420, 420, -270) },
    { id: 'dia-lawn', kind: 'grass', poly: rect(14, -890, 60, -820) },
    { id: 'heid-yard', kind: 'grass', poly: rect(420, -300, 540, -258) },
  ];
  const ground = addGround(kit.batch, roads, [], areas, { minX: -250, maxX: 610, minZ: -980, maxZ: RIVER_Z }, { base: '#8d8a86', sidewalk: '#bdb6aa', road: '#3e3f45' });

  // ---------- river, Windsor shore ----------
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 700), shinyMat('#4c6a8c', { roughness: 0.15, metalness: 0.35, flatShading: false }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(200, -0.4, RIVER_Z + 350);
  water.receiveShadow = true;
  root.add(water);
  kit.box({ x: 200, z: RIVER_Z + 1, w: 1600, d: 2, h: 0.4, y: -0.4, mat: '#8b8a82', cast: false, solid: false }); // seawall
  for (let x = -250; x < 620; x += 3) kit.box({ x, z: RIVER_Z - 1, w: 0.12, d: 0.12, h: 1.1, mat: '#2d3640', solid: false, cast: false });
  world.addWall(-250, RIVER_Z - 1.2, 620, RIVER_Z - 1.2);
  kit.flat(200, RIVER_Z + 720, 2400, 260, '#4f6b47', 0.6);
  for (let i = 0; i < 40; i++) kit.box({ x: -600 + i * 32 + r.range(-6, 6), z: RIVER_Z + 620 + r.range(0, 60), w: r.range(10, 22), d: r.range(10, 22), h: r.range(6, 26), mat: r.pick(['#6d6a74', '#7a6f66', '#5f6670']), solid: false });
  sign('Detroit River', 120, 4, RIVER_Z + 40, 0.8);
  sign('Windsor, Ontario', 120, 34, RIVER_Z + 640, 0.9);

  // ---------- city blocks ----------
  const keepClear: [number, number, number][] = [
    [0, 0, CM_R + 20], [0, 210, 70], [20, 150, 26],
    ...STOPS.map((s) => [s.position[0], s.position[1], 22] as [number, number, number]),
    [QLINE_X - 6, STATIONS.downtown, 14], [QLINE_X - 6, STATIONS.midtown, 14],
    [310, 190, 95], [350, -340, 80],
  ];
  const buildings: Building[] = [];
  const xs = [-240, -200, -110, 0, 110, 200, 240];
  const zs = [180, 92, -150, -290, -440, -600, -760, -900, -960];
  let id = 0;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const bx0 = xs[i] + (xs[i] === 0 ? W / 2 + 6 : 11), bx1 = xs[i + 1] - (xs[i + 1] === 0 ? W / 2 + 6 : 11);
    const bz0 = zs[j + 1] + 11, bz1 = zs[j] - 11;
    if (bx1 - bx0 < 12 || bz1 - bz0 < 12) continue;
    // split each block into lots
    const nx = Math.max(1, Math.round((bx1 - bx0) / 42)), nz = Math.max(1, Math.round((bz1 - bz0) / 48));
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const x0 = bx0 + ((bx1 - bx0) * a) / nx + 1.5, x1 = bx0 + ((bx1 - bx0) * (a + 1)) / nx - 1.5;
      const z0 = bz0 + ((bz1 - bz0) * b) / nz + 1.5, z1 = bz0 + ((bz1 - bz0) * (b + 1)) / nz - 1.5;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, half = Math.max(x1 - x0, z1 - z0) / 2;
      if (keepClear.some(([kx, kz, kr]) => Math.hypot(cx - kx, cz - kz) < kr + half * 0.6)) continue;
      if (segDist(cx, cz, GRATIOT) < half + 14) continue;
      if (cz > -340 && cz < -290) continue; // Grand Circus Park strip
      lot(x0, z0, x1, z1, cx, cz);
    }
  }
  function lot(x0: number, z0: number, x1: number, z1: number, cx: number, cz: number) {
    const downtown = cz > -460;
    const d = Math.hypot(cx, cz + 40);
    const tall = downtown ? Math.max(14, 150 * Math.exp(-d / 170) * r.range(0.5, 1.15)) : r.range(10, 26);
    const pal: Palette = downtown
      ? tall > 70 ? r.pick(['glass', 'concrete', 'sandstone', 'limestone'] as Palette[]) : r.pick(['brick', 'sandstone', 'limestone', 'storefront', 'concrete'] as Palette[])
      : r.pick(['brick', 'brick', 'storefront', 'limestone'] as Palette[]);
    const b: Building = { id: `det/${id++}`, kind: 'commercial', poly: rect(x0, z0, x1, z1), height: tall, minHeight: 0, palette: pal, gable: false, hasParts: false, isPart: false };
    buildings.push(b);
    // Art Deco style setback tiers on the tall ones
    if (tall > 60) {
      const ix = (x1 - x0) * 0.18, iz = (z1 - z0) * 0.18;
      buildings.push({ ...b, id: `det/${id++}`, poly: rect(x0 + ix, z0 + iz, x1 - ix, z1 - iz), minHeight: tall, height: tall * r.range(1.15, 1.35), isPart: true });
    }
  }
  // Eastern Market: low brick buildings with mural walls, and open sheds
  for (const [x, z, w, d] of [[290, -440, 40, 22], [380, -440, 44, 22], [430, -340, 22, 50], [255, -360, 24, 40]]) {
    buildings.push({ id: `det/${id++}`, kind: 'commercial', poly: rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2), height: r.range(8, 12), minHeight: 0, palette: 'brick', gable: false, hasParts: false, isPart: false });
    muralWall(x, z + d / 2 + 0.05, w * 0.8, 6, 'z+');
  }
  for (const [x, z] of [[340, -385], [360, -305]]) {
    buildings.push({ id: `det/${id++}`, kind: 'roof', poly: rect(x - 40, z - 9, x + 40, z + 9), height: 7, minHeight: 6.2, palette: 'concrete', gable: false, hasParts: false, isPart: false });
    for (let px = x - 38; px <= x + 38; px += 9.5) for (const pz of [z - 8, z + 8]) kit.column(px, pz, 6.2, 0.25, '#7b2e2a');
  }
  sign('Eastern Market', 345, 16, -345, 1);
  // Heidelberg St: small houses (stylized, not the real artworks)
  for (let x = 345; x < 575; x += 26) {
    if (Math.abs(x - 470) < 24) continue;
    const z = x % 52 < 26 ? -272 : -228;
    buildings.push({ id: `det/${id++}`, kind: 'house', poly: rect(x - 5, z - 6, x + 5, z + 6), height: 7.5, minHeight: 0, palette: 'siding', gable: true, hasParts: false, isPart: false });
  }
  sign('Heidelberg St', 450, 9, -250, 0.7);
  // Coleman A. Young Municipal Center, behind the Spirit pavilion
  buildings.push({ id: 'det/caymc', kind: 'government', poly: rect(34, 120, 90, 172), height: 30, minHeight: 0, palette: 'limestone', gable: false, hasParts: false, isPart: false });
  buildings.push({ id: 'det/caymc-t', kind: 'government', poly: rect(45, 125, 85, 150), height: 80, minHeight: 30, palette: 'concrete', gable: false, hasParts: false, isPart: true });
  sign('Coleman A. Young Municipal Center', 62, 90, 146, 0.7);
  // Pewabic: a small Tudor-ish studio block on Jefferson (stylized)
  buildings.push({ id: 'det/pewabic', kind: 'house', poly: rect(455, 120, 485, 140), height: 11, minHeight: 0, palette: 'brick', gable: true, hasParts: false, isPart: false });
  // Low buildings along E. Jefferson
  for (let x = 380; x < 600; x += 34) if (Math.abs(x - 440) > 30 && Math.abs(x - 470) > 30)
    buildings.push({ id: `det/${id++}`, kind: 'commercial', poly: rect(x - 12, 140, x + 12, 162), height: r.range(7, 14), minHeight: 0, palette: r.pick(['brick', 'storefront'] as Palette[]), gable: false, hasParts: false, isPart: false });

  addBuildings(buildings, kit.batch, world, { glow: 0.55 });

  function muralWall(x: number, z: number, w: number, h: number, _face: 'z+') {
    const cols = ['#7a4fd0', '#ff7a1a', '#1aa2a2', '#ffd23f', '#e0393e', '#2a6fdb', '#1aa260'];
    const n = 5;
    for (let k = 0; k < n; k++) kit.box({ x: x - w / 2 + (w / n) * (k + 0.5), z, w: w / n, d: 0.1, h: h * r.range(0.6, 1), y: 0.6, mat: r.pick(cols), solid: false, cast: false });
  }

  // ---------- Renaissance Center (towers: one ~221 m, four ~159 m, two ~103 m) ----------
  const rc = { x: 310, z: 198 };
  const towerMat = shinyMat('#5e7488', { metalness: 0.7, roughness: 0.22, flatShading: false });
  const tower = (x: number, z: number, rad: number, h: number) => {
    kit.geo(new THREE.CylinderGeometry(rad, rad, h, 24), towerMat, x, h / 2, z);
    kit.geo(new THREE.CylinderGeometry(rad * 1.02, rad * 1.02, 2, 24), '#3a4552', x, h - 1, z);
    world.addCircle(x, z, rad, h, 12);
  };
  tower(rc.x, rc.z, 19, 221);
  for (const [dx, dz] of [[-34, -26], [34, -26], [-34, 26], [34, 26]]) tower(rc.x + dx, rc.z + dz, 13, 159);
  tower(rc.x + 90, rc.z - 8, 12, 103); tower(rc.x + 118, rc.z + 14, 12, 103);
  mass(kit, rect(rc.x - 60, rc.z - 42, rc.x + 60, rc.z + 30), 0, 18, { wall: '#4f5b66', style: 'curtain', windowColor: '#2c3a48', glow: 0.5, roof: '#5a6470' });
  const rcSign = label('Renaissance Center', { scale: 1.6 });
  rcSign.position.set(rc.x, 235, rc.z);
  root.add(rcSign);

  // ---------- Detroit Institute of Arts (Midtown) ----------
  const dia = { x0: 60, x1: 150, z0: -905, z1: -830 };
  mass(kit, rect(dia.x0, dia.z0, dia.x1, dia.z1), 0, 18, { wall: '#ece6da', style: 'none', roof: '#8a8780', parapet: { h: 1, color: '#f6f2ea' } });
  for (let i = 0; i < 6; i++) kit.column(dia.x0 - 3, -878 + i * 4, 11, 0.55, '#f6f2ea', 1.2);
  kit.box({ x: dia.x0 - 3, z: -868, w: 3, d: 26, h: 2, y: 12.2, mat: '#f6f2ea', solid: false });
  kit.box({ x: dia.x0 - 6, z: -868, w: 9, d: 30, h: 1.2, mat: '#d8d0bf', cast: false });
  sign('Detroit Institute of Arts', 105, 28, -868, 1);

  // ---------- Campus Martius ----------
  kit.geo(new THREE.CylinderGeometry(6, 6.6, 1.2, 28), '#b8b0a2', 0, 0.6, -18);
  kit.geo(new THREE.CylinderGeometry(5.2, 5.2, 0.2, 28), shinyMat('#5aa6d6', { roughness: 0.15 }), 0, 1.25, -18, { cast: false });
  world.addCircle(0, -18, 6.6, 1.2, 14);
  // a tall column memorial (stylized: plinth, shaft, figure)
  kit.box({ x: 0, z: 16, w: 5, d: 5, h: 3.2, mat: '#a59d8e' });
  kit.geo(new THREE.CylinderGeometry(0.9, 1.1, 9, 10), '#a59d8e', 0, 7.7, 16);
  kit.geo(new THREE.CylinderGeometry(0.45, 0.7, 2.4, 8), shinyMat('#7a6a48', { metalness: 0.6, roughness: 0.4 }), 0, 13.4, 16);
  sign('Campus Martius', 0, 20, -18, 1);
  triggers.push({ zone: { x: 0, z: -18, r: 11 }, info: { key: 'cm', kicker: 'Downtown Detroit', title: info.campusMartius.title, body: info.campusMartius.body, accent: '#FFCB05' } });
  triggers.push({ zone: { x: 0, z: 34, r: 7 }, info: { key: 'welcome', kicker: 'Detroit Art Tour', title: info.welcome.title, body: `${info.welcome.body} ${info.scaleNote}`, accent: '#FFCB05' } });

  // ---------- pavilions ----------
  const checks = new Map<string, THREE.Sprite>();
  STOPS.forEach((s, i) => {
    const [x, z] = s.position;
    const p = buildPavilion(s);
    p.position.set(x, 0, z);
    p.rotation.y = ((s.facing ?? (Math.atan2(-x, -z) * 180) / Math.PI) * Math.PI) / 180;
    root.add(p);
    world.addCircle(x, z, 4.2, 7);
    const lb = label(s.title, { bg: '#fffdf5', fg: '#00274C', scale: 0.75, sub: `Stop ${i + 1} · ${s.artist}` });
    lb.position.set(x, 10, z);
    root.add(lb);
    const chk = label('✓ stamped', { bg: s.accent, fg: '#ffffff', scale: 0.6 });
    chk.position.set(x, 12.9, z);
    root.add(chk);
    checks.set(s.id, chk);
    // a light column so pavilions read from far away at dusk
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color: s.accent, transparent: true, opacity: 0.22, depthWrite: false, fog: false }));
    beam.position.set(x, 30, z);
    root.add(beam);
    animate.push((_dt, t) => { beam.visible = !state.stamps.has(s.id); (beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 2 + i) * 0.06; });
    triggers.push({ zone: { x, z, r: 9 }, stopId: s.id });
  });
  sign('Woodward Ave', -16, 6, -200, 0.7);
  sign('Gratiot Ave', 150, 6, -165, 0.7);
  sign('E. Jefferson Ave', 520, 6, 175, 0.7);
  sign('Midtown', 0, 30, -800, 1);

  // ---------- QLine (stylized streetcar, not the real livery) ----------
  for (const dx of [-0.72, 0.72]) kit.flat(QLINE_X + dx, -390, 0.12, 900, '#9aa0a6', 0.075);
  const station = (z: number, name: string) => {
    kit.box({ x: QLINE_X - 5.5, z, w: 4, d: 18, h: 0.35, mat: '#c9c3b6', cast: false });
    kit.box({ x: QLINE_X - 6.5, z, w: 3.6, d: 12, h: 0.25, y: 3.4, mat: '#00274C', solid: false });
    for (const dz of [-5, 5]) kit.column(QLINE_X - 7.8, z + dz, 3.4, 0.12, '#2d3640', 0, false);
    sign(name, QLINE_X - 6, 5.6, z, 0.55, 'QLine stop');
  };
  station(STATIONS.downtown, 'Campus Martius');
  station(STATIONS.midtown, 'Ferry St · DIA');
  const tram = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, flatShading: true })); m.position.set(x, y, z); m.castShadow = true; tram.add(m); return m; };
  add(new THREE.BoxGeometry(2.6, 3, 22), '#f1f1ec', 0, 1.9, 0);
  add(new THREE.BoxGeometry(2.64, 0.9, 21), '#2a4d7a', 0, 2.4, 0);
  add(new THREE.BoxGeometry(2.66, 0.35, 22), '#c8102e', 0, 0.75, 0);
  add(new THREE.BoxGeometry(1.4, 0.6, 5), '#9aa0a6', 0, 3.7, 0);
  for (const dz of [-11, 11]) add(new THREE.BoxGeometry(2.4, 2.4, 0.4), '#1f2a36', 0, 2.2, dz);
  tram.position.set(QLINE_X, 0, STATIONS.downtown);
  root.add(tram);
  let ride: { from: number; to: number; t: number } | null = null;
  const startRide = (from: number, to: number) => {
    if (ride) return;
    ride = { from, to, t: 0 };
    game.setCutscene(true);
    game.player.setVisible(false);
    tram.position.z = from;
  };
  animate.push((dt) => {
    if (!ride) return;
    ride.t = Math.min(1, ride.t + dt / 14);
    const k = ride.t * ride.t * (3 - 2 * ride.t);
    tram.position.z = ride.from + (ride.to - ride.from) * k;
    game.player.teleport(QLINE_X, tram.position.z);
    if (ride.t >= 1) {
      const to = ride.to;
      ride = null;
      game.player.teleport(QLINE_X - 5.5, to + 4);
      game.player.setVisible(true);
      game.setCutscene(false);
      game.toast(to === STATIONS.midtown ? 'Ferry St · DIA. The Detroit Industry pavilion is just across Woodward.' : 'Back at Campus Martius.');
    }
  });
  const qlineInfo = { key: 'qline', kicker: 'Transit', title: info.qline.title, body: info.qline.body, accent: '#2a4d7a' };
  triggers.push({ zone: { x1: QLINE_X - 9, x2: QLINE_X + 1, z1: STATIONS.downtown - 10, z2: STATIONS.downtown + 10 }, info: qlineInfo, prompt: 'Ride the QLine to Midtown (DIA)', action: () => startRide(STATIONS.downtown, STATIONS.midtown) });
  triggers.push({ zone: { x1: QLINE_X - 9, x2: QLINE_X + 1, z1: STATIONS.midtown - 10, z2: STATIONS.midtown + 10 }, info: qlineInfo, prompt: 'Ride the QLine back downtown', action: () => startRide(STATIONS.midtown, STATIONS.downtown) });

  // ---------- portal home ----------
  const portal = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.45, 10, 40), new THREE.MeshBasicMaterial({ color: '#FFCB05' }));
  portal.position.set(0, 4, 56);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshBasicMaterial({ color: '#00274C', side: THREE.DoubleSide }));
  disc.position.copy(portal.position);
  root.add(portal, disc);
  sign('Back to Ann Arbor', 0, 9.5, 56, 0.8);
  triggers.push({ zone: { x: 0, z: 56, r: 2.6 }, onEnter: () => game.travel('annarbor', 'umma') });
  animate.push((_dt, t) => portal.material.color.setHSL(0.13, 1, 0.5 + Math.sin(t * 3) * 0.12));

  // ---------- trees and lamps ----------
  const trees: { x: number; z: number; s: number; conifer: boolean }[] = [];
  for (let z = -940; z < 200; z += 18) for (const x of [-W / 2 - 4, W / 2 + 4]) {
    if (Math.abs(z) < CM_R + 16 || Math.abs(z - STATIONS.downtown) < 14 || Math.abs(z - STATIONS.midtown) < 14 || CROSS.some((c) => Math.abs(c.z - z) < 9)) continue;
    trees.push({ x, z, s: r.range(0.75, 1), conifer: false });
  }
  for (let a = 0; a < 18; a++) { const ang = (a / 18) * Math.PI * 2; trees.push({ x: Math.cos(ang) * (CM_R - 14), z: Math.sin(ang) * (CM_R - 14), s: 0.9, conifer: a % 6 === 0 }); }
  for (let i = 0; i < 30; i++) trees.push({ x: r.pick([-1, 1]) * r.range(22, 86), z: r.range(-328, -302), s: r.range(0.8, 1.2), conifer: false });
  addTrees(root, trees, world);
  const lamps: [number, number][] = [];
  for (const rd of roads) {
    if (rd.name === 'Campus Martius') continue;
    for (let i = 0; i < rd.pts.length - 1; i++) {
      const [ax, az] = rd.pts[i], [bx, bz] = rd.pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
      for (let s = 20; s < L; s += 38) for (const side of [-1, 1]) {
        const off = rd.width / 2 + 1.6;
        const x = ax + dx * s - dz * off * side, z = az + dz * s + dx * off * side;
        if (Math.hypot(x, z) < CM_R + 4 || keepClear.slice(3).some(([kx, kz]) => Math.hypot(x - kx, z - kz) < 9)) continue;
        lamps.push([x, z]);
      }
    }
  }
  addLamps(root, lamps, world, { glow: 1.4 });

  kit.flush();

  const district = (x: number, z: number) => {
    if (Math.hypot(x, z) < CM_R + 8) return 'Campus Martius';
    if (z > 190) return 'Riverfront · Hart Plaza';
    if (x > 380 && z < -200) return DISTRICTS['east-side'];
    if (x > 240 && z < -200) return DISTRICTS['eastern-market'];
    if (x > 230 && z > 60) return x < 400 ? 'Renaissance Center' : DISTRICTS.jefferson;
    if (z < -620) return DISTRICTS.midtown;
    return DISTRICTS.downtown;
  };

  return {
    id: 'detroit',
    root, world, triggers,
    place: 'Detroit · Campus Martius',
    hint: 'Follow the maize arrow to the next pavilion. Read the card and answer for a stamp.',
    mood: {
      sky: { top: '#3c3f78', horizon: '#f6a26b', bottom: '#5a4a5a' },
      fog: { color: '#d98b6e', near: 140, far: 900 },
      hemi: { sky: '#ffcfa8', ground: '#40384a', intensity: 1.35 },
      sun: { color: '#ffb478', intensity: 2.4, dir: [-0.75, 0.38, 0.35] },
      shadowRadius: 45,
    },
    spawns: { arrive: { x: 0, z: 36, yaw: 0 } },
    ground: (x, z) => ground.height(x, z),
    onEnter() { for (const [i, c] of checks) c.visible = state.stamps.has(i); },
    update(dt, t) { animate.forEach((f) => f(dt, t)); },
    placeAt: (x, z) => `Detroit · ${district(x, z)}`,
    guide(_x, z) {
      const next = STOPS.find((s) => !state.stamps.has(s.id));
      if (!next) return { label: 'Portal back to Ann Arbor', x: 0, z: 56 };
      const [sx, sz] = next.position;
      // far stops in Midtown: point at the QLine first
      if (sz < -600 && z > -560) return { label: `QLine to ${next.title}`, x: QLINE_X - 5, z: STATIONS.downtown };
      return { label: next.title, x: sx, z: sz };
    },
  };
}
