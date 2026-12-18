// Bootstrap: renderer, camera, input, torch, game clock, render loop and test hooks.
// Test URLs: ?night=3 (start a night straight away), ?speed=4 (game speed), ?debug (state panel), ?mute
// window.__G = game, window.__step(seconds) runs the game loop by hand (for hidden preview panes).
import * as THREE from 'three';
import { buildStore, LAYER_MAIN } from './store.js';
import { SpriteBank } from './customer.js';
import { AudioSys } from './audio.js';
import { Game } from './game.js';
import { CHARACTERS, ALL_PHONEMES, LINES } from './data.js';

const params = new URLSearchParams(location.search);
const SPEED = parseFloat(params.get('speed') || '1');
const $ = (id) => document.getElementById(id);

// ---------- game clock (all waits run on it) ----------
const clock = {
  t: 0, paused: false, timers: [],
  wait(s) { return new Promise(r => this.timers.push({ at: this.t + Math.max(0, s), r })); },
  tick(dt) {
    this.t += dt;
    if (!this.timers.length) return;
    const due = this.timers.filter(x => x.at <= this.t);
    if (!due.length) return;
    this.timers = this.timers.filter(x => x.at > this.t);
    due.sort((a, b) => a.at - b.at).forEach(x => x.r());
  },
};

// ---------- renderer / scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 60);
camera.layers.enable(LAYER_MAIN);
scene.add(camera);
const store = buildStore(scene);

const FRONT = { pos: new THREE.Vector3(0, 1.5, 2.3), target: new THREE.Vector3(0, 1.08, 0) };
const camPos = FRONT.pos.clone(), camTarget = FRONT.target.clone();
camera.position.copy(camPos); camera.lookAt(camTarget);

// torch (only shines in blackouts once bought)
const torch = new THREE.SpotLight('#fff3d6', 0, 26, 0.3, 0.45, 1.1);
const torchTarget = new THREE.Object3D();
camera.add(torch); camera.add(torchTarget);
torch.position.set(0.15, -0.15, 0); torch.target = torchTarget; torchTarget.position.set(0, 0, -5);
const pointer = new THREE.Vector2(0, 0);
let lookX = 0, lookY = 0;

function resize() {
  const w = innerWidth, h = innerHeight, a = w / h;
  renderer.setSize(w, h, false);
  camera.aspect = a;
  // keep roughly 84 degrees across so the monitor and alarm stay on screen
  const vfov = Math.max(58, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(42)) / a) * 180 / Math.PI);
  camera.fov = Math.min(95, vfov);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------- world shared with the game ----------
const manifest = await fetch('assets/chars/manifest.json').then(r => r.json());
const sprites = new SpriteBank(manifest);
const audio = new AudioSys(clock);
const world = {
  scene, camera, renderer, store, sprites, audio, clock, debug: params.has('debug'),
  torchActive: () => !!(game && game.dark && game.up('torch')),
  torchOn(c) {
    if (!this.torchActive()) return false;
    const p = c.group.position.clone(); p.y = 0.85;
    return this.torchOnPoint(p, 0.32);
  },
  torchOnPoint(p, cone = 0.2) {
    if (!this.torchActive()) return false;
    const dir = new THREE.Vector3(); torchTarget.getWorldPosition(dir); dir.sub(camera.position).normalize();
    const to = p.clone().sub(camera.position).normalize();
    return dir.angleTo(to) < cone;
  },
};
if (world.debug) $('debug').classList.remove('hidden');

// ---------- loading ----------
let loaded = 0;
const total = CHARACTERS.length * 8;
const bar = $('loadBar').firstElementChild;
const fontsReady = Promise.all([
  document.fonts.load('700 100px Andika'), document.fonts.load('400 100px Creepster'), document.fonts.load('600 40px Fredoka'),
]).catch(() => null);
await Promise.all([
  sprites.load(CHARACTERS.map(c => c.id), () => { loaded++; bar.style.width = (loaded / total * 100) + '%'; }),
  fontsReady,
]);
// warm the clips the first few minutes need
audio.preload([...Object.keys(LINES).filter(k => k.startsWith('t_') || k.startsWith('good') || k.startsWith('night')), ...ALL_PHONEMES.map(p => 'ph_' + p)]);

