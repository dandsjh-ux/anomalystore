// A customer: a billboard sprite that walks in, holds up a note, reacts and walks out.
// Two sprites share one spot: the one the player sees (layer 1, disguise) and the one the CCTV
// camera sees (layer 2, true form). Sprite sheets: assets/chars/<id>[_x]_<front|q|side|back>.webp
import * as THREE from 'three';
import { LAYER_MAIN, LAYER_CCTV } from './store.js';

const VIEWS = ['front', 'q', 'side', 'back'];
export const SPAWN = new THREE.Vector3(-3.2, 0, -12.4);
export const TURN = new THREE.Vector3(0, 0, -12.4);
export const SPOT = new THREE.Vector3(0, 0, 0.3);
export const EXIT = new THREE.Vector3(3.2, 0, -12.4);

export class SpriteBank {
  constructor(manifest) {
    this.manifest = manifest;
    this.tex = new Map();
    this.loader = new THREE.TextureLoader();
  }
  load(ids, onProgress) {
    const jobs = [];
    for (const id of ids) for (const x of ['', '_x']) for (const v of VIEWS) {
      const name = id + x + '_' + v;
      jobs.push(new Promise(ok => this.loader.load('assets/chars/' + name + '.webp', t => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        this.tex.set(name, t); onProgress && onProgress(); ok();
      }, undefined, () => { onProgress && onProgress(); ok(); })));
    }
    return Promise.all(jobs);
  }
  get(id, anomaly, view) {
    const name = id + (anomaly ? '_x' : '') + '_' + view;
    const [w, h] = this.manifest[name] || [1, 1];
    return { tex: this.tex.get(name), aspect: w / h };
  }
}

