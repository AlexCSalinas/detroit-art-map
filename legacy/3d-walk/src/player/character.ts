import * as THREE from 'three';
import type { Look } from '../core/state';

/** Low-poly walker: capsule body, swinging legs and arms, optional cap and backpack. */
export class Character {
  readonly root = new THREE.Group();
  private body = new THREE.MeshLambertMaterial({ flatShading: true });
  private accent = new THREE.MeshLambertMaterial({ flatShading: true });
  private skin = new THREE.MeshLambertMaterial({ flatShading: true });
  private pants = new THREE.MeshLambertMaterial({ color: '#2c3440', flatShading: true });
  private legL: THREE.Object3D; private legR: THREE.Object3D;
  private armL: THREE.Object3D; private armR: THREE.Object3D;
  private torso: THREE.Object3D;
  private cap: THREE.Object3D; private pack: THREE.Object3D;
  private phase = 0;

  constructor(look: Look) {
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const limb = (x: number, y: number, len: number, r: number, mat: THREE.Material) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      add(pivot, new THREE.CapsuleGeometry(r, len, 2, 6), mat, 0, -len / 2 - r * 0.5, 0);
      this.root.add(pivot);
      return pivot;
    };
    this.legL = limb(-0.17, 0.85, 0.55, 0.13, this.pants);
    this.legR = limb(0.17, 0.85, 0.55, 0.13, this.pants);
    this.torso = add(this.root, new THREE.CapsuleGeometry(0.33, 0.55, 3, 10), this.body, 0, 1.25, 0);
    this.armL = limb(-0.44, 1.5, 0.5, 0.09, this.body);
    this.armR = limb(0.44, 1.5, 0.5, 0.09, this.body);
    const head = add(this.root, new THREE.IcosahedronGeometry(0.3, 1), this.skin, 0, 1.98, 0);
    const capG = new THREE.Group();
    add(capG, new THREE.SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), this.accent, 0, 0, 0);
    const brim = add(capG, new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10, 1, false, 0, Math.PI), this.accent, 0, 0.01, 0.18);
    brim.scale.set(1.3, 1, 1.6);
    brim.rotation.y = -Math.PI / 2;
    capG.position.set(0, 2.06, 0);
    head.parent!.add(capG);
    this.cap = capG;
    const pack = new THREE.Group();
    add(pack, new THREE.BoxGeometry(0.5, 0.6, 0.24), this.accent, 0, 0, 0);
    add(pack, new THREE.BoxGeometry(0.38, 0.22, 0.08), this.accent, 0, -0.12, -0.15);
    pack.position.set(0, 1.32, -0.36);
    this.root.add(pack);
    this.pack = pack;
    this.setLook(look);
  }

  setLook(l: Look) {
    this.body.color.set(l.body);
    this.accent.color.set(l.accent);
    this.skin.color.set(l.skin);
    this.cap.visible = l.accessory !== 'backpack';
    this.pack.visible = l.accessory !== 'cap';
  }

  /** speed in m/s drives the gait cycle. */
  animate(dt: number, speed: number) {
    const moving = speed > 0.2;
    this.phase += dt * (moving ? 2.2 + speed * 0.9 : 0);
    const swing = moving ? Math.sin(this.phase) * Math.min(0.9, 0.25 + speed * 0.06) : 0;
    const ease = 1 - Math.exp(-dt * 14);
    const lerp = (o: THREE.Object3D, v: number) => (o.rotation.x += (v - o.rotation.x) * ease);
    lerp(this.legL, swing); lerp(this.legR, -swing);
    lerp(this.armL, -swing * 0.8); lerp(this.armR, swing * 0.8);
    this.torso.position.y = 1.25 + (moving ? Math.abs(Math.cos(this.phase)) * 0.06 : 0);
  }
}
