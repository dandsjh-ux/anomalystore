// Game flow: nights, customers, the phonics word card, picture tray, CCTV check, alarm, blackouts,
// jump scares, tutorial, shop/upgrades and saving.
import * as THREE from 'three';
import { CHARACTERS, WORDS, MONSTER_WORDS, parts, nightConfig, STORY_NIGHTS, UPGRADES, ALL_PHONEMES, LINES } from './data.js';
import { Customer, SPOT } from './customer.js';
import { iconTexture } from './store.js';

const $ = (id) => document.getElementById(id);
const icon = (code) => `assets/icons/${code}.svg`;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const SAVE_KEY = 'anomalyStore.v1';
const SCREENS = ['sLoading', 'sTitle', 'sNights', 'sShop', 'sSettings', 'nightIntro', 'sEnd', 'sOver', 'sPause'];

function defaultSave() {
  return { unlocked: 1, coins: 0, up: {}, stars: {}, tut: {}, scare: 'big', mute: false, words: {} };
}

export class Game {
  constructor(world) {
    this.w = world; this.A = world.audio; this.clock = world.clock; this.store = world.store;
    this.save = this.loadSave();
    this.state = 'title';
    this.view = 'front';
    this.flow = 0;
    this.events = {};
    this.cur = null;     // current customer + its round state
    this.demo = null;    // idle customer on the title screen
    this.dark = null;    // blackout state
    this.paused = false;
    this.n = 1;
    this.A.scareBig = this.save.scare !== 'small';
    this.A.setMuted(this.save.mute || this.A.muted);
    this.applyDeco();
    this.bindUI();
    this.buildTeeth();
  }