function noteTexture(word) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 330;
  const g = c.getContext('2d');
  g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 512, 330);
  g.strokeStyle = 'rgba(80,140,220,0.28)'; g.lineWidth = 3;
  for (let y = 70; y < 330; y += 52) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  g.strokeStyle = 'rgba(230,80,80,0.35)'; g.beginPath(); g.moveTo(58, 0); g.lineTo(58, 330); g.stroke();
  g.fillStyle = '#23262b';
  let size = 190;
  g.font = `700 ${size}px Andika, "Comic Sans MS", sans-serif`;
  while (g.measureText(word).width > 420 && size > 80) { size -= 10; g.font = `700 ${size}px Andika, "Comic Sans MS", sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(word, 280, 175);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

export class Customer {
  constructor(world, def, { anomaly, word }) {
    this.world = world; this.def = def; this.anomaly = anomaly; this.word = word;
    this.revealed = false; this.flash = 0;
    this.group = new THREE.Group();
    this.group.position.copy(SPAWN);
    world.scene.add(this.group);
    // player-view sprite
    this.mainMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
    this.main = new THREE.Mesh(plane, this.mainMat);
    this.main.layers.set(LAYER_MAIN);
    this.mainPivot = new THREE.Group(); this.mainPivot.add(this.main); this.group.add(this.mainPivot);
    // cctv-view sprite (true form)
    this.camMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
    this.cam = new THREE.Mesh(plane, this.camMat);
    this.cam.layers.set(LAYER_CCTV);
    this.camPivot = new THREE.Group(); this.camPivot.add(this.cam); this.group.add(this.camPivot);
    // note + paws
    this.noteGroup = new THREE.Group();
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.322), new THREE.MeshBasicMaterial({ map: noteTexture(word.w) }));
    note.rotation.z = (Math.random() - 0.5) * 0.08;
    this.noteGroup.add(note);
    for (const sx of [-1, 1]) {
      const paw = new THREE.Mesh(new THREE.CircleGeometry(0.055, 20), new THREE.MeshBasicMaterial({ color: def.paw }));
      paw.position.set(sx * 0.25, -0.06, 0.004); this.noteGroup.add(paw);
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.028, 16), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.12 }));
      pad.position.set(sx * 0.25, -0.07, 0.006); this.noteGroup.add(pad);
    }
    this.noteGroup.position.set(0, 0.86, 0.25);
    this.noteGroup.visible = false;
    this.noteMats = this.noteGroup.children.map(m => ({ mat: m.material, base: m.material.color.clone() }));
    this.group.add(this.noteGroup);
    this.noteLift = 0;
    // carried item
    this.item = null;
    // movement
    this.path = [TURN.clone(), SPOT.clone()];
    this.speed = 3.3;
    this.state = 'in';
    this.walkT = 0; this.bounce = 0; this.shake = 0; this.wobble = 0; this.spin = 0;
    this.view = 'side'; this.dir = 1;
    this.tint = 1;
    this.camAnomalyShown = anomaly; // cctv may flicker between forms on hard nights
    this.setView('side', 1);
  }

  _apply(mat, mesh, anomaly, view, flip) {
    const { tex, aspect } = this.world.sprites.get(this.def.id, anomaly, view);
    if (mat.map !== tex) { mat.map = tex; mat.needsUpdate = true; }
    const h = this.def.h * (anomaly ? 1.1 : 1);
    mesh.scale.set(h * aspect * (flip ? -1 : 1), h, 1);
  }
  // dir: screen direction of travel for side views (+1 = to the right)
  setView(view, dir = this.dir) {
    this.view = view; this.dir = dir;
    // normal side/q views face left in the art, monster side views face right
    const flipFor = (anomaly) => {
      if (view === 'side') return anomaly ? dir < 0 : dir > 0;
      if (view === 'q') return dir > 0;
      return false;
    };
    const mainAnom = this.revealed || this.flash > 0;
    this._apply(this.mainMat, this.main, mainAnom, view, flipFor(mainAnom));
    const camAnom = this.revealed || (this.anomaly && this.camAnomalyShown);
    this._apply(this.camMat, this.cam, camAnom, view, flipFor(camAnom));
  }
  refresh() { this.setView(this.view, this.dir); }

  reveal() { this.revealed = true; this.refresh(); }
  tell(sec = 0.14) { this.flash = sec; this.refresh(); }

  leave(fast = false) {
    this.state = 'out';
    this.noteGroup.visible = false;
    this.path = [TURN.clone(), EXIT.clone()];
    this.speed = fast ? 6.5 : 3.6;
  }
  holdItem(mesh) {
    this.item = mesh;
    mesh.position.set(0, this.def.h * 0.45, 0.22);
    this.group.add(mesh);
  }

  update(dt, t, camera, cctvCam) {
    if (this.flash > 0) { this.flash -= dt; if (this.flash <= 0) this.refresh(); }
    const g = this.group;
    let moving = false;
    if (this.path.length) {
      const target = this.path[0];
      const d = new THREE.Vector3().subVectors(target, g.position); d.y = 0;
      const dist = d.length();
      const step = this.speed * dt;
      if (dist <= step) {
        g.position.copy(target); this.path.shift();
        if (!this.path.length) {
          if (this.state === 'in') { this.state = 'idle'; this.setView('front'); this.onArrive && this.onArrive(); }
          else if (this.state === 'out') { this.state = 'gone'; }
        } else {
          // corner: brief 3/4 view
          this.cornerT = 0.28;
        }
      } else {
        g.position.addScaledVector(d, step / dist);
        moving = true;
        let view;
        if (Math.abs(d.x) > Math.abs(d.z)) view = 'side';
        else view = d.z > 0 ? 'front' : 'back';
        if (this.cornerT > 0) { this.cornerT -= dt; if (view !== 'side') view = d.z > 0 ? 'q' : 'back'; }
        const dir = d.x >= 0 ? 1 : -1;
        if (view !== this.view || (view === 'side' && dir !== this.dir)) this.setView(view, dir);
      }
    }
    // animation
    if (moving) {
      this.walkT += dt * 10;
      if (Math.floor(this.walkT / Math.PI) !== this._lastStep) { this._lastStep = Math.floor(this.walkT / Math.PI); this.onStep && this.onStep(); }
    } else this.walkT *= Math.pow(0.001, dt);
    let y = moving ? Math.abs(Math.sin(this.walkT)) * 0.06 : Math.sin(t * 2 + this.def.voice * 3) * 0.008;
    let roll = moving ? Math.sin(this.walkT) * 0.06 : 0;
    if (this.bounce > 0) { this.bounce -= dt; y += Math.abs(Math.sin(this.bounce * 14)) * 0.18; }
    if (this.shake > 0) { this.shake -= dt; roll += Math.sin(this.shake * 50) * 0.08; }
    if (this.wobble > 0) { this.wobble -= dt; roll += Math.sin(this.wobble * 18) * 0.12 * this.wobble; }
    const jitter = this.revealed && this.state === 'idle' ? (Math.random() - 0.5) * 0.03 : 0;
    for (const [pivot, cam] of [[this.mainPivot, camera], [this.camPivot, cctvCam]]) {
      pivot.position.set(jitter, y, 0);
      const wp = g.position;
      pivot.rotation.set(0, Math.atan2(cam.position.x - wp.x, cam.position.z - wp.z), 0);
      pivot.children[0].rotation.z = roll;
    }
    // note faces the player camera
    if (this.noteGroup.visible) {
      this.noteLift = Math.min(1, this.noteLift + dt * 3);
      const e = 1 - Math.pow(1 - this.noteLift, 3);
      this.noteGroup.position.y = this.def.h * 0.42 - 0.22 + 0.22 * e + y;
      this.noteGroup.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
      this.noteGroup.rotation.z = roll * 0.6;
    }
    if (this.item) { this.item.position.y = this.def.h * 0.45 + y; this.item.rotation.y = this.noteGroup.rotation.y; }
    // lighting tint (blackouts)
    const c = this.tint;
    this.mainMat.color.setScalar(c); this.camMat.color.setScalar(Math.max(c, 0.55));
    for (const m of this.noteMats) m.mat.color.copy(m.base).multiplyScalar(Math.max(0.05, c));
  }

  dispose() {
    this.world.scene.remove(this.group);
    this.noteGroup.children.forEach(m => { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); });
    this.mainMat.dispose(); this.camMat.dispose();
  }
}
