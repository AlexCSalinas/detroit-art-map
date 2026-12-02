import * as THREE from 'three';
import { flatMat, rng } from '../core/materials';
import { label } from '../core/labels';
import { CollisionWorld } from '../world/collision';
import { Kit } from '../world/kit';
import type { GameApi, GameScene, Trigger } from './types';

/**
 * A small interior: the Alumni Memorial Hall lobby, stylized. The far wall holds a framed,
 * glowing doorway to Detroit; the bronze doors behind you lead back out to State Street.
 * Room spans x ∈ [-12, 12], z ∈ [-18, 4]; you enter at z ≈ 2 facing north (-z).
 */
export function createUmmaLobby(game: GameApi): GameScene {
  const root = new THREE.Scene();
  const world = new CollisionWorld();
  const kit = new Kit(root, world);
  const triggers: Trigger[] = [];
  const r = rng(3);
  const W = 12, N = -18, S = 4, H = 9;
  world.bounds = { minX: -W + 0.5, maxX: W - 0.5, minZ: N + 0.5, maxZ: S - 0.5 };

  // marble floor in two tones
  for (let x = -W; x < W; x += 2) for (let z = N; z < S; z += 2)
    kit.flat(x + 1, z + 1, 2, 2, ((x + z) / 2) % 2 === 0 ? '#eee8dc' : '#d9cfbd', 0.02);
  kit.flat(0, -7, 6, 20, '#8c2f2f', 0.035); // runner toward the portal

  const wall = '#efe6d2', trim = '#f8f4ea';
  kit.box({ x: 0, z: N - 0.5, w: 2 * W + 2, d: 1, h: H, mat: wall });
  kit.box({ x: -W - 0.5, z: (N + S) / 2, w: 1, d: S - N, h: H, mat: wall });
  kit.box({ x: W + 0.5, z: (N + S) / 2, w: 1, d: S - N, h: H, mat: wall });
  kit.box({ x: -7.5, z: S + 0.5, w: 9, d: 1, h: H, mat: wall });
  kit.box({ x: 7.5, z: S + 0.5, w: 9, d: 1, h: H, mat: wall });
  kit.box({ x: 0, z: S + 0.5, w: 6, d: 1, h: H - 6, y: 6, mat: wall });
  // ceiling with a skylight well (no shadows, the room is lit from above)
  for (const [x, w] of [[-8.5, 7], [8.5, 7]] as const) kit.box({ x, z: (N + S) / 2, w, d: S - N, h: 0.6, y: H, mat: trim, solid: false, cast: false });
  kit.box({ x: 0, z: N + 3, w: 10, d: 6, h: 0.6, y: H, mat: trim, solid: false, cast: false });
  kit.box({ x: 0, z: S - 3, w: 10, d: 6, h: 0.6, y: H, mat: trim, solid: false, cast: false });
  kit.box({ x: 0, z: -7, w: 10, d: 10, h: 0.1, y: H + 1.5, mat: flatMat('#cfe8f5', { emissive: '#cfe8f5', emissiveIntensity: 0.6 }), solid: false, cast: false });
  // cornice and columns down both sides
  for (const side of [-1, 1]) {
    kit.box({ x: side * (W - 0.3), z: (N + S) / 2, w: 0.6, d: S - N, h: 0.6, y: H - 0.8, mat: trim, solid: false });
    for (let z = N + 3; z < S - 1; z += 5) kit.column(side * (W - 2.2), z, H - 0.8, 0.45, trim);
  }
  // abstract framed canvases on the side walls (colour fields, no reproductions)
  const palettes = [['#c8742c', '#3f6c8f'], ['#e0393e', '#ffd23f'], ['#2a8c8c', '#e8dcc4'], ['#7a4fd0', '#ff7a1a'], ['#00274C', '#FFCB05'], ['#4f7f5a', '#e2c48d']];
  let k = 0;
  for (const side of [-1, 1]) for (let z = N + 5.5; z < S - 2; z += 5) {
    const [a, b] = palettes[k++ % palettes.length];
    const x = side * (W - 0.05);
    const w = 2.2 + r.next() * 1.2, h = 1.6 + r.next() * 1;
    kit.box({ x, z, w: 0.12, d: w + 0.3, h: h + 0.3, y: 2.6, mat: '#3b2a1e', solid: false, cast: false });
    kit.box({ x: x - side * 0.04, z: z - w / 4, w: 0.12, d: w / 2, h, y: 2.75, mat: a, solid: false, cast: false });
    kit.box({ x: x - side * 0.04, z: z + w / 4, w: 0.12, d: w / 2, h, y: 2.75, mat: b, solid: false, cast: false });
  }
  // a bench in the middle
  kit.box({ x: 0, z: -2, w: 3.6, d: 0.9, h: 0.5, mat: '#6b4a2b' });

  // The Detroit doorway: deep maize frame, animated glow, sign above.
  const portalZ = N + 0.05;
  kit.box({ x: -2.6, z: portalZ + 0.4, w: 0.8, d: 0.8, h: 6.2, mat: '#FFCB05', solid: false });
  kit.box({ x: 2.6, z: portalZ + 0.4, w: 0.8, d: 0.8, h: 6.2, mat: '#FFCB05', solid: false });
  kit.box({ x: 0, z: portalZ + 0.4, w: 6, d: 0.8, h: 0.8, y: 6.2, mat: '#FFCB05', solid: false });
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float t; varying vec2 vUv;
      void main(){
        vec2 p = vUv - vec2(.5, .35);
        float r = length(p * vec2(1., .7));
        float a = atan(p.y, p.x);
        float swirl = .5 + .5 * sin(a * 3. - r * 18. + t * 2.5);
        vec3 dusk = mix(vec3(.98,.62,.36), vec3(.42,.36,.62), smoothstep(.0, .6, vUv.y));
        vec3 c = mix(dusk, vec3(1., .8, .02), swirl * smoothstep(.55, .0, r) * .6);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 6.2), glowMat);
  portal.position.set(0, 3.1, portalZ + 0.2);
  root.add(portal);
  const sign = label('Detroit →', { scale: 1.1, sub: 'Heading east on I-94' });
  sign.position.set(0, 7.9, portalZ + 1);
  root.add(sign);
  const glow = new THREE.PointLight('#ffb36b', 25, 18, 1.6);
  glow.position.set(0, 3, portalZ + 2);
  root.add(glow);
  triggers.push({ zone: { x1: -2.1, x2: 2.1, z1: N - 1, z2: N + 1.4 }, onEnter: () => game.travel('detroit', 'arrive') });

  // Placard
  const placard = label('UMMA · Alumni Memorial Hall', { bg: '#fffdf5', fg: '#00274C', scale: 0.4, sub: 'Step through the glowing doorway to visit Detroit' });
  placard.position.set(-6.5, 3.4, -12);
  root.add(placard);

  // Bronze doors back to State St
  kit.box({ x: 0, z: S + 0.1, w: 4.6, d: 0.2, h: 5.6, mat: '#6b5432', solid: false });
  const exit = label('Exit to State St', { scale: 0.6 });
  exit.position.set(0, 6.6, S - 0.3);
  root.add(exit);
  triggers.push({ zone: { x1: -2.4, x2: 2.4, z1: S - 1.2, z2: S + 1 }, onEnter: () => game.travel('annarbor', 'umma') });

  kit.flush();

  return {
    id: 'lobby',
    root, world, triggers,
    place: 'UMMA · Alumni Memorial Hall',
    hint: 'Walk through the glowing doorway at the far end to head to Detroit.',
    mood: {
      sky: { top: '#efe6d2', horizon: '#efe6d2', bottom: '#efe6d2' },
      fog: { color: '#efe6d2', near: 200, far: 400 },
      hemi: { sky: '#fff4e0', ground: '#b8a888', intensity: 2.2 },
      sun: { color: '#fff2d8', intensity: 1.4, dir: [0.15, 1, 0.25] },
      shadowRadius: 18,
    },
    ceiling: H - 0.3,
    spawns: { entry: { x: 0, z: -1, yaw: 0 }, back: { x: 0, z: -13, yaw: Math.PI } },
    update(_dt, t) { glowMat.uniforms.t.value = t; glow.intensity = 22 + Math.sin(t * 2) * 4; },
  };
}
