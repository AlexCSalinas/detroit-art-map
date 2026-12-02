import * as THREE from 'three';
import { flatMat, shinyMat, rng } from '../core/materials';
import type { Stop } from '../content/stops';

/**
 * Abstract pavilions, one design per `pavilion` style. These are evocations of each artwork's
 * medium or idea, deliberately not reproductions of the works themselves.
 */
export function buildPavilion(s: Stop): THREE.Group {
  const g = new THREE.Group();
  const r = rng(s.id.length * 977 + s.id.charCodeAt(0));
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // plinth + accent ring shared by all styles
  add(new THREE.CylinderGeometry(6, 6.4, 0.6, 8), flatMat('#e8e0d0'), 0, 0.3, 0);
  const ring = add(new THREE.TorusGeometry(6.2, 0.15, 6, 40), new THREE.MeshBasicMaterial({ color: s.accent }), 0, 0.65, 0);
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = false;

  switch (s.pavilion) {
    case 'panels': // fresco: tall plaster panels in warm earth and blue, arranged like a courtyard
      ['#c8742c', '#3f6c8f', '#e2c48d', '#8f4a2a'].forEach((c, j) => {
        const p = add(new THREE.BoxGeometry(3, 5.4, 0.35), flatMat(c), (j - 1.5) * 3.1, 3.3, -1.6 + Math.abs(j - 1.5) * 0.9);
        p.rotation.y = (1.5 - j) * 0.32;
      });
      add(new THREE.BoxGeometry(13, 0.4, 4.6), flatMat('#efe6d2'), 0, 6.2, -0.8);
      break;
    case 'dots': // painted dots and assembled found shapes
      for (let k = 0; k < 18; k++) {
        const geo = k % 3 === 0 ? new THREE.BoxGeometry(1, 1, 1) : k % 3 === 1 ? new THREE.SphereGeometry(0.6, 8, 6) : new THREE.ConeGeometry(0.5, 1.1, 6);
        const m = add(geo, flatMat(r.pick(['#e0393e', '#ffd23f', '#2a6fdb', '#ffffff', '#1aa260', '#ff7a1a'])), r.range(-3, 3), r.range(1, 4.5), r.range(-2, 2));
        m.rotation.set(r.next() * 3, r.next() * 3, 0);
      }
      add(new THREE.BoxGeometry(0.25, 5.5, 0.25), flatMat('#ffffff'), -3.6, 3.3, 1.8);
      add(new THREE.SphereGeometry(1, 12, 8), flatMat('#e0393e'), -3.6, 6.3, 1.8);
      break;
    case 'kiln': // a bottle kiln and a wall of glazed tiles with iridescent sheen
      add(new THREE.CylinderGeometry(1.5, 2.1, 3.8, 12), flatMat('#9b4a32'), -2.4, 2.5, -0.5);
      add(new THREE.ConeGeometry(1.5, 1.8, 12), flatMat('#7e3a28'), -2.4, 5.3, -0.5);
      for (let row = 0; row < 4; row++) for (let c = 0; c < 4; c++)
        add(new THREE.BoxGeometry(0.95, 0.95, 0.2), shinyMat(r.pick(['#2a8c8c', '#1f5f8b', '#c9a227', '#3fa7a0', '#6b3f8f']), { metalness: 0.7, roughness: 0.2 }), 0.6 + c * 1.05, 1.4 + row * 1.05, -1.2);
      break;
    case 'sphere': // a raised golden orb on a green bronze plinth
      add(new THREE.BoxGeometry(2.6, 4.5, 2.6), flatMat('#4f7f5a'), 0, 2.85, 0);
      add(new THREE.SphereGeometry(1.1, 20, 14), shinyMat('#e0b23c', { metalness: 0.85, roughness: 0.25, flatShading: false }), 0, 6.3, 0);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const ray = add(new THREE.BoxGeometry(0.12, 1.1, 0.12), shinyMat('#e0b23c', { metalness: 0.85, roughness: 0.3 }), Math.cos(a) * 1.7, 6.3 + Math.sin(a) * 1.7, 0);
        ray.rotation.z = a - Math.PI / 2;
      }
      break;
    case 'wall': // a warehouse wall with vertical colour bands, a nod to mural-covered market sheds
      add(new THREE.BoxGeometry(9, 5.4, 0.8), flatMat('#8a4535'), 0, 3.3, -1.6);
      ['#7a4fd0', '#ff7a1a', '#1aa2a2', '#ffd23f', '#e0393e', '#2a6fdb'].forEach((c, j) => add(new THREE.BoxGeometry(1.25, 4.6, 0.1), flatMat(c), -3.4 + j * 1.36, 3.3, -1.15));
      add(new THREE.BoxGeometry(9.6, 0.35, 1.4), flatMat('#5b2e24'), 0, 6.15, -1.5);
      break;
  }
  return g;
}
