import * as THREE from 'three';
import './ui/styles.css';
import { state } from './core/state';
import { STOPS } from './content/stops';
import { Character } from './player/character';
import { Controller } from './player/controller';
import { FollowCamera } from './player/camera';
import { Input } from './player/input';
import { makeSky } from './world/sky';
import { createAnnArbor } from './scenes/annArbor';
import { createDetroit } from './scenes/detroit';
import { createUmmaLobby } from './scenes/ummaLobby';
import { inZone, type GameApi, type GameScene, type SceneId, type Trigger } from './scenes/types';
import { hud } from './ui/hud';
import { TourCard } from './ui/card';
import { Passport } from './ui/passport';
import { titleScreen } from './ui/title';
import { setupTouch } from './ui/touch';
import { transition } from './ui/transition';
import { $ } from './ui/dom';

const touch = matchMedia('(pointer: coarse)').matches;
const canvas = $<HTMLCanvasElement>('c');

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1400);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? 70 : 60; // portrait phones need a wider view
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- lights (shared, re-parented on scene switch) ----------
const hemi = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
const sunDir = new THREE.Vector3();

// ---------- player ----------
const input = new Input(canvas);
const ctl = new Controller();
const character = new Character(state.look);
const follow = new FollowCamera(camera);

// ---------- game ----------
let cur!: GameScene;
const scenes = new Map<SceneId, GameScene>();
const inside = new Set<Trigger>();
let cutscene = false;
let busy = false;

const game: GameApi = {
  travel(to, spawn) { void travel(to, spawn); },
  toast: (m, ms) => hud.toast(m, ms),
  setCutscene(on) { cutscene = on; },
  player: {
    get x() { return ctl.x; }, get z() { return ctl.z; }, get yaw() { return follow.yaw; },
    teleport(x, z, yaw) { ctl.teleport(x, z); if (yaw !== undefined) follow.yaw = yaw; },
    setVisible(on) { character.root.visible = on; },
  },
};

const card = new TourCard(
  (s) => {
    state.addStamp(s.id);
    refreshStamps();
    cur.onEnter?.();
    if (STOPS.every((x) => state.stamps.has(x.id))) setTimeout(() => passport.open(true), 900);
  },
  (id) => state.stamps.has(id),
  () => { dismissed = card.stop?.id ?? card.infoKey; card.hide(); },
);
/** Stop whose card the player closed; it stays closed until they leave its zone. */
let dismissed: string | null = null;

const passport = new Passport(STOPS, (id) => state.stamps.has(id), () => { state.resetStamps(); refreshStamps(); cur.onEnter?.(); }, () => canvas.focus());
$('stamps').addEventListener('click', () => passport.open());

function refreshStamps() { hud.stamps(STOPS.filter((s) => state.stamps.has(s.id)).length, STOPS.length); }

const pending = new Map<SceneId, Promise<GameScene>>();
function get(id: SceneId): Promise<GameScene> {
  let p = pending.get(id);
  if (!p) {
    const make = async (): Promise<GameScene> => {
      switch (id) {
        case 'annarbor': return createAnnArbor(game, (m) => ($('loading').textContent = m));
        case 'detroit': return createDetroit(game);
        case 'lobby': return createUmmaLobby(game);
        default: throw new Error(`unknown scene ${id}`);
      }
    };
    p = make().then((s) => { scenes.set(id, s); renderer.compile(s.root, camera); return s; });
    pending.set(id, p);
  }
  return p;
}

function enter(s: GameScene, spawnName: string) {
  cur = s;
  const sp = s.spawns[spawnName] ?? Object.values(s.spawns)[0];
  const m = s.mood;
  s.root.add(hemi, sun, sun.target, character.root);
  if (!s.root.getObjectByName('sky')) s.root.add(makeSky(m.sky.top, m.sky.horizon, m.sky.bottom));
  s.root.fog = new THREE.Fog(m.fog.color, m.fog.near, m.fog.far);
  hemi.color.set(m.hemi.sky); hemi.groundColor.set(m.hemi.ground); hemi.intensity = m.hemi.intensity;
  sun.color.set(m.sun.color); sun.intensity = m.sun.intensity;
  sunDir.set(...m.sun.dir).normalize();
  const R = m.shadowRadius ?? 40;
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 400 });
  sun.shadow.camera.updateProjectionMatrix();
  ctl.teleport(sp.x, sp.z, sp.yaw + Math.PI);
  ctl.y = s.ground?.(sp.x, sp.z) ?? 0;
  follow.snap(sp.x, ctl.y, sp.z, sp.yaw);
  inside.clear();
  card.hide();
  character.root.visible = true;
  cutscene = false;
  dismissed = null;
  hud.place(s.place);
  hud.hint(s.hint);
  hud.prompt(null);
  s.onEnter?.();
}