  // ---------- save ----------
  loadSave() {
    try { return { ...defaultSave(), ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch (e) { return defaultSave(); }
  }
  persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { /* private mode */ } }
  up(id) { return this.save.up[id] || 0; }

  // ---------- small helpers ----------
  wait(s) { return this.clock.wait(s); }
  say(id, opts) { return this.A.say(id, opts); }
  emit(name, v) { (this.events[name] || []).forEach(f => f(v)); this.events[name] = []; }
  until(name, timeout = 0) {
    return new Promise(ok => {
      (this.events[name] ||= []).push(ok);
      if (timeout) this.wait(timeout).then(() => ok('timeout'));
    });
  }
  screen(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); }
  ui({ hud, card, tray, cam, alarm, sw } = {}) {
    if (hud !== undefined) $('hud').classList.toggle('hidden', !hud);
    if (card !== undefined) $('card').classList.toggle('hidden', !card);
    if (tray !== undefined) $('tray').classList.toggle('hidden', !tray);
    if (cam !== undefined) $('btnCam').classList.toggle('hidden', !cam);
    if (alarm !== undefined) $('btnAlarm').classList.toggle('hidden', !alarm);
    if (sw !== undefined) $('btnSwitch').classList.toggle('hidden', !sw);
  }
  pointAt(el, dx = 0.15, dy = 0.55) {
    const h = $('hand');
    if (!el) { h.classList.add('hidden'); this.handEl = null; return; }
    this.handEl = el; this.handOff = [dx, dy];
    h.classList.remove('hidden');
    this.placeHand();
  }
  placeHand() {
    if (!this.handEl) return;
    const r = this.handEl.getBoundingClientRect(), h = $('hand');
    h.style.left = (r.left + r.width * (0.5 + this.handOff[0])) + 'px';
    h.style.top = (r.top + r.height * this.handOff[1]) + 'px';
  }
  floater(text, x, y, color = '#ffe07a') {
    const d = document.createElement('div'); d.className = 'floater'; d.innerHTML = text; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.color = color;
    document.body.appendChild(d); setTimeout(() => d.remove(), 1400);
  }
  toScreen(v) {
    const p = v.clone().project(this.w.camera);
    return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight };
  }
  addCoins(n, from) {
    this.save.coins = Math.max(0, this.save.coins + n);
    this.coinsNight += n;
    $('coins').textContent = this.save.coins;
    if (from) this.floater(`+${n} <img class="ico" src="${icon('1fa99')}">`, from.x - 30, from.y - 40);
    this.persist();
  }

  // ---------- decorations / upgrades ----------
  applyDeco() {
    const d = this.store.deco;
    d.flowers.visible = !!this.up('flowers');
    d.radio.visible = !!this.up('radio');
    d.balloons.visible = !!this.up('balloons');
    d.lights.visible = !!this.up('lights');
    d.cat.visible = !!this.up('cat');
    d.parrot.visible = !!this.up('parrot');
    this.A.radio = !!this.up('radio');
  }

  // ---------- UI wiring ----------
  bindUI() {
    const on = (id, f) => $(id).addEventListener('click', (e) => { this.A.init(); f(e); });
    on('btnPlay', () => { this.A.tap(); this.firstPlay(); });
    on('btnNights', () => { this.A.tap(); this.openNights(); });
    on('btnShop', () => { this.A.tap(); this.openShop(false); });
    on('btnSettings', () => { this.A.tap(); this.openSettings(); });
    document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { this.A.tap(); this.title(); }));
    on('btnSound', () => this.soundOut());
    on('btnParrot', () => this.parrot());
    on('btnCam', () => this.toggleCam());
    on('btnAlarm', () => this.alarm());
    on('btnSwitch', () => this.flipSwitch());
    on('btnGive', () => this.giveSelected());
    on('btnHome', () => this.pause(true));
    on('pauseGo', () => this.pause(false));
    on('pauseHome', () => { this.pause(false); this.title(); });
    on('endHome', () => this.title());
    on('endShop', () => this.openShop(true));
    on('endNext', () => this.startNight(this.n + 1));
    on('btnShopGo', () => this.startNight(this.n + 1));
    on('overHome', () => this.title());
    on('overRetry', () => this.startNight(this.n));
    on('setBig', () => { this.save.scare = 'big'; this.A.scareBig = true; this.persist(); this.openSettings(); this.A.growl(false); });
    on('setSmall', () => { this.save.scare = 'small'; this.A.scareBig = false; this.persist(); this.openSettings(); this.A.happy(); });
    on('setSound', () => { this.save.mute = !this.save.mute; this.A.setMuted(this.save.mute); this.persist(); this.openSettings(); this.A.tap(); });
    on('setReset', () => { $('setResetYes').classList.toggle('hidden'); });
    on('setResetYes', () => {
      const keep = { scare: this.save.scare, mute: this.save.mute };
      this.save = { ...defaultSave(), ...keep }; this.persist(); this.applyDeco();
      $('setResetYes').classList.add('hidden'); this.A.whoosh();
    });
    addEventListener('resize', () => this.placeHand());
  }

  buildTeeth() {
    const mk = (top) => {
      let d = '';
      const n = 9, w = 1000 / n;
      for (let i = 0; i < n; i++) {
        const x = i * w, tip = top ? 470 - (i % 2) * 40 : 30 + (i % 2) * 40;
        const base = top ? 370 : 130;
        d += `M${x + 4},${base} L${x + w / 2},${tip} L${x + w - 4},${base} Z `;
      }
      return d;
    };
    $('teethTop').setAttribute('d', mk(true));
    $('teethBot').setAttribute('d', mk(false));
  }

  // ---------- title / menus ----------
  title() {
    this.flow++;
    this.state = 'title';
    this.endDark(true);
    this.clearCustomer();
    this.setView('front');
    this.ui({ hud: false, card: false, tray: false, cam: false, alarm: false, sw: false });
    this.pointAt(null);
    this.screen('sTitle');
    this.A.setMusic('shop');
    this.store.setPower(1);
    this.spawnDemo();
  }
  spawnDemo() {
    if (this.demo) return;
    const def = pick(CHARACTERS);
    const c = new Customer(this.w, def, { anomaly: false, word: pick(WORDS.filter(w => w.tier === 1)) });
    c.group.position.copy(SPOT); c.path = []; c.state = 'idle'; c.setView('front');
    c.noteGroup.visible = true;
    this.demo = { c };
  }
  async firstPlay() {
    this.screen(null);
    if (!this.save.tut.intro) {
      this.save.tut.intro = true; this.persist();
      await this.say('title'); await this.say('intro');
    }
    this.startNight(Math.max(1, this.save.unlocked));
  }
  openNights() {
    const g = $('moonGrid'); g.innerHTML = '';
    const max = Math.max(this.save.unlocked, 1);
    for (let n = 1; n <= STORY_NIGHTS + 1; n++) {
      const nm = n > STORY_NIGHTS;
      const night = nm ? Math.max(STORY_NIGHTS + 1, max) : n;
      const b = document.createElement('button');
      b.className = 'moon' + (night > max ? ' locked' : '') + (nm ? ' nm' : '');
      const stars = this.save.stars[night] || 0;
      b.innerHTML = `<img src="${icon(night > max ? '1f512' : nm ? '1f47b' : '1f319')}" alt=""><span>${night}</span>` +
        `<span class="stars">${[1, 2, 3].map(i => `<img src="${icon('2b50')}" style="opacity:${i <= stars ? 1 : 0.2}">`).join('')}</span>`;
      b.addEventListener('click', () => { this.A.tap(); this.screen(null); this.startNight(night); });
      g.appendChild(b);
    }
    this.screen('sNights');
    this.say('choose');
  }
  openSettings() {
    $('setBig').classList.toggle('on', this.save.scare !== 'small');
    $('setSmall').classList.toggle('on', this.save.scare === 'small');
    $('setSound').querySelector('img').src = icon(this.save.mute ? '1f507' : '1f50a');
    this.screen('sSettings');
  }
  openShop(fromEnd) {
    this.shopFromEnd = fromEnd;
    this.shopSel = null;
    $('btnShopGo').classList.toggle('hidden', !fromEnd);
    this.renderShop();
    this.screen('sShop');
    this.say('shop_open');
  }
  renderShop() {
    $('shopCoins').textContent = this.save.coins;
    const g = $('shopGrid'); g.innerHTML = '';
    for (const u of UPGRADES) {
      const lv = this.up(u.id), max = u.price.length;
      const b = document.createElement('button');
      b.className = 'up' + (u.kind === 'deco' ? ' deco' : '') + (lv >= max ? ' owned' : '') + (this.shopSel === u.id ? ' sel' : '');
      b.innerHTML = `<img src="${icon(u.icon)}" alt="">` +
        (lv >= max ? `<img class="tick" src="${icon('2714')}">` : `<span><img class="ico" src="${icon('1fa99')}"> ${u.price[lv]}</span>`) +
        (max > 1 ? `<span class="lv">${range(0, max).map(i => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span>` : '');
      b.addEventListener('click', () => { this.shopSel = u.id; this.A.tap(); this.say('up_' + u.id); this.renderShop(); });
      g.appendChild(b);
    }
    const bar = $('buyBar'); bar.innerHTML = '';
    const u = UPGRADES.find(x => x.id === this.shopSel);
    if (u && this.up(u.id) < u.price.length) {
      const price = u.price[this.up(u.id)];
      const b = document.createElement('button');
      b.className = 'buy' + (this.save.coins < price ? ' cant' : '');
      b.innerHTML = `<img class="ico" src="${icon(u.icon)}"> <img class="ico" src="${icon('1fa99')}"> ${price}`;
      b.addEventListener('click', () => this.buy(u));
      bar.appendChild(b);
    }
  }
  buy(u) {
    const price = u.price[this.up(u.id)];
    if (this.save.coins < price) { this.A.wrong(); this.say('need_coins'); return; }
    this.save.coins -= price;
    this.save.up[u.id] = this.up(u.id) + 1;
    this.persist(); this.applyDeco();
    this.A.coin(3); this.A.happy();
    this.say('bought');
    this.renderShop();
  }
  pause(on) {
    if (on && !['walk', 'arrive', 'counter', 'busy', 'dark'].includes(this.state)) return;
    this.paused = on;
    this.clock.paused = on;
    if (on) { this.A.stopVoice(); this.screen('sPause'); } else this.screen(null);
  }

  // ---------- nights ----------
  makeQueue(cfg) {
    const N = cfg.customers;
    const anom = new Set();
    if (cfg.n === 1) anom.add(2);
    else {
      const count = Math.max(1, Math.round(N * cfg.anomaly + (Math.random() - 0.4)));
      shuffle(range(1, N)).slice(0, count).forEach(i => anom.add(i));
    }
    const used = new Set();
    let last = null;
    const tiers = Object.entries(cfg.tiers);
    const pickTier = () => { let r = Math.random(); for (const [t, w] of tiers) { r -= w; if (r <= 0) return +t; } return +tiers[tiers.length - 1][0]; };
    return range(0, N).map(i => {
      let ch; do ch = pick(CHARACTERS); while (ch === last); last = ch;
      const anomaly = anom.has(i);
      const tier = pickTier();
      let word, monster = false;
      if (anomaly && Math.random() < cfg.mword) { word = pick(MONSTER_WORDS.filter(m => m.tier === tier)); monster = true; }
      else {
        let pool = WORDS.filter(w => w.tier === tier && !used.has(w.w));
        if (!pool.length) pool = WORDS.filter(w => w.tier === tier);
        word = pick(pool); used.add(word.w);
      }
      return { ch, anomaly, word, monster, tier };
    });
  }
  makeChoices(e, k) {
    const pool = WORDS.filter(w => w.tier === e.tier && w.w !== e.word.w);
    const letters = new Set(e.word.w);
    let list = shuffle(pool).map(w => [w, (this.cfg.n <= 2 ? 0 : [...new Set(w.w)].filter(c => letters.has(c)).length) + Math.random() * 1.2]);
    list.sort((a, b) => b[1] - a[1]);
    const picks = list.slice(0, e.monster ? k : k - 1).map(x => x[0]);
    if (!e.monster) picks.push(e.word);
    return shuffle(picks);
  }

  async startNight(n) {
    this.flow++;
    const tok = this.flow;
    this.n = n;
    this.cfg = nightConfig(n);
    this.clearCustomer();
    this.endDark(true);
    this.setView('front');
    this.screen(null);
    this.pointAt(null);
    this.maxHearts = 3 + this.up('heart');
    this.hearts = this.maxHearts;
    this.coinsNight = 0;
    this.idx = 0;
    this.pendingDark = false;
    this.queue = this.makeQueue(this.cfg);
    // blackouts and spooky moments
    this.darkAt = new Map();
    shuffle(range(1, this.cfg.customers)).slice(0, this.cfg.darks)
      .forEach(i => this.darkAt.set(i, (n >= 4 && Math.random() < 0.6) ? 'during' : 'before'));
    this.scareAt = new Map();
    shuffle(range(1, this.cfg.customers)).filter(i => this.darkAt.get(i) !== 'before').slice(0, this.cfg.scares)
      .forEach(i => this.scareAt.set(i, pick(['shadow', 'flicker', 'knock'])));
    this.tutorial = n === 1 && !this.save.tut.n1;
    this.renderHearts();
    $('coins').textContent = this.save.coins;
    $('nightNum').textContent = n;
    this.setClock(0);
    this.ui({ hud: true, card: false, tray: false, cam: false, alarm: false, sw: false });
    this.store.setPower(1);
    this.A.setMusic('shop');
    // preload this night's words
    this.A.preload(this.queue.map(q => 'w_' + q.word.w));
    // intro card
    this.state = 'intro';
    $('introText').textContent = 'Night ' + n;
    $('introIco').src = icon(this.cfg.nightmare ? '1f47b' : '1f319');
    this.screen('nightIntro');
    await this.say(n <= STORY_NIGHTS ? 'night_' + n : 'nightmare', { gap: 0.5 });
    if (tok !== this.flow) return;
    await this.wait(0.6);
    if (tok !== this.flow) return;
    this.screen(null);
    // first-time explanations for new rules
    const t = this.save.tut;
    if (this.cfg.mword > 0 && !t.mword) { t.mword = 1; await this.say('t_mword'); }
    if (!this.cfg.auto && !t.read) { t.read = 1; await this.say('t_read'); }
    if (this.cfg.patience && !t.hurry) { t.hurry = 1; await this.say('t_hurry'); }
    if (this.up('parrot') && !this.cfg.auto && !t.parrot) { t.parrot = 1; await this.say('t_parrot'); }
    this.persist();
    if (tok !== this.flow) return;
    this.nextCustomer();
  }

  setClock(i) {
    const h = Math.min(6, Math.floor(i * 6 / this.cfg.customers));
    $('clock').textContent = (h === 0 ? 12 : h) + ' AM';
    this.clockHour = h;
  }
  renderHearts() {
    const el = $('hearts'); el.innerHTML = '';
    for (let i = 0; i < this.maxHearts; i++) {
      const img = document.createElement('img'); img.src = icon('2764'); img.className = 'ico' + (i >= this.hearts ? ' lost' : '');
      el.appendChild(img);
    }
  }

  async nextCustomer() {
    const tok = ++this.flow;
    if (this.cur && this.cur.darkIn > 0) {
      // the planned blackout never came (they were served quickly): move it to the next free gap
      let i = this.idx; while (i < this.queue.length && this.darkAt.has(i)) i++;
      if (i < this.queue.length) this.darkAt.set(i, 'before'); else this.pendingDark = true;
    }
    this.clearCustomer();
    this.setView('front');
    this.ui({ card: false, tray: false, cam: false, alarm: false });
    if (this.idx >= this.queue.length && !this.pendingDark) return this.endNight();
    this.setClock(this.idx);
    this.state = 'walk';
    await this.wait(0.8);
    if (tok !== this.flow) return;
    if (this.darkAt.get(this.idx) === 'before' || this.pendingDark) {
      this.darkAt.delete(this.idx); this.pendingDark = false;
      await this.blackout();
      if (tok !== this.flow) return;
      await this.wait(0.8);
      if (tok !== this.flow) return;
    }
    if (this.idx >= this.queue.length) return this.endNight();
    if (this.scareAt.has(this.idx)) {
      const kind = this.scareAt.get(this.idx); this.scareAt.delete(this.idx);
      await this.ambientScare(kind);
      if (tok !== this.flow) return;
    }
    const e = this.queue[this.idx];
    const c = new Customer(this.w, e.ch, { anomaly: e.anomaly, word: e.word });
    c.onArrive = () => this.arrive();
    c.onStep = () => { if (c.group.position.z > -8) this.A.footstep(); };
    this.cur = { e, c, choices: this.makeChoices(e, this.cfg.choices), wrongs: 0, checked: false, sounded: false, parrotUsed: false,
      patience: this.cfg.patience, tellT: this.cfg.tell ? this.cfg.tell * (0.5 + Math.random() * 0.5) : 0, nosignal: false, bangs: 0,
      darkIn: this.darkAt.get(this.idx) === 'during' ? 3 + Math.random() * 4 : 0, flickT: 0 };
    if (this.cur.darkIn) this.darkAt.delete(this.idx);
    this.A.doorbell();
    this.A.setMusic(e.anomaly && this.n > 1 ? 'tense' : 'shop');
  }

  async arrive() {
    const tok = this.flow;
    const cur = this.cur; if (!cur) return;
    const { c, e } = cur;
    this.state = 'arrive';
    c.noteGroup.visible = true; c.noteLift = 0;
    this.A.babble(c.def.voice);
    // the camera sometimes loses its signal on harder nights
    if (this.n >= 4 && Math.random() < 0.22) cur.nosignal = true;
    await this.wait(0.55);
    if (tok !== this.flow) return;
    this.buildCard(); this.buildTray();
    this.state = 'counter';
    this.ui({ card: true, tray: true, cam: true, alarm: true });
    if (e.anomaly && this.up('cat') && Math.random() < 0.75) this.wait(1.2).then(() => { if (tok === this.flow) { this.A.hiss(); this.catPuff = 0.9; } });
    if (this.tutorial) return this.tutorialStep(tok);
    if (cur.nosignal && !this.save.tut.static) { /* explained when they look */ }
  }

  // ---------- night 1 tutorial ----------
  async tutorialStep(tok) {
    const ok = () => tok === this.flow;
    const i = this.idx;
    if (i === 0) {
      this.pointAt($('letters').firstElementChild, 0, 0.6);
      await this.say('t_note'); if (!ok()) return;
      if (!this.cur.tappedLetter) await this.until('letter', 7); if (!ok()) return;
      await this.wait(0.6); if (!ok()) return;
      this.pointAt($('btnSound'), 0.1, 0.55);
      if (!this.cur.sounded) { await this.say('t_blend'); if (!ok()) return; await this.until('sounded', 20); if (!ok()) return; }
      if (!this.cur.sel) {
        this.pointAt($('picks'), 0, 0.3);
        await this.say('t_find'); if (!ok()) return;
        await this.until('picked', 12); if (!ok()) return;
      }
      if (this.cur.sel) {
        this.pointAt($('btnGive'), 0.3, 0.45);
        await this.wait(0.9); if (!ok()) return;
        await this.say('t_give');
      }
    } else if (i === 1 || i === 2) {
      this.cur.needCam = true;   // Give asks them to check the camera first
      this.pointAt($('btnCam'), 0.1, 0.5);
      await this.say('t_cam'); if (!ok()) return;
      if (!this.cur.checked) await this.until('cam'); if (!ok()) return;
      this.pointAt(null);
      await this.wait(1.0); if (!ok()) return;
      if (i === 1) {
        await this.say('t_cam_ok'); if (!ok()) return;
        if (this.view === 'cctv') { this.pointAt($('btnCam'), 0.1, 0.5); await this.until('front', 10); if (!ok()) return; }
        this.pointAt(null);
      } else {
        await this.say('t_monster'); if (!ok()) return;
        this.pointAt($('btnAlarm'), -0.2, 0.5);
        await this.say('t_alarm');
      }
    }
  }

  // ---------- word card ----------
  buildCard() {
    const cur = this.cur, L = $('letters');
    L.innerHTML = '';
    cur.parts = parts(cur.e.word);
    cur.parts.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'gr';
      b.innerHTML = `<span class="txt">${p.g}</span><span class="mark ${p.g.length > 1 ? 'dash' : 'dot'}"></span>`;
      b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); this.A.init(); this.tapLetter(i); });
      L.appendChild(b);
    });
    // re-trigger the pop-in animation
    const paper = $('card').querySelector('.paper');
    paper.style.animation = 'none'; void paper.offsetWidth; paper.style.animation = '';
    $('btnParrot').classList.toggle('hidden', !this.up('parrot'));
    $('btnParrot').style.opacity = 1;
    $('patience').classList.toggle('hidden', !this.cfg.patience || this.tutorial);
  }
  litLetter(i, on) {
    const el = $('letters').children[i];
    if (el) el.classList.toggle('on', on);
  }
  tapLetter(i) {
    const cur = this.cur;
    if (!cur || this.state !== 'counter' || this.dark) return;
    cur.tappedLetter = true;
    this.soundTok = (this.soundTok || 0) + 1;
    [...$('letters').children].forEach((el, k) => el.classList.toggle('on', k === i));
    this.A.say('ph_' + cur.parts[i].ph).then(() => this.litLetter(i, false));
    this.emit('letter');
  }
  async soundOut(model = false) {
    const cur = this.cur;
    if (!cur || (this.state !== 'counter' && !model) || this.dark) return;
    const tok = this.flow, st = this.soundTok = (this.soundTok || 0) + 1;
    const ok = () => tok === this.flow && st === this.soundTok;
    this.A.stopVoice();
    for (let i = 0; i < cur.parts.length; i++) {
      [...$('letters').children].forEach((el, k) => el.classList.toggle('on', k === i));
      const done = await this.A.say('ph_' + cur.parts[i].ph, { gap: 0.32 });
      if (!done || !ok()) { this.litLetter(i, false); return; }
    }
    [...$('letters').children].forEach(el => el.classList.add('on'));
    await this.wait(0.25);
    if (!ok()) return;
    const sayWord = model || this.cfg.auto || cur.wrongs >= 1;
    if (sayWord) await this.A.say('w_' + cur.e.word.w);
    [...$('letters').children].forEach(el => el.classList.remove('on'));
    if (!ok()) return;
    cur.sounded = true;
    this.emit('sounded');
  }
  parrot() {
    const cur = this.cur;
    if (!cur || this.state !== 'counter' || this.dark || !this.up('parrot')) return;
    if (cur.parrotUsed) { this.A.squawk(); return; }
    cur.parrotUsed = true;
    $('btnParrot').style.opacity = 0.4;
    this.A.squawk();
    this.wait(0.35).then(() => this.A.say('w_' + cur.e.word.w));
  }

  // ---------- picture tray ----------
  buildTray() {
    const cur = this.cur, P = $('picks');
    P.innerHTML = '';
    cur.sel = null; cur.selEl = null;
    for (const w of cur.choices) {
      const b = document.createElement('button');
      b.className = 'pic'; b.dataset.w = w.w;
      b.setAttribute('aria-label', w.w);
      b.innerHTML = `<img src="${icon(w.icon)}" alt="">`;
      b.addEventListener('click', () => { this.A.init(); this.selectPic(w, b); });
      P.appendChild(b);
    }
    this.setGive(null);
  }
  // the Give button shows the chosen picture on an open hand
  setGive(w) {
    const b = $('btnGive');
    b.classList.toggle('off', !w);
    b.classList.toggle('pulse', !!w);
    if (w) $('giveItem').src = icon(w.icon);
  }
  selectPic(w, el) {
    const cur = this.cur;
    if (!cur || this.state !== 'counter' || this.dark) return;
    cur.sel = w; cur.selEl = el;
    this.A.pop();
    [...$('picks').children].forEach(b => b.classList.toggle('sel', b === el));
    this.setGive(w);
    this.A.say('w_' + w.w);
    if (this.n <= 2) this.pointAt($('btnGive'), 0.3, 0.45);
    else if (this.handEl && (this.handEl === $('picks') || this.handEl.classList.contains('pic'))) this.pointAt(null);
    this.emit('picked');
  }
  giveSelected() {
    const cur = this.cur;
    if (!cur || this.state !== 'counter' || this.dark) return;
    if (!cur.sel) {
      // nothing chosen yet: nudge them towards the pictures
      this.A.pop();
      const P = $('picks'); P.classList.remove('wiggle'); void P.offsetWidth; P.classList.add('wiggle');
      this.pointAt(P, 0, 0.3);
      return;
    }
    this.give(cur.sel, cur.selEl);
  }
  give(w, el) {
    const cur = this.cur;
    if (!cur || this.state !== 'counter' || this.dark) return;
    if (cur.needCam && !cur.checked) {
      // tutorial: look at the camera before serving
      this.A.hmm(1);
      this.pointAt($('btnCam'), 0.1, 0.5);
      this.say('t_cam');
      return;
    }
    this.A.stopVoice();
    this.pointAt(null);
    this.A.beep();
    this.flyItem(w, el);
    if (cur.e.anomaly) return this.scare(cur.e.monster ? 'word' : 'give');
    if (w.w === cur.e.word.w) return this.success(w);
    this.wrong(w, el);
  }
  flyItem(w, el) {
    const r = el.getBoundingClientRect();
    const img = document.createElement('img'); img.className = 'flyItem'; img.src = icon(w.icon);
    img.style.left = r.left + 'px'; img.style.top = r.top + 'px';
    document.body.appendChild(img);
    const to = this.toScreen(this.cur.c.group.position.clone().add(new THREE.Vector3(0, this.cur.c.def.h * 0.45, 0.25)));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      img.style.left = (to.x - 45) + 'px'; img.style.top = (to.y - 45) + 'px'; img.style.transform = 'scale(.6) rotate(20deg)'; img.style.opacity = 0;
    }));
    setTimeout(() => img.remove(), 900);
  }

  async success(w) {
    const tok = ++this.flow;
    const cur = this.cur, c = cur.c;
    this.state = 'busy';
    this.ui({ card: false, tray: false, cam: false, alarm: false });
    this.setView('front');
    const rec = this.save.words[w.w] ||= [0, 0]; rec[0]++; if (!cur.wrongs) rec[1]++;
    await this.wait(0.45); if (tok !== this.flow) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshBasicMaterial({ map: iconTexture(w.icon), transparent: true, alphaTest: 0.1 }));
    c.noteGroup.visible = false;
    c.holdItem(m);
    c.bounce = 0.9;
    this.A.happy(); this.A.coin(2);
    this.addCoins(cur.wrongs ? 3 : 4, this.toScreen(c.group.position.clone().add(new THREE.Vector3(0, 1.3, 0))));
    await this.say(pick(['good_1', 'good_2', 'good_3', 'good_4']));
    if (tok !== this.flow) return;
    c.leave();
    await this.waitGone(c, tok);
    if (tok !== this.flow) return;
    this.idx++;
    this.nextCustomer();
  }
  async waitGone(c, tok) {
    while (c.state !== 'gone' && tok === this.flow) await this.wait(0.1);
  }
  async wrong(w, el) {
    const tok = this.flow;
    const cur = this.cur, c = cur.c;
    cur.wrongs++;
    el.classList.remove('sel'); el.classList.add('no');
    cur.sel = null; cur.selEl = null; this.setGive(null);
    c.shake = 0.5; this.A.hmm(c.def.voice);
    await this.wait(0.4); if (tok !== this.flow) return;
    await this.say(cur.wrongs === 1 ? 'wrong_1' : 'wrong_2'); if (tok !== this.flow) return;
    if (!this.cfg.auto || cur.wrongs >= 2) {
      await this.say('listen'); if (tok !== this.flow) return;
      await this.soundOut(true); if (tok !== this.flow) return;
      if (cur.wrongs >= 2) {
        const right = [...$('picks').children].find(b => b.dataset.w === cur.e.word.w);
        if (right) this.pointAt(right, 0.1, 0.5);
      }
    }
  }

  // ---------- CCTV ----------
  setView(v) {
    this.view = v;
    $('btnCam').querySelector('img').src = icon(v === 'cctv' ? '2b05' : '1f4fa');
  }
  toggleCam() {
    const cur = this.cur;
    if (!cur || this.state !== 'counter' || this.dark) return;
    this.A.click();
    if (this.view === 'cctv') {
      this.setView('front');
      this.ui({ card: true, tray: true });
      if (this.handEl === $('btnCam') || this.handEl === this.centreMark()) this.pointAt(null);
      this.emit('front');
      return;
    }
    this.setView('cctv');
    this.ui({ card: false, tray: false });
    cur.checked = true;
    this.A.staticBurst(0.25, 0.08);
    if (cur.nosignal) {
      this.pointAt(this.centreMark(), 0, 0);
      if (!this.save.tut.static) { this.save.tut.static = 1; this.persist(); this.wait(0.5).then(() => this.say('t_static')); }
    }
    this.emit('cam');
  }
  bangMonitor() {
    const cur = this.cur;
    if (!cur || !cur.nosignal || this.view !== 'cctv') return false;
    cur.bangs++;
    this.A.bang();
    this.shakeT = 0.25;
    if (cur.bangs >= 2) { cur.nosignal = false; this.A.staticBurst(0.3, 0.1); this.pointAt(null); }
    return true;
  }

  centreMark() {
    let m = document.getElementById('centreMark');
    if (!m) { m = document.createElement('div'); m.id = 'centreMark'; m.style.cssText = 'position:fixed;left:50%;top:48%;width:1px;height:1px;pointer-events:none'; document.body.appendChild(m); }
    return m;
  }

  // ---------- alarm ----------
  async alarm() {
    const cur = this.cur;
    if (!cur || this.state !== 'counter' || this.dark) return;
    const tok = ++this.flow;
    const c = cur.c;
    this.state = 'busy';
    this.pointAt(null);
    this.A.stopVoice();
    this.A.siren();
    this.store.beaconT = 1.8;
    this.alarmPress = 0.3;
    this.ui({ card: false, tray: false, cam: false, alarm: false });
    this.setView('front');
    await this.wait(0.5); if (tok !== this.flow) return;
    if (cur.e.anomaly) {
      c.reveal(); c.noteGroup.visible = false;
      this.A.growl(false); this.A.screech();
      c.wobble = 0.8;
      await this.wait(0.9); if (tok !== this.flow) return;
      c.leave(true);
      this.addCoins(5, this.toScreen(c.group.position.clone().add(new THREE.Vector3(0, 1.3, 0))));
      this.A.coin(3);
      await this.say(pick(['caught_1', 'caught_2'])); if (tok !== this.flow) return;
    } else {
      c.wobble = 0.8; this.A.aww(); c.noteGroup.visible = false;
      await this.wait(0.6); if (tok !== this.flow) return;
      c.leave();
      await this.say('wrong_alarm'); if (tok !== this.flow) return;
    }
    await this.waitGone(c, tok); if (tok !== this.flow) return;
    this.A.setMusic('shop');
    this.idx++;
    this.nextCustomer();
  }

  async timeout() {
    const cur = this.cur;
    if (cur.e.anomaly) return this.scare('wait');
    const tok = ++this.flow;
    this.state = 'busy';
    this.ui({ card: false, tray: false, cam: false, alarm: false });
    this.setView('front');
    cur.c.wobble = 0.8; this.A.aww(); cur.c.noteGroup.visible = false;
    await this.wait(0.5); if (tok !== this.flow) return;
    cur.c.leave();
    await this.say('bye_wait'); if (tok !== this.flow) return;
    await this.waitGone(cur.c, tok); if (tok !== this.flow) return;
    this.idx++;
    this.nextCustomer();
  }

  // ---------- jump scare ----------
  async scare(kind, def) {
    const tok = ++this.flow;
    this.state = 'scare';
    this.pointAt(null);
    this.A.stopVoice();
    this.ui({ card: false, tray: false, cam: false, alarm: false, sw: false });
    this.setView('front');
    const big = this.save.scare !== 'small';
    const c = this.cur && this.cur.c;
    def = def || (c ? c.def : pick(CHARACTERS));
    // reveal at the counter with flickering lights
    if (c && kind !== 'dark') { c.reveal(); c.noteGroup.visible = false; }
    this.A.flickerBuzz(0.7);
    this.flickerT = 0.7;
    this.A.growl(big);
    await this.wait(0.75); if (tok !== this.flow) return;
    // lunge
    const S = $('scare');
    $('scareImg').src = `assets/chars/${def.id}_x_front.webp`;
    S.classList.remove('hidden', 'go'); S.classList.toggle('small', !big);
    void S.offsetWidth; S.classList.add('go');
    if (big) { this.A.scream(); document.body.classList.add('shake'); }
    else this.A.growl(false);
    await this.wait(big ? 0.9 : 1.55); if (tok !== this.flow) return;
    this.A.chomp();
    document.body.classList.remove('shake');
    await this.wait(0.6); if (tok !== this.flow) return;
    if (c && kind !== 'dark') { c.dispose(); if (this.cur && this.cur.c === c) this.cur = null; }
    // lose a heart
    this.hearts = Math.max(0, this.hearts - 1);
    this.renderHearts();
    const hearts = $('hearts').children;
    if (hearts[this.hearts]) hearts[this.hearts].classList.add('pop');
    const bh = document.createElement('img'); bh.id = 'brokenHeart'; bh.src = icon('1f494'); document.body.appendChild(bh);
    await this.say({ give: 'eaten', word: 'eaten_word', wait: 'eaten_wait', dark: 'eaten_dark' }[kind] || 'eaten');
    bh.remove();
    if (tok !== this.flow) return;
    S.classList.add('hidden'); S.classList.remove('go');
    if (kind === 'dark') this.endDark();
    this.store.setPower(1);
    this.A.setMusic('shop');
    if (this.hearts <= 0) return this.gameOver();
    if (kind !== 'dark') { this.idx++; this.nextCustomer(); return; }
    // eaten in the dark: carry on with whoever is at the counter, or bring in the next customer
    if (this.cur && this.cur.c.state === 'idle') {
      this.state = 'counter';
      this.ui({ card: true, tray: true, cam: true, alarm: true });
    } else if (this.cur) {
      this.state = 'walk';
    } else this.nextCustomer();
  }

  // ---------- blackouts ----------
  async blackout() {
    const tok = this.flow;
    const cur = this.cur;
    const atCounter = this.state === 'counter';
    this.state = 'dark';   // nothing can be served once the lights start to flicker
    this.A.stopVoice();
    this.pointAt(null);
    this.setView('front');
    this.ui({ card: false, tray: false, cam: false, alarm: false });
    this.A.flickerBuzz(1.4);
    this.flickerT = 1.4;
    await this.wait(1.4); if (tok !== this.flow) return;
    this.A.powerDown();
    this.A.setMusic('dark');
    this.store.setPower(0);
    document.body.classList.add('dark');
    const need = this.up('lamp') ? 1 : 3;
    const time = Math.max(9, 16 - this.n);
    this.dark = { tok, taps: 0, need, eyeZ: -11.5, speed: 11 / time, done: false, lit: 0 };
    const eyes = this.store.eyes;
    eyes.visible = true; eyes.position.set((Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.45), 1.2, -11.5);
    $('btnSwitch').querySelector('.taps').innerHTML = need > 1 ? range(0, need).map(() => '<i></i>').join('') : '';
    this.ui({ sw: true });
    $('btnSwitch').classList.add('pulse');
    const first = !this.save.tut.dark;
    if (first) { this.save.tut.dark = 1; this.persist(); this.pointAt($('btnSwitch'), 0.1, 0.55); }
    await this.say('t_dark');
    if (this.up('torch') && !this.save.tut.torch && this.dark && !this.dark.done) { this.save.tut.torch = 1; this.persist(); await this.say('t_torch'); }
    // wait until fixed (or eaten)
    while (this.dark && !this.dark.done && tok === this.flow) await this.wait(0.1);
    if (tok !== this.flow) return;
    // lights back on
    this.pointAt(null);
    this.ui({ sw: false });
    this.A.powerUp();
    this.endDark();
    this.A.setMusic('shop');
    if (atCounter && cur && this.cur === cur) {
      this.state = 'counter';
      if (!cur.e.anomaly && Math.random() < this.cfg.swap) {
        // something swapped places in the dark
        cur.e.anomaly = true; cur.c.anomaly = true; cur.c.camAnomalyShown = true; cur.c.refresh();
      }
      this.ui({ card: true, tray: true, cam: true, alarm: true });
      if (this.cfg.swap > 0) await this.say('t_swap');
      else await this.say('dark_fixed');
    } else {
      this.state = 'walk';
      await this.say('dark_fixed');
    }
  }
  flipSwitch() {
    const d = this.dark;
    if (!d || d.done) return;
    d.taps++;
    this.A.switchClick();
    this.flickerT = 0.12;
    const dots = $('btnSwitch').querySelectorAll('.taps i');
    dots.forEach((el, i) => el.classList.toggle('on', i < d.taps));
    $('btnSwitch').classList.remove('wiggle'); void $('btnSwitch').offsetWidth; $('btnSwitch').classList.add('wiggle');
    if (d.taps >= d.need) { d.done = true; this.A.stopVoice(); }
  }
  endDark(silent) {
    this.dark = null;
    this.store.eyes.visible = false;
    document.body.classList.remove('dark');
    $('btnSwitch').classList.remove('pulse');
    this.ui({ sw: false });
    if (!silent) this.store.setPower(1);
  }

  async ambientScare(kind) {
    const tok = this.flow;
    if (kind === 'flicker') { this.A.flickerBuzz(1.1); this.flickerT = 1.1; await this.wait(1.4); return; }
    if (kind === 'knock') { this.A.knock(); await this.wait(1.4); return; }
    // shadow: a monster runs across the back of the shop
    const def = pick(CHARACTERS);
    const c = new Customer(this.w, def, { anomaly: true, word: WORDS[0] });
    c.reveal();
    c.group.position.set(-3.4, 0, -12.6); c.path = [new THREE.Vector3(3.4, 0, -12.6)]; c.speed = 7.5; c.state = 'out';
    c.tint = 0.25;
    this.shadow = c;
    this.A.whoosh();
    while (c.state !== 'gone' && tok === this.flow) await this.wait(0.1);
    c.dispose(); this.shadow = null;
    await this.wait(0.5);
  }

  // ---------- end of night ----------
  async endNight() {
    const tok = ++this.flow;
    this.state = 'end';
    this.ui({ hud: false, card: false, tray: false, cam: false, alarm: false });
    $('clock').textContent = '6 AM';
    const lost = this.maxHearts - this.hearts;
    const stars = lost === 0 ? 3 : lost === 1 ? 2 : 1;
    const bonus = 3 + this.hearts * 2;
    this.addCoins(bonus);
    this.save.stars[this.n] = Math.max(this.save.stars[this.n] || 0, stars);
    this.save.unlocked = Math.max(this.save.unlocked, this.n + 1);
    if (this.n === 1) this.save.tut.n1 = 1;
    this.persist();
    $('endText').textContent = '6 AM';
    $('endCoins').textContent = this.coinsNight;
    const row = $('endStars'); row.innerHTML = '';
    for (let i = 0; i < 3; i++) { const s = document.createElement('img'); s.src = icon('2b50'); s.className = 'off'; row.appendChild(s); }
    this.screen('sEnd');
    this.A.setMusic('shop');
    this.A.happy();
    for (let i = 0; i < stars; i++) {
      await this.wait(0.35); if (tok !== this.flow) return;
      row.children[i].className = 'pop'; this.A.coin(1);
    }
    this.say('night_done');
  }
  gameOver() {
    this.flow++;
    this.state = 'over';
    this.clearCustomer();
    this.ui({ hud: false, card: false, tray: false, cam: false, alarm: false, sw: false });
    this.persist();
    this.screen('sOver');
    this.say('game_over');
  }

  clearCustomer() {
    if (this.cur) { this.cur.c.dispose(); this.cur = null; }
    if (this.demo) { this.demo.c.dispose(); this.demo = null; }
    if (this.shadow) { this.shadow.dispose(); this.shadow = null; }
    $('scare').classList.add('hidden');
    document.body.classList.remove('shake');
  }

  // ---------- 3D clicks ----------
  click3d(id) {
    this.A.init();
    if (id === 'monitor') { if (this.view === 'cctv' && this.bangMonitor()) return; this.toggleCam(); }
    else if (id === 'alarm') this.alarm();
    else if (id === 'parrot') this.parrot();
    else if (id === 'cat') { this.A.meow(); }
    else if (id === 'note') this.soundOut();
    else if (id === 'screen' && this.view === 'cctv') { if (!this.bangMonitor()) this.toggleCam(); }
  }

  // ---------- per frame ----------
  update(dt, t) {
    const S = this.store, cur = this.cur;
    // flicker effects
    if (this.flickerT > 0) {
      this.flickerT -= dt;
      if (!this.dark) S.setPower(this.flickerT > 0 ? (Math.random() < 0.5 ? 0.08 : 1) : 1);
      else S.setPower(this.flickerT > 0 ? (Math.random() < 0.5 ? 0.35 : 0) : 0);
    }
    if (this.alarmPress > 0) { this.alarmPress -= dt; S.alarmDome.scale.y = this.alarmPress > 0 ? 0.4 : 1; }
    if (this.catPuff > 0) { this.catPuff -= dt; S.deco.cat.scale.setScalar(1 + Math.sin(this.catPuff * 30) * 0.12); } else S.deco.cat.scale.setScalar(1);
    // CCTV feed
    let noise = Math.max(0.05, (this.cfg ? this.cfg.noise : 0.15) - 0.13 * this.up('camera'));
    if (this.view === 'cctv') noise *= 0.85;
    S.cctvU.noise.value = noise;
    S.cctvU.nosignal.value = cur && cur.nosignal && this.state === 'counter' ? 1 : 0;
    if (this.camGlitch > 0) { this.camGlitch -= dt; S.cctvU.glitch.value = 1; } else S.cctvU.glitch.value = this.dark ? 0.3 : 0;
    // demo customer on the title screen
    if (this.demo) {
      const d = this.demo; d.c.update(dt, t, this.w.camera, S.cctvCam);
    }
    if (this.shadow) this.shadow.update(dt, t, this.w.camera, S.cctvCam);
    if (cur) {
      const c = cur.c;
      // linear colour: 0.012 shows as roughly 12% brightness on screen
      c.tint = this.dark ? (this.w.torchOn(c) ? 0.6 : 0.012) : S.power < 0.5 ? 0.05 : 1;
      c.update(dt, t, this.w.camera, S.cctvCam);
      if (this.state === 'counter' && !this.dark) {
        // easy nights: the CCTV picture glitches while a monster is at the counter (never the monster itself)
        if (cur.e.anomaly && this.cfg.tell) {
          cur.tellT -= dt;
          if (cur.tellT <= 0) {
            cur.tellT = this.cfg.tell * (0.7 + Math.random() * 0.6);
            this.camGlitch = 0.35;
            if (this.view === 'cctv') this.A.staticBurst(0.15, 0.05);
          }
        }
        // hard nights: the disguise sometimes fools the camera too
        if (cur.e.anomaly && this.cfg.noise >= 0.45) {
          cur.flickT -= dt;
          if (cur.flickT <= 0) {
            const visible = 0.62 + 0.15 * this.up('camera');
            c.camAnomalyShown = Math.random() < visible;
            cur.flickT = c.camAnomalyShown ? 0.6 + Math.random() * 1.2 : 0.25 + Math.random() * 0.4;
            c.refresh();
          }
        }
        // patience
        if (this.cfg.patience && !this.tutorial) {
          cur.patience -= dt;
          $('patience').firstElementChild.style.transform = `scaleX(${Math.max(0, cur.patience / this.cfg.patience)})`;
          if (cur.patience <= 0) { this.timeout(); }
        }
        // a blackout while they wait
        if (cur.darkIn > 0) {
          cur.darkIn -= dt;
          if (cur.darkIn <= 0 && this.view === 'front') { cur.darkIn = 0; this.blackout(); }
          else if (cur.darkIn <= 0) cur.darkIn = 0.5;
        }
      }
    }
    // eyes creeping up the aisle
    const d = this.dark;
    if (d && !d.done && this.state !== 'scare') {
      const eyes = S.eyes;
      const lit = this.w.torchOnPoint(eyes.position);
      d.eyeZ += (lit ? -d.speed * 1.6 : d.speed) * dt;
      d.eyeZ = Math.max(-12.5, d.eyeZ);
      eyes.position.z = d.eyeZ;
      eyes.position.y = 1.2 + Math.sin(t * 3) * 0.04;
      eyes.children.forEach(e => { e.lookAt(this.w.camera.position); e.scale.setScalar(lit ? 0.7 : 1 + Math.sin(t * 8) * 0.06); });
      if (Math.random() < dt * 0.9) this.A.heartbeat();
      if (d.eyeZ > -0.2) { d.done = true; this.store.eyes.visible = false; this.scare('dark', pick(CHARACTERS)); }
    }
    // CCTV overlay clock text once a second
    if (Math.floor(t) !== this._ovSec) {
      this._ovSec = Math.floor(t);
      const h = this.clockHour || 0, m = Math.floor((t * 3) % 60);
      S.drawOverlay(`${String(h === 0 ? 12 : h).padStart(2, '0')}:${String(m).padStart(2, '0')} AM`, this._ovSec % 2 === 0, cur && cur.nosignal && this.state === 'counter');
    }
    if (this.handEl) this.placeHand();
    if (this.shakeT > 0) this.shakeT -= dt;
    // debug panel
    if (this.w.debug) {
      $('debug').textContent = `night ${this.n} idx ${this.idx} state ${this.state} view ${this.view}\n` +
        (cur ? `${cur.c.def.id} ${cur.e.word.w}${cur.e.monster ? ' (monster word)' : ''} anomaly=${cur.e.anomaly} c.state=${cur.c.state}` : '') +
        (this.dark ? `\ndark taps ${this.dark.taps}/${this.dark.need} eyes ${this.dark.eyeZ.toFixed(1)}` : '');
    }
  }
}