const game = new Game(world);
window.__G = game; window.__W = world;

const startNight = parseInt(params.get('night') || '0', 10);
if (startNight > 0) { game.title(); game.startNight(startNight); } else game.title();

// ---------- input ----------
const ray = new THREE.Raycaster();
ray.layers.enableAll();
function clickTargets() {
  const list = store.clickables.filter(c => c.obj.visible).map(c => ({ obj: c.obj, id: c.id }));
  if (game.cur && game.cur.c.noteGroup.visible) list.push({ obj: game.cur.c.noteGroup, id: 'note' });
  return list;
}
canvas.addEventListener('pointerdown', (e) => {
  audio.init();
  pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  updateTorchAim(e);
  if (game.paused) return;
  ray.setFromCamera(pointer, camera);
  let best = null, bestD = Infinity;
  for (const t of clickTargets()) {
    const hit = ray.intersectObject(t.obj, true)[0];
    if (hit && hit.distance < bestD) { best = t.id; bestD = hit.distance; }
  }
  if (best) game.click3d(best);
});
function updateTorchAim(e) {
  document.body.style.setProperty('--tx', (world.torchActive() ? e.clientX : -9999) + 'px');
  document.body.style.setProperty('--ty', (world.torchActive() ? e.clientY : -9999) + 'px');
}
addEventListener('pointermove', (e) => {
  pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  updateTorchAim(e);
});

// ---------- loop ----------
let frame = 0;
function step(dt) {
  if (!game.paused) clock.tick(dt);
  const t = clock.t;
  if (!game.paused) game.update(dt, t);
  store.update(dt, t, camera);
  // camera: counter view or CCTV close-up, with a little look-around
  const playing = ['walk', 'arrive', 'counter', 'busy', 'dark'].includes(game.state) && game.view === 'front';
  const lx = playing ? pointer.x : 0, ly = playing ? pointer.y : 0;
  lookX += (lx - lookX) * Math.min(1, dt * 3); lookY += (ly - lookY) * Math.min(1, dt * 3);
  let goal;
  if (game.view === 'cctv') goal = store.monitorView();
  else goal = { pos: FRONT.pos, target: FRONT.target.clone().add(new THREE.Vector3(lookX * 0.32, lookY * 0.18, 0)) };
  const k = 1 - Math.exp(-dt * 7);
  camPos.lerp(goal.pos, k); camTarget.lerp(goal.target, k);
  camera.position.copy(camPos);
  if (document.body.classList.contains('shake') || game.shakeT > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, 0));
  camera.lookAt(camTarget);
  // torch aim follows the pointer
  const torchOn = world.torchActive();
  torch.intensity = torchOn ? 38 : 0;
  if (torchOn) {
    ray.setFromCamera(pointer, camera);
    const p = ray.ray.at(6, new THREE.Vector3());
    camera.worldToLocal(p); torchTarget.position.copy(p);
  }
}
function render() {
  frame++;
  if (game.view === 'cctv' || frame % 3 === 0) {
    renderer.setRenderTarget(store.rt);
    renderer.render(scene, store.cctvCam);
    renderer.setRenderTarget(null);
  }
  renderer.render(scene, camera);
}
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * SPEED;
  last = now;
  step(dt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
$('sLoading').classList.add('hidden');

// runs the game by hand; yields between frames so awaiting game flows keep moving
const yieldTask = () => new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
window.__step = async (secs = 1, fps = 30) => {
  const n = Math.round(secs * fps);
  for (let i = 0; i < n; i++) { step(1 / fps); await yieldTask(); }
  frame = 2; render();
  return { state: game.state, idx: game.idx, view: game.view, t: +clock.t.toFixed(2) };
};