async function travel(to: SceneId, spawn: string) {
  if (busy) return;
  busy = true;
  input.enabled = false;
  input.release();
  const from = cur.id;
  const text = to === 'detroit' ? 'Heading east to Detroit…'
    : to === 'lobby' ? 'UMMA · Alumni Memorial Hall'
    : from === 'lobby' ? 'Back out onto State Street' : 'Heading back to Ann Arbor…';
  const drive = to === 'detroit' ? 'east' as const : to === 'annarbor' && from === 'detroit' ? 'west' as const : undefined;
  await transition(text, async () => enter(await get(to), spawn), { drive, quick: !drive });
  input.enabled = true;
  busy = false;
}

input.onInteract(() => {
  if (passport.isOpen || cutscene) return;
  if (card.next()) return;
  const t = [...inside].find((t) => t.action);
  if (t) { t.action!(); return; }
  const st = [...inside].find((t) => t.stopId);
  if (st) {
    if (card.open) { dismissed = st.stopId!; card.hide(); }
    else { dismissed = null; openStop(st.stopId!); }
  }
});
input.onAnswer((i) => { if (card.open) card.answer(i); });

function openStop(id: string) {
  const i = STOPS.findIndex((s) => s.id === id);
  if (i >= 0) card.show(STOPS[i], i);
}

function updateTriggers() {
  let prompt: string | null = null;
  let stopHere: string | null = null;
  let infoHere: Trigger['info'] | null = null;
  for (const t of cur.triggers) {
    const isIn = inZone(t.zone, ctl.x, ctl.z);
    const was = inside.has(t);
    if (isIn && !was) { inside.add(t); t.onEnter?.(); if (busy) return; }
    else if (!isIn && was) { inside.delete(t); if (dismissed && (t.stopId === dismissed || t.info?.key === dismissed)) dismissed = null; }
    if (!isIn) continue;
    if (t.prompt) prompt = t.prompt;
    if (t.stopId) stopHere = t.stopId;
    if (t.info) infoHere = t.info;
  }
  if (stopHere) { if (stopHere !== dismissed) openStop(stopHere); }
  else if (infoHere) { if (infoHere.key !== dismissed && card.infoKey !== infoHere.key) card.showInfo(infoHere.key, infoHere.kicker, infoHere.title, infoHere.body, infoHere.accent); }
  else if (card.open) card.hide();
  if (stopHere && !prompt) prompt = card.open ? 'Close card' : 'Open tour card';
  hud.prompt(cutscene ? null : prompt);
  const p = cur.placeAt?.(ctl.x, ctl.z);
  hud.place(p ?? cur.place);
  const g = cur.guide?.(ctl.x, ctl.z);
  if (g) {
    const dx = g.x - ctl.x, dz = g.z - ctl.z;
    // bearing relative to the camera's forward direction (-sin yaw, -cos yaw)
    const ang = Math.atan2(dx, dz) - Math.atan2(-Math.sin(follow.yaw), -Math.cos(follow.yaw));
    hud.guide({ label: g.label, angle: -ang, dist: Math.hypot(dx, dz) });
  } else hud.guide(null);
}

