// NONGKI! page: lobby, table, bots. Engine and Bot come from engine.js and bot.js.
{
  const E = window.Engine, B = window.Bot;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const BOT_NAMES = ['Bang Jago', 'Mas Kopi', 'Cak Udin', 'Neng Ica', 'Om Bewok'];
  const AV_COL = ['#ffd23f', '#ff8fab', '#7bdff2', '#b2f7ef', '#f7a072', '#cdb4db'];
  let ME = 0; // my seat: 0 solo/host, the host's choice for a friend

  const PRESETS = {
    'No Mercy': E.DEFAULT_CONFIG.counts,
    'Santai': { num: 2, skip: 3, rev: 3, d2: 3, d4: 1, discard: 3, skipall: 1, wrd4: 4, wd6: 2, wd10: 0, roulette: 4 },
    'Brutal': { num: 2, skip: 3, rev: 3, d2: 4, d4: 3, discard: 3, skipall: 2, wrd4: 12, wd6: 8, wd10: 8, roulette: 10 },
  };
  const MAX = { num: 4, skip: 8, rev: 8, d2: 8, d4: 8, discard: 8, skipall: 8, wrd4: 24, wd6: 24, wd10: 24, roulette: 24 };
  const SAMPLE = { num: { c: 'b', k: 'num', v: 5 }, skip: { c: 'r', k: 'skip' }, rev: { c: 'g', k: 'rev' }, d2: { c: 'y', k: 'd2' }, d4: { c: 'b', k: 'd4' }, discard: { c: 'r', k: 'discard' }, skipall: { c: 'g', k: 'skipall' }, wrd4: { c: 'w', k: 'wrd4' }, wd6: { c: 'w', k: 'wd6' }, wd10: { c: 'w', k: 'wd10' }, roulette: { c: 'w', k: 'roulette' } };

  // ---------- card drawing ----------
  const SVG = {
    skip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2"><circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/></svg>',
    rev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h13l-4-4M20 15H7l4 4"/></svg>',
    skipall: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="5.5"/><path d="M8 16 16 8"/></svg>',
    discard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><rect x="3" y="7" width="9" height="13" rx="2"/><rect x="8" y="5" width="9" height="13" rx="2"/><rect x="13" y="3" width="8" height="13" rx="2" fill="currentColor"/></svg>',
    roulette: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fff"/><path d="M12 12V2a10 10 0 0 1 10 10z" fill="#e5383b"/><path d="M12 12h10a10 10 0 0 1-10 10z" fill="#f7b801"/><path d="M12 12v10A10 10 0 0 1 2 12z" fill="#2fa84f"/><path d="M12 12H2A10 10 0 0 1 12 2z" fill="#1f7ae0"/><circle cx="12" cy="12" r="3" fill="#24112a"/></svg>',
  };
  function glyph(c, corner) {
    if (c.k === 'num') return String(c.v);
    if (SVG[c.k]) return SVG[c.k];
    const v = E.drawVal(c);
    return '+' + v;
  }
  function cardHTML(c, extra = '', attrs = '') {
    if (!c) return '';
    const g = c.k === 'wrd4' ? `<span>+4</span><span class="rv">${SVG.rev}</span>` : glyph(c);
    const small = E.drawVal(c) >= 10 ? ' sm' : '';
    return `<div class="card ${c.c} k-${c.k} ${extra}" ${attrs} title="${esc(E.cardName(c))}"><div class="f"><div class="gl${small}">${g}</div></div><span class="cn a">${glyph(c, 1)}</span><span class="cn b">${glyph(c, 1)}</span></div>`;
  }
  const backHTML = (extra = '') => `<div class="card back ${extra}"><div class="f"><div class="gl">NONGKI!</div></div></div>`;

  // ---------- sound (made in the browser, no files) ----------
  let actx = null, muted = false;
  try { muted = localStorage.getItem('nongki.mute') === '1'; } catch (e) { /* ignore */ }
  addEventListener('pointerdown', () => {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume();
  }, true);
  function noise(dur) {
    const b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = actx.createBufferSource(); src.buffer = b; return src;
  }
  function tone(fr, at, len, type, vol) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(fr, at);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(actx.destination); o.start(at); o.stop(at + len + 0.02);
  }
  function sfx(kind, delay = 0) {
    if (muted || !actx || actx.state !== 'running') return;
    const t = actx.currentTime + delay / 1000;
    const g = actx.createGain(), f = actx.createBiquadFilter();
    if (kind === 'win') { // bright fanfare: rising arpeggio, then a held chord with sparkle
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((fr, i) => tone(fr, t + i * 0.11, 0.16, 'square', 0.12));
      [523.25, 659.25, 783.99, 1046.5].forEach((fr) => tone(fr, t + 0.48, 0.9, 'triangle', 0.13));
      for (let i = 0; i < 6; i++) tone(2093 + i * 260, t + 0.55 + i * 0.07, 0.08, 'sine', 0.05);
      return;
    }
    if (kind === 'ko') { // sad trombone "wah wah wah waaah" plus a thud
      const steps = [[311, 0.0, 0.32], [293.7, 0.36, 0.32], [277.2, 0.72, 0.32], [261.6, 1.08, 1.0]];
      steps.forEach(([fr, at, len], i) => {
        const o = actx.createOscillator(), lp = actx.createBiquadFilter(), og = actx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(fr, t + at);
        if (i === 3) { o.frequency.linearRampToValueAtTime(fr * 0.94, t + at + len); const lfo = actx.createOscillator(), lg = actx.createGain(); lfo.frequency.value = 6; lg.gain.value = 5; lfo.connect(lg).connect(o.frequency); lfo.start(t + at); lfo.stop(t + at + len); }
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t + at); lp.frequency.linearRampToValueAtTime(1300, t + at + 0.08); lp.frequency.linearRampToValueAtTime(600, t + at + len);
        og.gain.setValueAtTime(0.0001, t + at); og.gain.exponentialRampToValueAtTime(0.22, t + at + 0.04); og.gain.setValueAtTime(0.22, t + at + len - 0.08); og.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
        o.connect(lp).connect(og).connect(actx.destination); o.start(t + at); o.stop(t + at + len + 0.02);
      });
      const o = actx.createOscillator(), og = actx.createGain();
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
      og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(og).connect(actx.destination); o.start(t); o.stop(t + 0.32);
      return;
    }
    if (kind === 'draw') { // soft swish as a card slides off the pile
      const n = noise(0.18); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(5000, t + 0.15);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      n.connect(f).connect(g).connect(actx.destination); n.start(t); n.stop(t + 0.2);
    } else { // card slapped on the table
      const n = noise(0.12); f.type = 'lowpass'; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.1);
      g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      n.connect(f).connect(g).connect(actx.destination); n.start(t); n.stop(t + 0.13);
      const o = actx.createOscillator(), og = actx.createGain();
      o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.08);
      og.gain.setValueAtTime(0.4, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(og).connect(actx.destination); o.start(t); o.stop(t + 0.1);
    }
  }

  // ---------- settings ----------
  function loadLS(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function saveLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }

  let app = {
    screen: 'lobby',
    name: loadLS('nongki.name', ''),
    bots: loadLS('nongki.bots', 3),
    cfg: Object.assign({}, E.DEFAULT_CONFIG, loadLS('nongki.cfg', {})),
    S: null,
  };
  app.cfg.counts = Object.assign({}, E.DEFAULT_CONFIG.counts, app.cfg.counts);

  const OPTS = [
    { k: 'hand', label: 'Kartu awal', sub: 'Dibagikan ke tiap pemain', min: 3, max: 15 },
    { k: 'mercy', label: 'Batas tumbang', sub: 'Tereliminasi kalau pegang sebanyak ini', min: 10, max: 60 },
    { k: 'target', label: 'Target poin', sub: 'Menang game', min: 100, max: 5000, stepBy: 100 },
    { k: 'mercyOn', label: 'Aturan tumbang (mercy)', bool: true },
    { k: 'mercyEnd', label: 'Ada yang tumbang = ronde langsung selesai (kartu paling sedikit yang menang)', bool: true },
    { k: 'stack', label: 'Boleh numpuk kartu tambah', bool: true },
    { k: 'sevenZero', label: '7 tukar kartu, 0 oper kartu', bool: true },
    { k: 'twins', label: 'Kartu kembar boleh keluar bareng', bool: true },
    { k: 'forcePlay', label: 'Wajib main kalau punya kartu yang bisa dimainkan (matikan = boleh bohong)', bool: true },
  ];

  function renderLobby() {
    $('name').value = app.name;
    $('botSeg').innerHTML = [1, 2, 3, 4, 5].map((n) => `<button type="button" data-bots="${n}" aria-pressed="${app.bots === n}">${n}</button>`).join('');
    const c = app.cfg.counts;
    $('counts').innerHTML = Object.keys(E.KINDS).map((k) => {
      const K = E.KINDS[k];
      const per = K.per === 'number' ? 'per angka, per warna' : K.per === 'color' ? 'per warna' : 'total di dek';
      return `<div class="opt">${cardHTML(Object.assign({ id: -1 }, SAMPLE[k]))}<div class="lbl">${esc(K.label)}<small>${per}</small></div>
        <div class="step"><button type="button" data-cnt="${k}" data-d="-1" aria-label="Kurangi ${esc(K.label)}">−</button><output>${c[k]}</output><button type="button" data-cnt="${k}" data-d="1" aria-label="Tambah ${esc(K.label)}">+</button></div></div>`;
    }).join('');
    $('rulesOpts').innerHTML = OPTS.map((o) => o.bool
      ? `<label class="tog"><input type="checkbox" id="opt-${o.k}" data-opt="${o.k}" ${app.cfg[o.k] ? 'checked' : ''}><span class="lbl">${esc(o.label)}</span></label>`
      : `<div class="opt"><div class="lbl">${esc(o.label)}<small>${esc(o.sub)}</small></div><div class="step"><button type="button" data-num="${o.k}" data-d="-1" aria-label="Kurangi">−</button><output style="width:48px">${app.cfg[o.k]}</output><button type="button" data-num="${o.k}" data-d="1" aria-label="Tambah">+</button></div></div>`).join('');
    $('rulesOpts').insertAdjacentHTML('beforeend', `<label class="tog"><input type="checkbox" id="opt-tap" ${tapPlay ? 'checked' : ''}><span class="lbl">Tap kartu untuk main (bawaan: seret ke tengah meja)</span></label>`);
    $('presets').innerHTML = Object.keys(PRESETS).map((p) => `<button type="button" data-preset="${esc(p)}" aria-pressed="${JSON.stringify(PRESETS[p]) === JSON.stringify(c)}">${esc(p)}</button>`).join('');
    $('deckTotal').textContent = E.deckSize(c);
  }

  function renderFan() {
    const cards = [{ c: 'r', k: 'num', v: 7 }, { c: 'y', k: 'd2' }, { c: 'w', k: 'wd10' }, { c: 'g', k: 'skipall' }, { c: 'b', k: 'num', v: 0 }];
    $('fan').innerHTML = cards.map((c, i) => cardHTML(Object.assign({ id: -1 }, c), '', `style="transform:translateX(-50%) rotate(${(i - 2) * 14}deg)"`)).join('');
  }

  function saveCfg() { saveLS('nongki.cfg', app.cfg); saveLS('nongki.bots', app.bots); }

  $('lobby').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.bots) { app.bots = +b.dataset.bots; }
    else if (b.dataset.cnt) { const k = b.dataset.cnt; app.cfg.counts[k] = Math.max(0, Math.min(MAX[k], app.cfg.counts[k] + +b.dataset.d)); }
    else if (b.dataset.num) { const o = OPTS.find((x) => x.k === b.dataset.num); app.cfg[o.k] = Math.max(o.min, Math.min(o.max, app.cfg[o.k] + (+b.dataset.d) * (o.stepBy || 1))); }
    else if (b.dataset.preset) { app.cfg.counts = Object.assign({}, PRESETS[b.dataset.preset]); }
    else return;
    saveCfg(); renderLobby(); snap();
  });
  $('lobby').addEventListener('change', (e) => {
    if (e.target.id === 'opt-tap') { tapPlay = e.target.checked; saveLS('nongki.tap', tapPlay); return; }
    const k = e.target.dataset.opt;
    if (k) { app.cfg[k] = e.target.checked; saveCfg(); snap(); }
  });
  $('name').addEventListener('input', (e) => { app.name = e.target.value; saveLS('nongki.name', app.name); });

  $('startForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const need = (app.bots + 1) * app.cfg.hand + 10;
    const have = E.deckSize(app.cfg.counts);
    if (have < need) { toast(`Dek terlalu sedikit: ${have} kartu, butuh minimal ${need}.`); return; }
    const players = [{ name: app.name.trim() || 'Kamu', bot: false }];
    const pool = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < app.bots; i++) players.push({ name: pool[i], bot: true });
    app.S = E.newGame(app.cfg, players, (Math.random() * 2 ** 31) | 0);
    lastFx = 0; prevCounts = null; view = null;
    app.screen = 'game';
    show();
  });

  // ---------- game ----------
  let timers = [];
  let lastLogSeq = 0;
  let pending = false; // human is choosing color/target
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function send(pi, a) {
    if (ON.mode === 'client') { if (pi === ME) netAct(a); return true; }
    const r = E.apply(app.S, pi, a);
    if (!r.ok) { if (pi === ME) toast(r.err); return false; }
    app.S = r.state;
    renderGame();
    schedule();
    snap();
    if (ON.mode === 'host') hostBroadcast();
    return true;
  }
  const autoSeat = (i) => app.S.players[i].bot || (ON.mode === 'host' && isOffline(i));

  function schedule() {
    clearTimers();
    const s = app.S;
    if (!s) return;
    if (s.phase === 'over') { later(showResult, 900 + Math.max(0, fxBusyUntil - Date.now())); return; }
    if (ON.mode === 'client') {
      if (s.phase === 'roulette' && s.cur === ME && !pending) {
        pending = true;
        later(() => chooseColor('Roulette warna!', 'Pilih warna. Kamu buka kartu terus sampai ketemu warna ini.', false).then((c) => { pending = false; send(ME, { t: 'roulette', color: c }); }), Math.max(0, fxBusyUntil - Date.now()));
      }
      return;
    }
    // Bots try to catch someone who forgot UNO.
    if (s.unoWindow != null) {
      s.players.forEach((p, i) => {
        if (!p.bot || p.out || i === s.unoWindow) return;
        const chance = s.unoWindow === ME ? 0.45 : 0.3;
        if (Math.random() < chance) later(() => { if (app.S.unoWindow === s.unoWindow) send(i, { t: 'catch', target: s.unoWindow }); }, 700 + Math.random() * 900);
      });
    }
    const cur = s.players[s.cur];
    const fxWait = Math.max(0, fxBusyUntil - Date.now());
    if (autoSeat(s.cur)) {
      const delay = fxWait + (s.unoWindow === ME ? 1700 : 950) + Math.random() * 350;
      later(() => {
        const acts = B.decide(app.S, app.S.cur);
        const who = app.S.cur;
        acts.forEach((a, n) => later(() => send(who, a), n * 350));
      }, delay);
    } else if (s.phase === 'roulette' && s.cur === ME && !pending) {
      pending = true;
      later(() => chooseColor('Roulette warna!', 'Pilih warna. Kamu buka kartu terus sampai ketemu warna ini.', false).then((c) => { pending = false; send(ME, { t: 'roulette', color: c }); }), fxWait);
    }
  }

  function seatHTML(p, i, s) {
    const turn = s.phase !== 'over' && s.cur === i;
    const n = Math.min(p.hand.length, 8);
    const mini = Array.from({ length: n }, () => backHTML()).join('');
    let tags = '';
    if (p.out) tags += '<span class="badge" style="background:#999">Tumbang</span>';
    else if (ON.mode === 'host' ? isOffline(i) : p.offline) tags += '<span class="badge" style="background:#ff8fab">Putus</span>';
    else if (p.hand.length === 1 && p.uno) tags += '<span class="badge">UNO</span>';
    const catchBtn = '';
    return `<div class="seat ${turn ? 'turn' : ''} ${p.out ? 'out' : ''}" data-seat="${i}"><div class="av" style="background:${AV_COL[i % AV_COL.length]}">${esc(p.name.slice(0, 1).toUpperCase())}</div>
      <div><div class="nm">${esc(p.name)} ${tags}</div><div class="ct"><b>${p.hand.length}</b> kartu<span class="pt"> · ${p.score} poin</span></div><div class="mini">${mini}</div></div>${catchBtn}</div>`;
  }

  function renderGame() {
    const s = app.S;
    if (!s) return;
    if (s.fx && s.fx.id !== lastFx) { lastFx = s.fx.id; playFx(s.fx.list, s); }
    const me = s.players[ME];
    $('roundInfo').textContent = `Ronde ${s.round}`;
    const ARW = `<span class="arr ${s.dir === 1 ? '' : 'l'}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg></span>`;
    const seatOrder = []; for (let i = 1; i < s.players.length; i++) seatOrder.push((ME + i) % s.players.length);
    const hands = view || s.players.map((p) => p.hand);
    $('seats').innerHTML = `<div class="in"><span class="youchip">Kamu</span>${ARW}${seatOrder.map((i) => seatHTML(Object.assign({}, s.players[i], { hand: hands[i] }), i, s) + ARW).join('')}<span class="youchip">Kamu</span></div>`;
    $('orbit').classList.toggle('l', s.dir !== 1);
    const turnSeat = document.querySelector('.seat.turn');
    if (turnSeat) { const box = $('seats'), r = turnSeat.getBoundingClientRect(), br = box.getBoundingClientRect(); if (r.left < br.left || r.right > br.right) box.scrollLeft += r.left - br.left - (br.width - r.width) / 2; }

    const t = E.top(s);
    const fresh = t.id !== renderGame.lastTop;
    if (fresh && renderGame.lastTop != null) sfx('play');
    renderGame.lastTop = t.id;
    const cc = { r: 'var(--r)', y: 'var(--y)', g: 'var(--g)', b: 'var(--b)' }[s.color];
    $('discard').innerHTML = `<span class="ring" style="--cc:${cc}"></span>${cardHTML(t, fresh ? 'pop' : '')}${s.stack > 0 ? `<span class="stackb">+${s.stack}</span>` : ''}`;
    const myTurn = s.phase === 'play' && s.cur === ME && !me.out && !s.sync;
    $('drawBtn').innerHTML = backHTML() + backHTML();
    const forced = s.cfg.forcePlay && s.stack === 0 && myTurn && E.playable(s, ME).length > 0;
    const canDraw = myTurn && s.mustPlay == null && !forced;
    $('drawBtn').disabled = !canDraw;
    $('drawBtn').classList.toggle('can', canDraw);
    $('drawLabel').textContent = `${s.draw.length} kartu`;
    $('dirInfo').innerHTML = `Warna: ${E.COLOR_NAME[s.color]} · Arah ${ARW}`;

    const last = s.log[s.log.length - 1];
    $('banner').textContent = last ? last.text : '';
    $('logbox').innerHTML = s.log.slice().reverse().map((l) => `<div>${esc(l.text)}</div>`).join('');

    let st = '';
    if (me.out) st = 'Kamu tumbang. Tonton sampai ronde selesai.';
    else if (s.phase === 'over') st = `${s.players[s.winner].name} menang ronde!`;
    else if (s.sync) st = 'Mengirim ke host...';
    else if (s.phase === 'roulette') st = s.cur === ME ? 'Pilih warna roulette.' : `${s.players[s.cur].name} kena roulette...`;
    else if (myTurn && s.stack > 0) st = `Kena +${s.stack}! Balas dengan kartu tambah, atau terima.`;
    else if (myTurn) st = tapPlay ? 'Giliranmu!' : 'Giliranmu! Seret kartu ke tengah meja.';
    else st = `Giliran ${s.players[s.cur].name}...`;
    $('status').textContent = st;
    $('status').classList.toggle('me', myTurn);

    $('takeBtn').textContent = s.stack > 0 ? `Terima +${s.stack}` : 'Ambil 1 & lewat';
    $('takeBtn').disabled = !canDraw;

    const reach1 = myTurn && E.playable(s, ME).some((c) => me.hand.length - 1 - (s.mustPlay == null ? E.twinsOf(s, ME, c).length : 0) <= 1);
    const canUno = !me.out && s.phase !== 'over' && !me.uno && (me.hand.length === 1 || (me.hand.length >= 2 && reach1));
    $('unoBtn').disabled = !canUno && !(me.uno && me.hand.length <= 2);
    $('unoBtn').classList.toggle('on', me.uno && me.hand.length <= 2);
    $('unoBtn').textContent = me.uno && me.hand.length <= 2 ? 'UNO! ✓' : 'UNO!';
    const cw = s.unoWindow;
    $('catchBtn').classList.toggle('hide', !(cw != null && cw !== ME && !me.out && s.phase !== 'over'));
    if (cw != null && cw !== ME) { $('catchBtn').textContent = `Tangkap ${s.players[cw].name}!`; $('catchBtn').dataset.catch = cw; }

    const order = { r: 0, y: 1, g: 2, b: 3, w: 4 };
    const hand = hands[ME].slice().sort((a, b) => order[a.c] - order[b.c] || (a.k === 'num' ? a.v : 20) - (b.k === 'num' ? b.v : 20) || a.k.localeCompare(b.k));
    const newIds = flyCards(s);
    const wait0 = Math.max(0, fxBusyUntil - Date.now());
    const sl = $('hand').scrollLeft;
    $('hand').innerHTML = '<div class="in">' + hand.map((c) => {
      const ok = myTurn && E.canPlay(s, ME, c);
      const nw = newIds.has(c.id) ? ' new' : '';
      return cardHTML(c, (myTurn ? (ok ? 'ok' : 'no') : '') + nw, `data-card="${c.id}" ${ok ? 'role="button" tabindex="0"' : ''} ${nw ? `style="animation-delay:${Math.min(wait0, 1200) + 380}ms"` : ''}`);
    }).join('') + '</div>';
    $('hand').scrollLeft = sl;
  }

  async function playCard(id) {
    const s = app.S;
    if (pending || !s || s.sync) return;
    const card = s.players[ME].hand.find((c) => c.id === id);
    if (!card || !E.canPlay(s, ME, card)) return;
    const a = { t: 'play', card: id };
    pending = true;
    try {
      const tw = s.mustPlay == null ? E.twinsOf(s, ME, card) : [];
      if (tw.length) {
        const note = card.k === 'discard'
          ? 'Mau keluarkan kartu Buang lain bareng? Kalau iya, efek buang warna hilang. Tidak pilih apa-apa = pakai efek buang warna.'
          : 'Tap kartu sesuai urutan keluarnya. Kartu pertama sudah kartu yang kamu pilih, kartu terakhir jadi paling atas.';
        const ids = await pickOrder('Kartu kembar!', note, card, tw);
        if (ids.length) a.extra = ids;
      }
      if (card.k === 'discard' && !a.extra) {
        const pool = s.players[ME].hand.filter((c) => c.id !== card.id && c.c === card.c);
        a.discard = pool.length ? await pickCards('Buang kartu', 'Pilih kartu yang ikut dibuang.', pool, true, 'Buang') : [];
      }
      if (E.isWild(card) && card.k !== 'roulette') a.color = await chooseColor('Pilih warna', 'Warna berikutnya yang harus diikuti.', true);
      if (s.cfg.sevenZero && card.k === 'num' && card.v === 7) {
        const others = s.players.map((p, i) => ({ p, i })).filter((o) => o.i !== ME && !o.p.out);
        a.target = others.length === 1 ? others[0].i : await chooseTarget(others);
        const q = s.players[a.target];
        await confirmBox('Yakin tukar?', `Kartumu (${s.players[ME].hand.length - 1 - (a.extra || []).length}) ditukar dengan kartu ${q.name} (${q.hand.length}).`, 'Tukar!');
      }
      if (s.cfg.sevenZero && card.k === 'num' && card.v === 0) {
        const n = 1 + (a.extra || []).length;
        await confirmBox('Yakin oper?', `Semua pemain oper kartu ke pemain berikutnya${n > 1 ? ` sebanyak ${n} kali` : ''}.`, 'Oper!');
      }
    } catch (e) { pending = false; return; }
    pending = false;
    // Online, the host resends the table every few seconds, so compare the turn, not the object.
    if (!sameTurn(s) || !app.S.players[ME].hand.some((c) => c.id === id)) { toast('Meja berubah, coba lagi.'); return; }
    send(ME, a);
  }

  function sameTurn(s) { const n = app.S; return !!n && n.round === s.round && n.turnNo === s.turnNo && n.cur === s.cur && n.phase === s.phase; }
  let tapPlay = loadLS('nongki.tap', false);
  $('hand').addEventListener('click', (e) => { if (!tapPlay) return; const c = e.target.closest('[data-card]'); if (c) playCard(+c.dataset.card); });
  $('hand').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { const c = e.target.closest('[data-card]'); if (c) { e.preventDefault(); playCard(+c.dataset.card); } } });
  async function takeCards() {
    const s = app.S;
    if (pending || !s || s.sync) return;
    if (s.stack > 0) {
      pending = true;
      try { await confirmBox(`Terima +${s.stack}?`, `Kamu akan ambil ${s.stack} kartu dan kehilangan giliran.`, `Ambil ${s.stack} kartu`); }
      catch (e) { pending = false; return; }
      pending = false;
      if (!sameTurn(s) || app.S.stack !== s.stack) return;
    }
    send(ME, { t: 'draw' });
  }
  $('drawBtn').addEventListener('click', takeCards);
  $('takeBtn').addEventListener('click', takeCards);
  $('unoBtn').addEventListener('click', () => send(ME, { t: 'uno' }));
  $('passBtn').addEventListener('click', () => send(ME, { t: 'pass' }));
  // Hand gestures: drag a playable card up onto the table to play it (touch or mouse);
  // drag sideways to scroll the hand (mouse; touch scrolls natively); tap still plays.
  {
    const h = $('hand');
    let down = null, moved = false, drag = null;
    const dropZone = () => $('discard').getBoundingClientRect();
    // Must reach the middle of the table; short of that the drag is cancelled.
    const overTable = (y) => { const m = $('game').querySelector('.mid').getBoundingClientRect(); return y <= m.top + m.height * 0.6; };
    h.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.card.ok');
      down = { x: e.clientX, y: e.clientY, sl: h.scrollLeft, card: c, id: e.pointerId, mouse: e.pointerType === 'mouse' };
      moved = false;
    });
    addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!drag && down.card && !pending && dy < -12 && Math.abs(dy) > Math.abs(dx)) {
        // start dragging this card
        const r = down.card.getBoundingClientRect();
        const g = down.card.cloneNode(true);
        g.classList.remove('ok', 'new', 'no');
        g.classList.add('ghost');
        g.style.cssText = `--w:${r.width}px;position:fixed;left:${r.left}px;top:${r.top}px;margin:0;z-index:30;pointer-events:none;width:${r.width}px;height:${r.height}px`;
        document.body.appendChild(g);
        down.card.style.opacity = '.25';
        drag = { g, ox: down.x - r.left, oy: down.y - r.top, cardId: +down.card.dataset.card, src: down.card };
        moved = true;
        try { h.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      }
      if (drag) {
        e.preventDefault();
        const x = e.clientX - drag.ox, y = e.clientY - drag.oy;
        const tilt = Math.max(-14, Math.min(14, (e.clientX - (drag.lx || e.clientX)) * 1.5));
        drag.lx = e.clientX;
        drag.g.style.transform = `translate(${x - parseFloat(drag.g.style.left)}px,${y - parseFloat(drag.g.style.top)}px) rotate(${tilt}deg) scale(1.08)`;
        $('discard').classList.toggle('hot', overTable(e.clientY));
        return;
      }
      if (down.mouse) { if (Math.abs(dx) > 6) moved = true; h.scrollLeft = down.sl - dx; }
    }, { passive: false });
    const finish = (e) => {
      if (!down || (e && e.pointerId !== down.id)) return;
      const d = drag; down = null; drag = null;
      $('discard').classList.remove('hot');
      if (!d) return;
      const ok = e && e.type === 'pointerup' && overTable(e.clientY);
      const gr = d.g.getBoundingClientRect();
      const to = ok ? dropZone() : d.src.getBoundingClientRect();
      const an = d.g.animate([{ transform: d.g.style.transform }, { transform: `translate(${to.left + to.width / 2 - gr.width / 2 - parseFloat(d.g.style.left)}px,${to.top + to.height / 2 - gr.height / 2 - parseFloat(d.g.style.top)}px) rotate(${ok ? -6 : 0}deg) scale(${ok ? 1 : 0.95})` }],
        { duration: ok ? 160 : 220, easing: 'ease-out', fill: 'forwards' });
      an.onfinish = () => {
        d.g.remove();
        d.src.style.opacity = '';
        if (ok) playCard(d.cardId);
      };
    };
    addEventListener('pointerup', finish);
    addEventListener('pointercancel', finish);
    h.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); moved = false; } }, true);
    h.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { h.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  }
  $('catchBtn').addEventListener('click', () => { const t = app.S && app.S.unoWindow; if (t != null && t !== ME) send(ME, { t: 'catch', target: t }); });
  $('logBtn').addEventListener('click', () => $('logbox').classList.toggle('open'));
  const soundLabel = () => { $('soundBtn').textContent = muted ? 'Senyap' : 'Suara'; $('soundBtn').setAttribute('aria-pressed', String(!muted)); };
  soundLabel();
  $('soundBtn').addEventListener('click', () => { muted = !muted; try { localStorage.setItem('nongki.mute', muted ? '1' : '0'); } catch (e) { /* ignore */ } soundLabel(); });
  $('quitBtn').addEventListener('click', () => {
    modal(`<h2>Keluar?</h2><p>Permainan ini akan dihentikan.</p><div class="row" style="justify-content:center"><button class="btn" data-x="no">Lanjut main</button><button class="btn main" data-x="yes">Keluar ke lobi</button></div>`)
      .then((v) => { if (v === 'yes') leaveGame(); }).catch(() => {});
  });

  // ---------- dialogs ----------
  let modalResolve = null, modalReject = null;
  const CANCEL = '<button class="btn" type="button" data-cancel style="margin-top:14px">Batal</button>';
  function modal(html) {
    if (modalReject) { const r = modalReject; modalResolve = modalReject = null; r(new Error('replaced')); }
    $('sheet').innerHTML = html;
    $('modal').classList.remove('hide');
    const f = $('sheet').querySelector('button');
    if (f) f.focus();
    return new Promise((res, rej) => { modalResolve = res; modalReject = rej; });
  }
  function closeModal() { $('modal').classList.add('hide'); modalResolve = modalReject = null; }
  $('sheet').addEventListener('click', (e) => {
    if (!modalResolve) return;
    if (e.target.closest('[data-cancel]')) { const r = modalReject; closeModal(); r(new Error('cancel')); return; }
    const b = e.target.closest('[data-x]');
    if (!b) return;
    const r = modalResolve;
    const val = b.dataset.x === '__pick' ? [...$('sheet').querySelectorAll('input:checked')].map((i) => +i.value) : b.dataset.x;
    closeModal();
    r(val);
  });
  function chooseColor(title, text, cancel) {
    return modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="colors">${E.COLORS.map((c) => `<button data-x="${c}" style="background:var(--${c})">${E.COLOR_NAME[c]}</button>`).join('')}</div>${cancel ? CANCEL : ''}`);
  }
  function chooseTarget(others) {
    return modal(`<h2>Tukar kartu</h2><p>Pilih pemain untuk tukar semua kartu.</p><div class="targets">${others.map((o) => `<button data-x="${o.i}"><span class="av" style="background:${AV_COL[o.i % AV_COL.length]}">${esc(o.p.name.slice(0, 1).toUpperCase())}</span>${esc(o.p.name)} · ${o.p.hand.length} kartu</button>`).join('')}</div>${CANCEL}`).then(Number);
  }
  function confirmBox(title, text, okLabel) {
    return modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row" style="justify-content:center"><button class="btn" type="button" data-cancel>Batal</button><button class="btn main" type="button" data-x="ok">${esc(okLabel)}</button></div>`);
  }
  function pickCards(title, text, cards, checked, okLabel) {
    const list = cards.map((c) => `<label><input type="checkbox" value="${c.id}" ${checked ? 'checked' : ''}>${cardHTML(c)}</label>`).join('');
    return modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="pick">${list}</div><div class="row" style="justify-content:center"><button class="btn" type="button" data-cancel>Batal</button><button class="btn main" type="button" data-x="__pick">${esc(okLabel)}</button></div>`);
  }

  // Ordered pick for twins: first card is fixed, the rest go down in tap order.
  function pickOrder(title, text, first, cards) {
    const order = [];
    const draw = () => {
      $('ord').innerHTML = `<div class="slot"><span class="num">1</span>${cardHTML(first)}</div>` + cards.map((c) => {
        const n = order.indexOf(c.id);
        return `<button type="button" class="slot ${n >= 0 ? 'on' : ''}" data-ord="${c.id}" aria-pressed="${n >= 0}">${n >= 0 ? `<span class="num">${n + 2}</span>` : ''}${cardHTML(c)}</button>`;
      }).join('');
      $('ordOk').textContent = order.length ? `Keluarkan ${order.length + 1} kartu` : 'Satu kartu saja';
    };
    const p = modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="pick ord" id="ord"></div><div class="row" style="justify-content:center"><button class="btn" type="button" data-cancel>Batal</button><button class="btn main" type="button" data-x="__ord" id="ordOk"></button></div>`);
    draw();
    $('ord').onclick = (e) => {
      const b = e.target.closest('[data-ord]');
      if (!b) return;
      const id = +b.dataset.ord, n = order.indexOf(id);
      if (n >= 0) order.splice(n, 1); else order.push(id);
      draw();
    };
    return p.then(() => order.slice());
  }

  // Cards fly from the draw pile to whoever got them.
  let prevCounts = null, prevRound = 0, prevIds = new Set();
  function flyCards(s) {
    if (view) return new Set();
    const counts = s.players.map((p) => p.hand.length);
    const moved = s.fx && s.fx.turn === s.actNo && s.fx.list.some((e) => e.t === 'swap' || e.t === 'rotate');
    const fresh = new Set();
    if (prevCounts && prevCounts.length === counts.length && !moved && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const from = $('drawBtn').getBoundingClientRect();
      const delay = Math.max(0, fxBusyUntil - Date.now());
      counts.forEach((n, i) => {
        const add = s.round !== prevRound ? n : n - prevCounts[i];
        if (add <= 0) return;
        const tgt = i === ME ? $('hand') : document.querySelector(`[data-seat="${i}"]`);
        if (!tgt) return;
        const to = tgt.getBoundingClientRect();
        for (let k = 0; k < Math.min(add, 10); k++) {
          const el = document.createElement('div');
          el.className = 'flyer';
          el.innerHTML = backHTML();
          el.style.left = from.left + 'px'; el.style.top = from.top + 'px';
          document.body.appendChild(el);
          const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2;
          const an = el.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) rotate(${(k % 2 ? 1 : -1) * 20}deg) scale(${i === ME ? 0.8 : 0.35})`, opacity: 0.9 }],
            { duration: 480, delay: delay + k * 90, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'both' });
          an.onfinish = () => el.remove();
          sfx('draw', delay + k * 90);
        }
      });
      if (!moved) for (const c of s.players[ME].hand) if (!prevIds.has(c.id)) fresh.add(c.id);
    }
    prevCounts = counts; prevRound = s.round; prevIds = new Set(s.players[ME].hand.map((c) => c.id));
    return fresh;
  }

  // ---------- dramatic effects ----------
  let fxBusyUntil = 0, lastFx = 0, fxQueue = Promise.resolve();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const avHTML = (i) => `<span class="av" style="background:${AV_COL[i % AV_COL.length]}">${esc(app.S.players[i].name.slice(0, 1).toUpperCase())}</span>`;
  const ROT = '<svg class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/></svg>';
  const SKIPX = '<span class="skipx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/></svg></span>';
  function fxDuration(e) {
    if (e.t === 'roulette') return Math.min(6000, e.cards.length * 380) + 1400;
    if (e.t === 'hit' && e.n < 6) return 0;
    if (e.t === 'discard') return 0;
    if (e.t === 'rotate') return 300 + e.times * (FLY + HOLD) - 500;
    if (e.t === 'swap') return 1900;
    return 1300;
  }
  const FLY = 850, HOLD = 1500;
  let view = null; // hands shown while a swap/pass animation plays
  const seatEl = (i) => (i === ME ? $('hand') : document.querySelector(`[data-seat="${i}"]`));
  function flyBetween(a, b, n, delay) {
    const fa = seatEl(a), fb = seatEl(b);
    if (!fa || !fb || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ra = fa.getBoundingClientRect(), rb = fb.getBoundingClientRect();
    for (let k = 0; k < n; k++) {
      const el = document.createElement('div');
      el.className = 'flyer hi';
      el.innerHTML = backHTML();
      document.body.appendChild(el);
      const w = el.firstChild.getBoundingClientRect();
      const x0 = ra.left + ra.width / 2 - w.width / 2, y0 = ra.top + ra.height / 2 - w.height / 2;
      const x1 = rb.left + rb.width / 2 - w.width / 2, y1 = rb.top + rb.height / 2 - w.height / 2;
      el.style.left = '0px'; el.style.top = '0px';
      const an = el.animate([{ transform: `translate(${x0}px,${y0}px) scale(.45)` }, { transform: `translate(${(x0 + x1) / 2}px,${(y0 + y1) / 2 - 40}px) scale(.6) rotate(${k * 8}deg)` }, { transform: `translate(${x1}px,${y1}px) scale(.45)` }],
        { duration: 850, delay: delay + k * 70, easing: 'ease-in-out', fill: 'both' });
      an.onfinish = () => el.remove();
    }
  }
  function playFx(list, s) {
    const names = (i) => esc(s.players[i].name);
    s = Object.assign({}, s, { dir: list.find((x) => x.t === 'rotate')?.dir ?? s.dir });
    const items = list.filter((e) => !(e.t === 'twins' && list.some((x) => x.t === 'skipped' || x.t === 'rotate' || x.t === 'reverse')) && fxDuration(e) > 0);
    if (!items.length) return;
    const mover = items.find((e) => (e.t === 'rotate' || e.t === 'swap') && e.steps);
    if (mover) view = mover.steps[0];
    const total = items.reduce((a, e) => a + fxDuration(e) + 150, 0);
    fxBusyUntil = Math.max(Date.now(), fxBusyUntil) + total;
    const box = $('fx');
    fxQueue = fxQueue.then(async () => {
      for (const e of items) {
        let html = '';
        if (e.t === 'swap') html = `<h2>Tukar kartu!</h2><p>${names(e.a)} ⇄ ${names(e.b)}</p>`;
        else if (e.t === 'rotate') html = `<h2>Oper kartu${e.times > 1 ? ' ×' + e.times : ''}!</h2><p>Semua kartu pindah ke pemain berikutnya</p>`;
        else if (e.t === 'skipped') html = `${SKIPX}<h2>${e.all ? 'Semua kena SKIP!' : 'Kena SKIP!'}</h2><div class="who">${e.who.map(avHTML).join('')}</div><p>${e.who.map(names).join(', ')} dilewati</p>`;
        else if (e.t === 'reverse') html = `<h2>${e.changed ? 'Arah berbalik!' : 'Arah tetap!'}</h2><p>${e.n > 1 ? `Reverse ×${e.n}, ` : ''}sekarang ${e.dir === 1 ? 'searah jarum jam' : 'berlawanan arah jarum jam'}</p>`;
        else if (e.t === 'mercy') html = `<div class="who">${avHTML(e.who)}</div><h2>${esc(s.players[e.who].name.toUpperCase())} TUMBANG!</h2><p>${e.who === ME ? 'Kamu' : names(e.who)} pegang terlalu banyak kartu</p>`;
        else if (e.t === 'hit') html = `<div class="who">${avHTML(e.who)}</div><h2>Makan +${e.n}!</h2><p>${names(e.who)} ambil ${e.n} kartu</p>`;
        else if (e.t === 'caught') html = `<h2>Ketahuan!</h2><p>${names(e.by)} menangkap ${names(e.who)} lupa teriak UNO. +${e.n} kartu</p>`;
        else if (e.t === 'twins') html = `<h2>Kembar ×${e.n}!</h2><p>${names(e.who)} keluarkan ${e.n} kartu sekaligus</p>`;
        else if (e.t === 'roulette') html = `<div class="who">${avHTML(e.who)}</div><h2>Roulette!</h2><p>${names(e.who)} cari kartu ${E.COLOR_NAME[e.color]}</p><div class="reveal" id="rv"></div><div class="count" id="rvc"></div>`;
        box.innerHTML = `<div class="box">${html}</div>`;
        if (e.t === 'mercy') sfx('ko');
        box.classList.toggle('light', e.t === 'swap' || e.t === 'rotate');
        box.classList.remove('hide');
        if (e.t === 'swap') {
          flyBetween(e.a, e.b, 4, 200); flyBetween(e.b, e.a, 4, 200);
          await wait(200 + FLY); view = null; renderGame();
          await wait(fxDuration(e) - 200 - FLY);
        } else if (e.t === 'rotate') {
          const order = s.players.map((p, i) => i).filter((i) => !s.players[i].out);
          await wait(300);
          for (let r = 0; r < e.times; r++) {
            for (const i of order) flyBetween(i, E.step(s, i, 1), 2, 0);
            await wait(FLY);
            const last = r === e.times - 1;
            view = last ? null : (e.steps ? e.steps[r + 1] : null);
            renderGame();
            await wait(last ? HOLD - 500 : HOLD);
          }
        }
        if (e.t === 'roulette') {
          const per = Math.min(380, 6000 / Math.max(1, e.cards.length));
          for (let n = 0; n < e.cards.length; n++) {
            $('rv').insertAdjacentHTML('beforeend', cardHTML(e.cards[n]));
            $('rvc').textContent = `${n + 1} kartu`;
            await wait(per);
          }
          $('rvc').textContent = `Total ${e.cards.length} kartu!`;
          await wait(1400);
        } else if (e.t !== 'swap' && e.t !== 'rotate') await wait(fxDuration(e));
        box.classList.add('hide');
        await wait(150);
      }
    });
  }
  function showResult() {
    const s = app.S;
    if (!s || s.phase !== 'over' || !s.result) return;
    const r = s.result, w = s.players[r.winner];
    const rows = r.rows.map((x) => `<div><span>${esc(s.players[x.i].name)}</span><span>${x.mercy ? 'Tumbang · 250' : `${x.cards} kartu · ${x.pts}`}</span></div>`).join('');
    const board = s.players.slice().sort((a, b) => b.score - a.score).map((p) => `<div><span>${esc(p.name)}</span><b>${p.score}</b></div>`).join('');
    const key = `${s.round}.${r.winner}.${s.players.map((p) => p.score).join(',')}`;
    if (showResult.key !== key) { showResult.key = key; sfx('win'); }
    const title = r.champion ? `${esc(w.name)} juara!` : `${esc(w.name)} menang ronde`;
    const nextBtn = ON.mode === 'client' ? '' : `<button class="btn main" data-x="next">${r.champion ? 'Game baru' : 'Ronde berikutnya'}</button>`;
    const wait = ON.mode === 'client' ? '<p>Menunggu host mulai ronde berikutnya...</p>' : '';
    modal(`<h2>${title}</h2><p>+${r.pts} poin dari lawan.</p><div class="res">${rows}</div><p>Klasemen (target ${s.cfg.target})</p><div class="res">${board}</div>${wait}
      <div class="row" style="justify-content:center"><button class="btn" data-x="lobby">${ON.mode === 'solo' ? 'Ke lobi' : 'Keluar room'}</button>${nextBtn}</div>`)
      .then((v) => {
        if (v === 'next') send(ME, { t: 'next' });
        else leaveGame();
      }).catch(() => {});
  }

  let toastT = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('hide');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.add('hide'), 2200);
  }

  // ---------- online: host runs the rules, friends send actions ----------
  const BUILD = 'r23'; // shown on the room screen so everyone can check they run the same version
  $('verTag').textContent = 'versi ' + BUILD;
  $('wReq').textContent = (Net.usePeer() ? 'Cukup bagikan link game ini dan kode room-nya, tanpa login. ' : 'Syarat: semua pemain login Claude dan diundang lewat tombol Share sebagai Editor. ') + 'Pengaturan dek dan aturan diambil dari lobi host.';
  const ON = { diag: '', conn: false, mode: 'solo', room: null, code: '', hostPeer: null, seatByCid: {}, lastSeq: {}, mySeq: 0, acts: [], online: new Set(), order: {}, peers: [], beat: 0, hostGone: 0, bots: 0, error: '' };
  // One id per browser tab (survives reload of that tab), so two tabs can be two players.
  let CID = '';
  try { CID = sessionStorage.getItem('nongki.cid') || ''; } catch (e) { /* ignore */ }
  if (!CID) { CID = Math.random().toString(36).slice(2, 12); try { sessionStorage.setItem('nongki.cid', CID); } catch (e) { /* ignore */ } }
  const myName = () => (app.name.trim() || 'Pemain').slice(0, 16);
  function isOffline(i) { const p = app.S && app.S.players[i]; return !!p && !p.bot && i !== 0 && !ON.online.has(p.id); }

  function roomPlayers() {
    // Everyone in this game's room, host first, then by arrival.
    const list = [];
    for (const p of ON.peers) {
      const pr = p.presence || {};
      if (pr.code !== ON.code || typeof pr.cid !== 'string' || (pr.role !== 'host' && pr.role !== 'player')) continue;
      if (list.some((x) => x.cid === pr.cid)) continue;
      if (!(pr.cid in ON.order)) ON.order[pr.cid] = Date.now() + Math.random();
      list.push({ cid: pr.cid, name: String(pr.name || 'Pemain').slice(0, 16), host: pr.role === 'host', peer: p.peer });
    }
    return list.sort((a, b) => (b.host - a.host) || ON.order[a.cid] - ON.order[b.cid]);
  }

  async function openRoom(code, role) {
    ON.diag = 'Menyambung ke Claude...'; renderWait();
    const peerMode = Net.usePeer();
    if (peerMode) { ON.diag = 'Menyambung ke server online...'; renderWait(); }
    const api = peerMode ? await Net.peerRoom(code, role) : await Net.roomApi();
    ON.diag = peerMode ? (api ? 'Jalur: langsung (tanpa login)' : 'Jalur: gagal menyambung') : (api ? 'Fitur room: ada' : 'Fitur room: tidak tersedia untuk akun/tampilan ini');
    if (!api && peerMode) { ON.error = 'Tidak bisa menyambung ke server online. Cek internet, lalu coba lagi. Kalau kamu host dan baru keluar, tunggu 10 detik dulu.'; renderWait(); return false; }
    if (!api) { ON.error = 'Tidak bisa masuk room. Link publik tidak bisa main online: minta pemilik game mengundang email akun Claude-mu lewat tombol Share, lalu buka lagi dalam keadaan login.'; renderWait(); return false; }
    try {
      // Everyone shares the artifact's main room; games are told apart by the code in presence and messages.
      // (Named rooms turned out to keep each viewer alone.)
      const subs = [];
      ON.room = {
        emit: (t, d) => api.emit(t, Object.assign({ code }, d)),
        on: (t, f) => { const u = api.on(t, (m) => { if (m.data && m.data.code === code) f(m); }); subs.push(u); return u; },
        presence: (p) => api.presence(p),
        peers: () => api.peers(),
        onPeers: (f, e) => { const u = api.onPeers(f, e); subs.push(u); return u; },
        onConnection: (f, e) => { const u = api.onConnection(f, e); subs.push(u); return u; },
        leave: async () => { subs.forEach((u) => { try { u(); } catch (er) { /* ignore */ } }); await api.presence({ code: null, role: null, acts: null, cid: null, name: null }); if (api.transport === 'peer') await api.leave(); },
      };
      if (!api.presence) throw new Error('no room');
    } catch (e) {
      ON.diag += ` · gagal masuk (${(e && (e.code || e.message)) || 'error'})`;
      ON.error = 'Tidak bisa masuk room. Pastikan kamu login dan emailmu sudah diundang lewat tombol Share (link publik tidak cukup).'; renderWait(); return false;
    }
    ON.code = code; ON.error = ''; ON.peers = ON.room.peers(); ON.order = {}; ON.lastSeq = {};
    ON.room.presence({ cid: CID, name: myName(), role, code, acts: [] });
    ON.room.onPeers((ch) => { ON.peers = ch.peers; onRoomPeers(ch); }, () => { ON.error = 'Koneksi room terputus.'; renderWait(); });
    ON.room.on('v', onView);
    ON.room.onConnection((c) => { ON.conn = c; renderWait(); }, (e) => { ON.diag += ` · koneksi: ${e.code}`; renderWait(); });
    ON.room.on('e', (m) => { if (m.data && m.data.to === CID && m.peer === ON.hostPeer) { toast(String(m.data.err || 'Gagal')); if (ON.pred && ON.realS) { ON.pred = null; app.S = ON.realS; renderGame(); } } });
    return true;
  }

  async function hostCreate(resume) {
    const code = resume ? resume.code : 'nk' + Math.random().toString(36).slice(2, 6);
    ON.mode = 'host'; ON.bots = resume ? resume.bots : 0;
    app.screen = 'wait'; show();
    if (!(await openRoom(code, 'host'))) { ON.mode = 'solo'; return; }
    if (resume) {
      app.S = resume.S; ON.seatByCid = resume.seatByCid; ME = 0;
      lastFx = app.S.fx ? app.S.fx.id : 0; prevCounts = null; view = null;
      app.screen = 'game'; show(); startBeat();
    } else renderWait();
  }
  async function clientJoin(code) {
    code = String(code || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_.-]{1,47}$/.test(code)) { toast('Kode room tidak valid'); return; }
    ON.mode = 'client'; ON.hostPeer = null; ON.mySeq = 0; ON.acts = [];
    app.screen = 'wait'; show();
    if (!(await openRoom(code, 'player'))) { ON.mode = 'solo'; return; }
    renderWait();
  }

  function onRoomPeers(ch) {
    if (ON.mode === 'host') {
      const before = [...ON.online].sort().join();
      ON.online = new Set(roomPlayers().map((p) => p.cid));
      const changed = before !== [...ON.online].sort().join();
      for (const p of [...ch.joined, ...ch.updated]) {
        const pr = p.presence || {};
        if (pr.code !== ON.code || !Array.isArray(pr.acts) || p.isMe) continue;
        const seat = ON.seatByCid[pr.cid];
        if (seat == null || !app.S) continue;
        let last = ON.lastSeq[p.peer] || 0;
        for (const a of pr.acts.slice().sort((x, y) => x.n - y.n)) {
          if (!a || typeof a.n !== 'number' || a.n <= last) continue;
          last = a.n;
          hostRemote(seat, pr.cid, a.a);
        }
        ON.lastSeq[p.peer] = last;
      }
      if (ch.joined.length && app.S) hostBroadcast();
      if (app.screen === 'wait') renderWait();
      else if (app.S && changed) { renderGame(); schedule(); hostBroadcast(); }
    } else if (ON.mode === 'client') {
      const host = ON.peers.find((p) => p.presence && p.presence.role === 'host' && p.presence.code === ON.code);
      if (host) { ON.hostPeer = host.peer; ON.hostGone = 0; }
      else if (ON.hostPeer && !ON.hostGone) {
        ON.hostGone = Date.now();
        setTimeout(() => {
          if (ON.mode === 'client' && ON.hostGone && Date.now() - ON.hostGone >= 7900) {
            modal('<h2>Host terputus</h2><p>Host keluar atau koneksinya putus. Tunggu sebentar, atau keluar dari room.</p><div class="row" style="justify-content:center"><button class="btn" data-x="stay">Tunggu</button><button class="btn main" data-x="leave">Keluar room</button></div>')
              .then((v) => { if (v === 'leave') leaveGame(); }).catch(() => {});
          }
        }, 8000);
      }
      if (app.screen === 'wait') renderWait();
    }
  }

  function hostRemote(seat, cid, a) {
    if (!a || typeof a.t !== 'string') return;
    const r = E.apply(app.S, seat, a);
    if (!r.ok) { ON.room.emit('e', { to: cid, err: r.err }).catch(() => {}); return; }
    send(seat, a);
  }

  function hostBroadcast() {
    if (ON.mode !== 'host' || !ON.room || !app.S) return;
    app.S.players.forEach((p, i) => {
      if (i === 0 || p.bot) return;
      ON.room.emit('v', { to: p.id, view: Net.makeView(app.S, i, isOffline) }).catch(() => {});
    });
    saveLS('nongki.hostsave', { code: ON.code, S: app.S, seatByCid: ON.seatByCid, bots: ON.bots, t: Date.now() });
  }
  function startBeat() { clearInterval(ON.beat); ON.beat = setInterval(hostBroadcast, 2500); }

  function hostStart() {
    const humans = roomPlayers().slice(0, 6);
    const bots = Math.min(ON.bots, 6 - humans.length);
    if (humans.length + bots < 2) { toast('Butuh minimal 2 pemain (boleh tambah bot).'); return; }
    const need = (humans.length + bots) * app.cfg.hand + 10, have = E.deckSize(app.cfg.counts);
    if (have < need) { toast(`Dek terlalu sedikit: ${have} kartu, butuh minimal ${need}.`); return; }
    const players = humans.map((h) => ({ id: h.cid, name: h.name, bot: false }));
    const pool = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < bots; i++) players.push({ id: 'bot' + i, name: pool[i], bot: true });
    app.S = E.newGame(app.cfg, players, (Math.random() * 2 ** 31) | 0);
    ON.seatByCid = {}; players.forEach((p, i) => { if (!p.bot) ON.seatByCid[p.id] = i; });
    ME = 0; lastFx = 0; prevCounts = null; view = null;
    app.screen = 'game'; show();
    hostBroadcast(); startBeat();
  }

  function onView(m) {
    if (ON.mode !== 'client' || !m.data || m.data.to !== CID) return;
    if (ON.hostPeer && m.peer !== ON.hostPeer) return;
    if (!ON.hostPeer) ON.hostPeer = m.peer;
    let S;
    try { S = Net.readView(m.data.view); } catch (e) { return; }
    ON.realS = S;
    // While our own move is on its way, an older table from the host would put the card back for a moment.
    if (ON.pred && S.round === ON.pred.round && S.actNo <= ON.pred.actNo && Date.now() - ON.pred.t < 4000) return;
    ON.pred = null;
    const wasOver = app.S && app.S.phase === 'over';
    const first = !app.S || app.screen !== 'game';
    app.S = S; ME = S.seat;
    if (first) { lastFx = S.fx ? S.fx.id : 0; prevCounts = null; view = null; app.screen = 'game'; show(); return; }
    if (wasOver && S.phase !== 'over' && modalResolve) closeModal();
    renderGame(); schedule();
  }

  // Show our own card on the table at once; the host's next view confirms or corrects it.
  function predict(a) {
    const s = app.S;
    if (!s || a.t !== 'play' || s.cur !== ME || s.phase !== 'play') return;
    const p = JSON.parse(JSON.stringify(s)), me = p.players[ME];
    const take = (id) => { const i = me.hand.findIndex((c) => c.id === id); return i < 0 ? null : me.hand.splice(i, 1)[0]; };
    let last = null;
    for (const id of [a.card].concat(a.extra || [])) { const c = take(id); if (c) { p.disc.push(c); last = c; } }
    if (!last) return;
    (a.discard || []).forEach(take);
    p.color = a.color || (last.c !== 'w' ? last.c : p.color);
    p.sync = true;
    ON.pred = { round: s.round, actNo: s.actNo, t: Date.now() };
    app.S = p; renderGame();
  }

  function netAct(a) {
    if (!ON.room) return;
    predict(a);
    ON.mySeq++;
    ON.acts = ON.acts.concat([{ n: ON.mySeq, a }]).slice(-6);
    ON.room.presence({ acts: ON.acts }).catch(() => toast('Gagal kirim, coba lagi'));
  }

  function leaveGame() {
    clearTimers(); clearInterval(ON.beat);
    if (ON.room) { ON.room.leave && ON.room.leave().catch(() => {}); }
    if (ON.mode === 'host') { try { localStorage.removeItem('nongki.hostsave'); } catch (e) { /* ignore */ } }
    ON.room = null; ON.mode = 'solo'; ON.code = ''; ON.hostPeer = null; ON.hostGone = 0;
    if (modalResolve) closeModal();
    app.S = null; ME = 0; app.screen = 'lobby'; show();
  }

  function renderWait() {
    const inRoom = !!ON.room;
    $('wChoose').classList.toggle('hide', inRoom || (ON.mode !== 'solo' && !ON.error));
    $('wRoom').classList.toggle('hide', !inRoom);
    $('wMsg').textContent = ON.error || (ON.mode !== 'solo' && !inRoom ? 'Menghubungkan...' : '');
    $('wDiag').textContent = ON.diag ? `versi ${BUILD} · ${ON.diag}${inRoom ? ` · terhubung: ${ON.conn ? 'ya' : 'belum'} · ${ON.peers.length} perangkat di room · kode ${ON.code}` : ''}${inRoom ? '\nIsi room: ' + (ON.peers.map((p) => { const pr = p.presence || {}; return `[${p.isMe ? 'kamu' : p.sameTab ? 'tab ini' : (p.kind || '?') + (p.guest ? '/tamu' : '')}] ${String(pr.name || '-').slice(0, 16)} · ${pr.role || '-'} · ${pr.code || 'tanpa kode'}`; }).join('\n') || 'kosong') : ''}` : '';
    const save = loadLS('nongki.hostsave', null);
    $('wResume').classList.toggle('hide', !(save && Date.now() - save.t < 3 * 3600e3 && !inRoom));
    if (save) $('wResume').textContent = `Lanjutkan room ${save.code}`;
    if (!inRoom) return;
    $('wCodeShow').textContent = ON.code;
    const list = roomPlayers();
    $('wList').innerHTML = list.map((p, i) => `<li><span class="av" style="background:${AV_COL[i % AV_COL.length]}">${esc(p.name.slice(0, 1).toUpperCase())}</span>${esc(p.name)}${p.host ? ' <span class="badge">Host</span>' : ''}${p.cid === CID ? ' (kamu)' : ''}</li>`).join('')
      + Array.from({ length: ON.mode === 'host' ? Math.min(ON.bots, 6 - list.length) : 0 }, (_, i) => `<li><span class="av" style="background:#ddd">B</span>Bot ${i + 1}</li>`).join('');
    $('wHostCtl').classList.toggle('hide', ON.mode !== 'host');
    $('wBots').innerHTML = [0, 1, 2, 3, 4].map((n) => `<button type="button" data-wb="${n}" aria-pressed="${ON.bots === n}">${n}</button>`).join('');
    $('wGuest').textContent = ON.mode === 'host'
      ? `${list.length} orang di room. Bagikan kode ini ke teman, lalu tekan Mulai.`
      : 'Sudah masuk room. Menunggu host menekan Mulai...';
  }

  $('onlineBtn').addEventListener('click', () => { ON.error = ''; app.screen = 'wait'; show(); });
  $('wHost').addEventListener('click', () => hostCreate());
  $('wJoinForm').addEventListener('submit', (e) => { e.preventDefault(); clientJoin($('wCode').value); });
  $('wResume').addEventListener('click', () => { const sv = loadLS('nongki.hostsave', null); if (sv) hostCreate(sv); });
  $('wBack').addEventListener('click', () => leaveGame());
  $('wStart').addEventListener('click', hostStart);
  $('wBots').addEventListener('click', (e) => { const b = e.target.closest('[data-wb]'); if (b) { ON.bots = +b.dataset.wb; renderWait(); } });
  $('wCopy').addEventListener('click', () => { navigator.clipboard?.writeText(ON.code).then(() => toast('Kode disalin'), () => toast(ON.code)); });

  // ---------- screens and reload safety ----------
  function show() {
    const game = app.screen === 'game' && app.S;
    $('wait').classList.toggle('hide', app.screen !== 'wait');
    $('lobby').classList.toggle('hide', !!game || app.screen === 'wait');
    $('game').classList.toggle('hide', !game);
    if (game) { renderGame(); schedule(); }
    else if (app.screen === 'wait') renderWait();
    else { renderLobby(); renderFan(); }
    snap();
  }
  function snap() { window.claude?.hot?.snapshot?.(() => (ON.mode === 'solo' ? { screen: app.screen, S: app.S } : {})); }
  function start(d) {
    if (d && d.S && d.screen === 'game') { app.S = d.S; app.screen = 'game'; lastFx = d.S.fx ? d.S.fx.id : 0; }
    show();
  }
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
