// The shop: bright supermarket aisles, the counter, a CCTV monitor (off to the left) with a live grainy feed,
// alarm button, decorations, blackout lighting and the eyes that creep up the aisle in the dark.
import * as THREE from 'three';

export const LAYER_MAIN = 1;   // customers as the player sees them
export const LAYER_CCTV = 2;   // customers as the CCTV camera sees them (true form)

const rand = (a, b) => a + Math.random() * (b - a);

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 4;
  return t;
}

export function iconTexture(code) {
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    c.getContext('2d').drawImage(img, 8, 8, 240, 240);
    tex.image = c; tex.needsUpdate = true;
  };
  img.src = 'assets/icons/' + code + '.svg';
  return tex;
}

export function buildStore(scene) {
  const S = { clickables: [], deco: {}, power: 1, beaconT: 0, eyes: null };
  const lit = []; // [material, onColor] dimmed in blackouts
  const glow = []; // [material, onColor, offColor] light strips etc.

  scene.background = new THREE.Color('#e6ebef');
  scene.fog = new THREE.Fog('#e6ebef', 14, 34);
  S.bgOn = new THREE.Color('#e6ebef'); S.bgOff = new THREE.Color('#030304');

  const hemi = new THREE.HemisphereLight('#ffffff', '#b9c2c9', 2.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 1.3);
  sun.position.set(2, 6, 4);
  scene.add(sun);
  const moon = new THREE.AmbientLight('#4a5a88', 0.0);
  scene.add(moon);
  S.hemi = hemi; S.sun = sun; S.moon = moon;

  const lam = (color, extra = {}) => { const m = new THREE.MeshLambertMaterial({ color, ...extra }); return m; };
  const box = new THREE.BoxGeometry(1, 1, 1);

  // ---------- room ----------
  const W = 14, Z0 = -15, Z1 = 4.5;
  const floorTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#eef1f3'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9dfe3'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  }, [W / 0.8, (Z1 - Z0) / 0.8]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, Z1 - Z0), lam('#ffffff', { map: floorTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (Z0 + Z1) / 2);
  scene.add(floor);

  const ceilTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#e4e8eb'; g.fillRect(0, 0, w, h); g.strokeStyle = '#cfd5d9'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  }, [W / 1.2, (Z1 - Z0) / 1.2]);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, Z1 - Z0), lam('#ffffff', { map: ceilTex }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3.4, (Z0 + Z1) / 2);
  scene.add(ceil);

  const wallMat = lam('#eef1f3');
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, 3.4), wallMat); back.position.set(0, 1.7, Z0); scene.add(back);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(Z1 - Z0, 3.4), wallMat);
    side.rotation.y = -sx * Math.PI / 2; side.position.set(sx * W / 2, 1.7, (Z0 + Z1) / 2); scene.add(side);
  }
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W, 3.4), wallMat); front.rotation.y = Math.PI; front.position.set(0, 1.7, Z1); scene.add(front);

  // ---------- ceiling light strips + floor shine ----------
  const stripMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  glow.push([stripMat, new THREE.Color('#ffffff'), new THREE.Color('#15171a')]);
  const shineTex = canvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const shineMat = new THREE.MeshBasicMaterial({ map: shineTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, color: '#dfe6ec' });
  S.shineMat = shineMat;
  for (const x of [-5.6, -3.2, 0, 3.2, 5.6]) {
    const len = Z1 - 1 - (Z0 + 0.6);
    const strip = new THREE.Mesh(box, stripMat);
    strip.scale.set(0.09, 0.04, len); strip.position.set(x, 3.37, (Z0 + 0.6 + Z1 - 1) / 2);
    scene.add(strip);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.5, len), shineMat);
    sh.rotation.x = -Math.PI / 2; sh.position.set(x * 0.92, 0.005, strip.position.z);
    scene.add(sh);
  }

  // ---------- shelves + products ----------
  const shelfMat = lam('#f6f7f8');
  const boards = [], posts = [], backs = [], prods = [];
  const LEVELS = [0.1, 0.52, 0.94, 1.36, 1.78];
  function shelfRow(x, z0, z1, sides) { // sides: array of +1/-1 (direction the shelf faces in x)
    const len = z1 - z0, cz = (z0 + z1) / 2;
    backs.push([x, 1.05, cz, 0.04, 2.1, len]);
    for (let z = z0; z <= z1 + 0.01; z += 1.25) posts.push([x, 1.08, z, sides.length > 1 ? 0.92 : 0.46, 2.16, 0.05]);
    for (const s of sides) {
      const bx = x + s * 0.24;
      boards.push([bx, 0.05, cz, 0.44, 0.1, len]); // kick plate
      for (const y of LEVELS) {
        boards.push([bx, y, cz, 0.44, 0.03, len]);
        // products on this board
        let z = z0 + 0.06;
        while (z < z1 - 0.15) {
          const wz = rand(0.13, 0.3), hy = rand(0.14, y > 1.7 ? 0.28 : 0.36), dx = rand(0.22, 0.34);
          if (Math.random() < 0.9) prods.push([bx + s * (0.2 - dx / 2), y + 0.015 + hy / 2, z + wz / 2, dx, hy, wz]);
          z += wz + rand(0.01, 0.04);
        }
      }
    }
  }
  shelfRow(-1.9, -11.2, -1.6, [1, -1]);
  shelfRow(1.9, -11.2, -1.6, [1, -1]);
  shelfRow(-4.5, -11.2, -1.6, [1, -1]);
  shelfRow(4.5, -11.2, -1.6, [1, -1]);
  shelfRow(-6.75, -13.5, 1.5, [1]);
  shelfRow(6.75, -13.5, 1.5, [-1]);
  // back wall shelf (runs along x)
  {
    const len = 12, z = Z0 + 0.3;
    backs.push([0, 1.05, z - 0.1, len, 2.1, 0.04]);
    boards.push([0, 0.05, z + 0.12, len, 0.1, 0.44]);
    for (const y of LEVELS) {
      boards.push([0, y, z + 0.12, len, 0.03, 0.44]);
      let x = -len / 2 + 0.05;
      while (x < len / 2 - 0.15) {
        const wx = rand(0.13, 0.3), hy = rand(0.14, 0.34);
        if (Math.random() < 0.9) prods.push([x + wx / 2, y + 0.015 + hy / 2, z + 0.15, wx, hy, rand(0.22, 0.3)]);
        x += wx + rand(0.01, 0.04);
      }
    }
  }
  function instanced(list, mat, colorFn) {
    const im = new THREE.InstancedMesh(box, mat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const c = new THREE.Color();
    list.forEach((b, i) => {
      p.set(b[0], b[1], b[2]); s.set(b[3], b[4], b[5]);
      im.setMatrixAt(i, m.compose(p, q, s));
      if (colorFn) im.setColorAt(i, colorFn(c, i));
    });
    scene.add(im);
    return im;
  }
  instanced(boards, shelfMat);
  instanced(posts, lam('#e2e6e9'));
  instanced(backs, lam('#edf0f2'));
  const labelTex = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, h * 0.38, w, h * 0.28);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(w * 0.15, h * 0.44, w * 0.7, h * 0.08);
    g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(0, 0, w, h * 0.08);
  });
  const PALETTE = ['#ffffff', '#fbf6ea', '#f3e3c3', '#dbe9f6', '#cfe3ff', '#ffd9de', '#d9f2e3', '#fff1b8', '#ffffff', '#f1f1f1', '#ffb4a8', '#9fd0ff', '#ffe08a', '#c9b8ff', '#e8d2b0'];
  instanced(prods, lam('#ffffff', { map: labelTex }), (c) => c.set(PALETTE[Math.floor(Math.random() * PALETTE.length)]));

  // ---------- exit sign (glows in the dark) ----------
  const exitTex = canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = '#0b7a3a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e9ffef'; g.font = 'bold 64px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('EXIT', w / 2, h / 2 + 4);
  });
  const exit = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.28), new THREE.MeshBasicMaterial({ map: exitTex }));
  exit.position.set(-3.2, 2.85, Z0 + 0.02); scene.add(exit);

  // ---------- counter ----------
  const counter = new THREE.Group(); scene.add(counter);
  const CT = 0.74; S.counterTop = CT;
  const body = new THREE.Mesh(box, lam('#cfd6dc')); body.scale.set(3.4, CT - 0.04, 0.78); body.position.set(0, (CT - 0.04) / 2, 1.38); counter.add(body);
  const top = new THREE.Mesh(box, lam('#4d5660')); top.scale.set(3.5, 0.05, 0.84); top.position.set(0, CT - 0.02, 1.38); counter.add(top);
  const edge = new THREE.Mesh(box, lam('#e8ecef')); edge.scale.set(3.52, 0.035, 0.03); edge.position.set(0, CT, 0.97); counter.add(edge);
  const belt = new THREE.Mesh(box, lam('#1f2328')); belt.scale.set(1.2, 0.012, 0.42); belt.position.set(-0.05, CT + 0.006, 1.3); counter.add(belt);
  // till
  const till = new THREE.Group(); till.position.set(1.32, CT, 1.62); till.rotation.y = -0.5; till.scale.setScalar(0.85); counter.add(till);
  const tb = new THREE.Mesh(box, lam('#2f353c')); tb.scale.set(0.36, 0.12, 0.3); tb.position.y = 0.06; till.add(tb);
  const ts = new THREE.Mesh(box, lam('#3a4149')); ts.scale.set(0.3, 0.2, 0.03); ts.position.set(0, 0.24, -0.05); ts.rotation.x = -0.35; till.add(ts);
  const tsc = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.16), new THREE.MeshBasicMaterial({ color: '#7fe0a8' }));
  tsc.position.set(0, 0.245, -0.035); tsc.rotation.x = -0.35 + Math.PI; tsc.rotation.y = Math.PI; till.add(tsc);
  glow.push([tsc.material, new THREE.Color('#7fe0a8'), new THREE.Color('#0d2a18')]);
  // beacon on the till
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#7a1010' });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 16), beaconMat);
  beacon.position.set(0.12, 0.17, 0.08); till.add(beacon);
  const beaconLight = new THREE.PointLight('#ff2a1a', 0, 9, 1.4);
  beaconLight.position.set(0.9, CT + 0.7, 1.2); scene.add(beaconLight);
  S.beacon = { mat: beaconMat, light: beaconLight };

  // alarm button
  const alarm = new THREE.Group(); alarm.position.set(0.7, CT, 1.16); counter.add(alarm);
  const ab = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.05, 24), lam('#f2c230')); ab.position.y = 0.025; alarm.add(ab);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#e3241b', emissive: '#5a0000' }));
  dome.position.y = 0.05; alarm.add(dome);
  S.alarmDome = dome;
  S.clickables.push({ obj: alarm, id: 'alarm' });

  // ---------- CCTV monitor hanging from the ceiling, off to the left of the till ----------
  // It sits outside the forward view (about 75 degrees left), so the player has to turn to it with the TV button.
  const MON = new THREE.Vector3(-1.75, 1.62, 1.85);
  const mon = new THREE.Group();
  mon.position.copy(MON);
  mon.lookAt(0.0, 1.5, 2.3);
  scene.add(mon);
  const pole = new THREE.Mesh(box, lam('#3a3f45')); pole.scale.set(0.05, 3.4 - MON.y - 0.2, 0.05); pole.position.set(MON.x, (3.4 + MON.y + 0.2) / 2, MON.z); scene.add(pole);
  const crt = new THREE.Mesh(box, lam('#2b2f34')); crt.scale.set(0.56, 0.44, 0.42); crt.position.z = -0.2; mon.add(crt);
  const bezel = new THREE.Mesh(box, lam('#17191c')); bezel.scale.set(0.52, 0.4, 0.02); bezel.position.z = 0.012; mon.add(bezel);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: '#33ff66' }));
  led.position.set(0.22, -0.17, 0.03); mon.add(led);
  S.monitor = mon;
  S.clickables.push({ obj: mon, id: 'monitor' });

  // CCTV camera prop + virtual camera (top right corner, looking at the customer)
  const camProp = new THREE.Group(); camProp.position.set(1.55, 2.62, 1.95); scene.add(camProp);
  const cb = new THREE.Mesh(box, lam('#e9ecef')); cb.scale.set(0.12, 0.12, 0.28); camProp.add(cb);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16), lam('#111'));
  lens.rotation.x = Math.PI / 2; lens.position.z = -0.15; camProp.add(lens);
  const rec = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2020' }));
  rec.position.set(0.04, 0.07, -0.08); camProp.add(rec);
  camProp.lookAt(0, 0.85, 0.45);
  S.recLed = rec;

  const cctvCam = new THREE.PerspectiveCamera(48, 4 / 3, 0.1, 40);
  cctvCam.position.set(1.15, 2.35, 1.75);
  cctvCam.fov = 40; cctvCam.updateProjectionMatrix();
  cctvCam.lookAt(0, 0.95, 0.2);
  cctvCam.layers.disable(0); cctvCam.layers.enable(0); cctvCam.layers.enable(LAYER_CCTV);
  S.cctvCam = cctvCam;
  const rt = new THREE.WebGLRenderTarget(480, 360);
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  S.rt = rt;
  const uniforms = {
    tDiffuse: { value: rt.texture }, time: { value: 0 }, noise: { value: 0.2 }, glitch: { value: 0 }, nosignal: { value: 0 }, power: { value: 1 },
  };
  S.cctvU = uniforms;
  const screenMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float time, noise, glitch, nosignal, power; varying vec2 vUv;
      float rnd(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5; vec2 uv = 0.5 + c * (1.0 + 0.10 * dot(c,c));
        float line = floor(uv.y * 90.0);
        float jit = (rnd(vec2(line, floor(time * 14.0))) - 0.5) * (0.012 * noise + 0.08 * glitch);
        if (rnd(vec2(floor(time * 3.0), 7.0)) < noise * 0.25) jit += (rnd(vec2(line * 0.1, floor(time * 20.0))) - 0.5) * 0.05 * noise;
        uv.x += jit;
        vec3 col = texture2D(tDiffuse, uv).rgb;
        float g = dot(col, vec3(0.3, 0.59, 0.11));
        col = mix(vec3(g), col, 0.45);
        float n = rnd(uv * vec2(480.0, 360.0) + fract(time * 7.3) * 50.0);
        col = mix(col, vec3(n), clamp(noise * 0.6 + glitch * 0.5, 0.0, 0.92));
        col *= 0.82 + 0.18 * sin(uv.y * 360.0 * 3.14159);
        float bar = fract(uv.y * 0.6 - time * 0.12);
        col += 0.07 * smoothstep(0.0, 0.04, bar) * (1.0 - smoothstep(0.04, 0.1, bar));
        col *= smoothstep(0.78, 0.25, length(c));
        col *= vec3(0.86, 1.0, 0.9) * 1.1;
        if (nosignal > 0.5) {
          float s = rnd(floor(vUv * vec2(160.0, 120.0)) + floor(time * 18.0));
          col = vec3(s * 0.75) * vec3(0.8, 0.85, 1.0);
        }
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) col = vec3(0.0);
        gl_FragColor = vec4(col * (0.35 + 0.65 * power), 1.0);
      }`,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.345), screenMat);
  screen.position.z = 0.025; mon.add(screen);
  // overlay text (CAM 1 / REC / clock / NO SIGNAL)
  const ov = document.createElement('canvas'); ov.width = 480; ov.height = 360;
  const ovTex = new THREE.CanvasTexture(ov); ovTex.colorSpace = THREE.SRGBColorSpace;
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.345), new THREE.MeshBasicMaterial({ map: ovTex, transparent: true, depthWrite: false }));
  overlay.position.z = 0.027; mon.add(overlay);
  S.drawOverlay = (clock, blink, nosig) => {
    const g = ov.getContext('2d');
    g.clearRect(0, 0, 480, 360);
    g.font = 'bold 26px "Courier New", monospace'; g.fillStyle = 'rgba(230,255,235,0.9)';
    g.fillText('CAM 1', 26, 44);
    g.fillText(clock, 480 - 26 - g.measureText(clock).width, 340);
    if (blink) { g.fillStyle = '#ff3030'; g.beginPath(); g.arc(352, 35, 9, 0, 7); g.fill(); g.fillStyle = 'rgba(255,220,220,0.95)'; g.fillText('REC', 368, 44); }
    if (nosig) {
      g.fillStyle = 'rgba(10,20,60,0.75)'; g.fillRect(90, 140, 300, 80);
      g.fillStyle = '#ffffff'; g.font = 'bold 40px "Courier New", monospace'; g.textAlign = 'center'; g.fillText('NO SIGNAL', 240, 194); g.textAlign = 'left';
    }
    ovTex.needsUpdate = true;
  };
  S.drawOverlay('12:00 AM', true, false);
  // where the player's camera goes to look at the monitor
  S.monitorView = () => {
    const p = new THREE.Vector3(0, 0, 0.0); screen.localToWorld(p);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(mon.quaternion);
    return { target: p.clone(), pos: p.clone().addScaledVector(n, 0.5) };
  };

  // ---------- decorations (bought in the shop) ----------
  const iconMats = [];   // unlit pictures, dimmed by hand in blackouts
  const iconPlane = (code, size) => {
    const mat = new THREE.MeshBasicMaterial({ map: iconTexture(code), transparent: true, alphaTest: 0.1 });
    iconMats.push(mat);
    return new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  };
  const billboards = [];
  // flowers in a pot
  const flowers = new THREE.Group(); flowers.position.set(-0.98, CT, 1.05); flowers.scale.setScalar(0.75); counter.add(flowers);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.12, 16), lam('#c96a3b')); pot.position.y = 0.06; flowers.add(pot);
  for (let i = 0; i < 3; i++) {
    const f = iconPlane('1f33b', 0.2); f.position.set((i - 1) * 0.08, 0.2 + (i % 2) * 0.05, 0); flowers.add(f); billboards.push(f);
  }
  S.deco.flowers = flowers;
  // radio
  const radio = iconPlane('1f4fb', 0.26); radio.position.set(1.02, CT + 0.13, 0.86); scene.add(radio); billboards.push(radio);
  S.deco.radio = radio;
  // balloons
  const balloons = new THREE.Group(); scene.add(balloons);
  [[-1.3, 1.3, 0.55], [1.25, 1.85, 0.5], [1.06, 2.0, 0.38], [1.42, 1.72, 0.62]].forEach(([x, y, z], i) => {
    const b = iconPlane('1f388', 0.34); b.position.set(x, y, z); b.userData.bob = i; balloons.add(b); billboards.push(b);
  });
  S.deco.balloons = balloons;
  // twinkly lights along the counter front and up the monitor pole
  const lights = new THREE.Group(); scene.add(lights);
  const bulbCols = ['#ff5a5a', '#ffd84a', '#5ad1ff', '#7dff8a', '#ff8af0'];
  for (let i = 0; i < 26; i++) {
    const x = -1.7 + i * (3.4 / 25);
    const bm = new THREE.MeshBasicMaterial({ color: bulbCols[i % 5] }); iconMats.push(bm); bm.userData.base = new THREE.Color(bulbCols[i % 5]);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), bm);
    m.position.set(x, CT + 0.035 + Math.sin(i * 0.9) * 0.015, 0.96); m.userData.i = i; lights.add(m);
  }
  S.deco.lights = lights;
  // shop cat (sits on the counter, hisses at monsters)
  const cat = iconPlane('1f408-200d-2b1b', 0.36); cat.position.set(-0.62, CT + 0.17, 0.95); scene.add(cat); billboards.push(cat);
  S.deco.cat = cat;
  // parrot perched to the right of the customer
  const parrot = iconPlane('1f99c', 0.3); parrot.position.set(0.98, 1.42, 0.75); scene.add(parrot); billboards.push(parrot);
  S.deco.parrot = parrot;
  S.clickables.push({ obj: parrot, id: 'parrot' });
  S.clickables.push({ obj: cat, id: 'cat' });
  S.billboards = billboards;
  for (const k in S.deco) S.deco[k].visible = false;

  // ---------- eyes in the dark ----------
  const eyes = new THREE.Group();
  const eyeTex = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.25, 'rgba(255,60,20,0.9)'); gr.addColorStop(1, 'rgba(255,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  const eyeMat = new THREE.MeshBasicMaterial({ map: eyeTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), eyeMat); e.position.x = sx * 0.12; e.renderOrder = 20; eyes.add(e); }
  eyes.visible = false; scene.add(eyes);
  S.eyes = eyes; S.eyeMat = eyeMat;

  // ---------- power (blackouts) ----------
  S.setPower = (p) => {
    S.power = p;
    hemi.intensity = 0.03 + 2.67 * p;
    sun.intensity = 1.3 * p;
    moon.intensity = 0.25 * (1 - p);
    for (const [m, on, off] of glow) m.color.copy(off).lerp(on, p);
    shineMat.opacity = 0.55 * p;
    scene.background.copy(S.bgOff).lerp(S.bgOn, p);
    scene.fog.color.copy(scene.background);
    scene.fog.near = 1.5 + 12.5 * p; scene.fog.far = 11 + 23 * p;
    uniforms.power.value = 0.55 + 0.45 * p;
    const k = 0.012 + 0.988 * p * p;
    for (const m of iconMats) { if (m.userData.base) m.color.copy(m.userData.base).multiplyScalar(k); else m.color.setScalar(k); }
  };

  S.update = (dt, t, camera) => {
    uniforms.time.value = t;
    for (const b of billboards) {
      if (!b.visible && !(b.parent && b.parent.visible)) continue;
      const wp = new THREE.Vector3(); b.getWorldPosition(wp);
      b.rotation.y = Math.atan2(camera.position.x - wp.x, camera.position.z - wp.z) - (b.parent && b.parent !== scene ? b.parent.rotation.y : 0);
    }
    if (balloons.visible) balloons.children.forEach(b => { b.position.y += Math.sin(t * 1.3 + b.userData.bob) * 0.0008; });
    if (lights.visible) lights.children.forEach(m => { m.visible = Math.sin(t * 2.4 + m.userData.i * 1.7) > -0.6; });
    S.recLed.visible = Math.sin(t * 5) > 0;
    if (S.beaconT > 0) {
      S.beaconT -= dt;
      const on = Math.sin(t * 22) > 0;
      S.beacon.light.intensity = on ? 6 : 0.5;
      S.beacon.mat.color.set(on ? '#ff3020' : '#7a1010');
      if (S.beaconT <= 0) { S.beacon.light.intensity = 0; S.beacon.mat.color.set('#7a1010'); }
    }
  };
  return S;
}