// ---------- loop ----------
let last = performance.now();
let t = 0;
let frames = 0, fpsTime = 0;
function frame(now = performance.now()) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  t += dt;
  const [lx, ly] = input.consumeLook();
  follow.rotate(lx, ly);
  if (!cutscene) ctl.update(dt, input.move, input.run, follow.yaw, cur.world, cur.ground?.bind(cur));
  cur.update?.(dt, t);
  character.root.position.set(ctl.x, ctl.y, ctl.z);
  character.root.rotation.y = ctl.facing;
  character.animate(dt, ctl.speed);
  follow.update(dt, ctl.x, ctl.y, ctl.z, cur.world, cur.ceiling);
  // shadow camera follows the player, snapped to texels so edges don't shimmer
  const R = (sun.shadow.camera.right - sun.shadow.camera.left) / 2;
  const texel = (2 * R) / sun.shadow.mapSize.x;
  const fx = Math.round(ctl.x / texel) * texel, fz = Math.round(ctl.z / texel) * texel;
  sun.target.position.set(fx, 0, fz);
  sun.position.set(fx + sunDir.x * 150, sunDir.y * 150, fz + sunDir.z * 150);
  if (input.enabled && !busy) updateTriggers();
  renderer.render(cur.root, camera);
  adaptResolution(dt);
  requestAnimationFrame(frame);
}

/** Drop pixel ratio if a phone can't hold ~55 fps; never below 1. */
function adaptResolution(dt: number) {
  frames++; fpsTime += dt;
  if (fpsTime < 2) return;
  const fps = frames / fpsTime;
  frames = 0; fpsTime = 0;
  if (fps < 50 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); resize(); }
}

// ---------- boot ----------
async function boot() {
  if (touch) setupTouch(input);
  refreshStamps();
  const title = titleScreen(touch, (l) => character.setLook(l));
  // build the starting scene behind the title so Play is instant
  await new Promise((r) => setTimeout(r, 0));
  enter(await get('annarbor'), 'start');
  requestAnimationFrame(frame);
  title.ready();
  await title.played;
  hud.show(true);
  input.enabled = true;
  canvas.focus();
  // warm Detroit in the background so the trip is instant
  setTimeout(() => { void get('lobby'); void get('detroit'); }, 1500);
}
boot().catch((e) => {
  console.error(e);
  $('loading').textContent = `Couldn't load the world: ${e instanceof Error ? e.message : e}`;
});

declare global { interface Window { __game?: unknown } }
window.__game = { game, travel, get info() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pixelRatio }; }, get state() { return { scene: cur.id, x: ctl.x, z: ctl.z, stamps: [...state.stamps] }; }, openStop, card, teleport: (x: number, z: number) => ctl.teleport(x, z) };

// ---------- smoke-test hooks (scripts/smoke.mjs) ----------
type SmokeStep = { name: string; interact?: boolean; wait?: number; travel?: [SceneId, string]; at?: [number, number, number?]; answer?: boolean; passport?: boolean };
declare global { interface Window { __smokeSteps?: () => SmokeStep[]; __smokeRun?: (s: SmokeStep) => void } }
const towards = ([x, z]: [number, number], d: number): [number, number] => { const l = Math.hypot(x, z) || 1; return [x - (x / l) * d, z - (z / l) * d]; };
window.__smokeSteps = () => [
  { name: 'union-front', at: [-50, -36, Math.PI / 2 + 0.35], wait: 1500 },
  { name: 'umma-front', at: [-12, -70, -Math.PI / 2 - 0.25], wait: 1500 },
  { name: 'diag', at: [168, -224, 0.2], wait: 1500 },
  { name: 'angell', at: [-15, -214, -Math.PI / 2 - 0.4], wait: 1500 },
  { name: 'lobby', travel: ['lobby', 'entry'], wait: 2500 },
  { name: 'lobby-portal', at: [0, -11, 0.25], wait: 1200 },
  { name: 'detroit', travel: ['detroit', 'arrive'], wait: 4500 },
  { name: 'qline', at: [-12, -78, 0.6], wait: 1200 },
  { name: 'riding', interact: true, wait: 7000 },
  { name: 'arrived-midtown', wait: 9000 },
  ...STOPS.map((s) => ({ name: `stop-${s.id}`, at: towards(s.position, 6), answer: true, wait: 1400 })),
  { name: 'passport', passport: true, wait: 1500 },
];
window.__smokeRun = (s) => {
  if (s.travel) void travel(...s.travel);
  if (s.at) { ctl.teleport(s.at[0], s.at[1]); if (s.at[2] !== undefined) follow.yaw = s.at[2]; }
  if (s.answer) setTimeout(() => { const st = card.stop; if (st) st.quizzes.forEach((q) => { card.answer(q.correct); card.next(); }); }, 300);
  if (s.passport) { if (!passport.isOpen) passport.open(); }
  if (s.interact) input.interact();
};
