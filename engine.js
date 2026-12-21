// NONGKI! game engine. Pure rules: apply(state, playerIndex, action) returns a new state.
// Deterministic (seeded RNG kept in state) so a host can run it and share the state later.
(function (root) {
  'use strict';

  const COLORS = ['r', 'y', 'g', 'b'];
  const COLOR_NAME = { r: 'Merah', y: 'Kuning', g: 'Hijau', b: 'Biru', w: 'Wild' };

  // Card kinds. per: 'color' = count is per color, 'total' = count for the whole deck.
  const KINDS = {
    num:      { label: 'Angka 0–9',          per: 'number', pts: null, draw: 0 },
    skip:     { label: 'Skip',               per: 'color',  pts: 20, draw: 0 },
    rev:      { label: 'Reverse',            per: 'color',  pts: 20, draw: 0 },
    d2:       { label: '+2',                 per: 'color',  pts: 20, draw: 2 },
    d4:       { label: '+4 berwarna',        per: 'color',  pts: 20, draw: 4 },
    discard:  { label: 'Buang Semua Warna',  per: 'color',  pts: 20, draw: 0 },
    skipall:  { label: 'Skip Semua',         per: 'color',  pts: 20, draw: 0 },
    wrd4:     { label: 'Wild Reverse +4',    per: 'total',  pts: 50, draw: 4 },
    wd6:      { label: 'Wild +6',            per: 'total',  pts: 50, draw: 6 },
    wd10:     { label: 'Wild +10',           per: 'total',  pts: 50, draw: 10 },
    roulette: { label: 'Wild Roulette Warna',per: 'total',  pts: 50, draw: 0 },
  };

  const DEFAULT_CONFIG = {
    hand: 7,           // starting hand size
    mercy: 25,         // eliminated at this many cards
    mercyOn: true,
    mercyEnd: false,   // true: the round ends as soon as anyone is knocked out
    stack: true,       // draw cards can be stacked
    sevenZero: true,   // 7 = swap hands, 0 = pass hands
    forcePlay: false,  // true: must play when you can, and must play a drawn playable card
    twins: true,       // play identical non-draw cards together
    unoPenalty: 2,
    target: 1000,      // points to win the whole game
    counts: { num: 2, skip: 3, rev: 3, d2: 3, d4: 2, discard: 3, skipall: 2, wrd4: 8, wd6: 4, wd10: 4, roulette: 8 },
  };

  function deckSize(counts) {
    let n = 0;
    for (const k in KINDS) {
      const c = Math.max(0, counts[k] | 0);
      if (KINDS[k].per === 'number') n += c * 10 * 4;
      else if (KINDS[k].per === 'color') n += c * 4;
      else n += c;
    }
    return n;
  }

  function buildDeck(counts) {
    const deck = [];
    let id = 0;
    const add = (c, k, v) => deck.push({ id: id++, c, k, v });
    for (const c of COLORS) {
      for (let v = 0; v <= 9; v++) for (let i = 0; i < (counts.num | 0); i++) add(c, 'num', v);
      for (const k in KINDS) if (KINDS[k].per === 'color') for (let i = 0; i < (counts[k] | 0); i++) add(c, k);
    }
    for (const k in KINDS) if (KINDS[k].per === 'total') for (let i = 0; i < (counts[k] | 0); i++) add('w', k);
    return deck;
  }

  // mulberry32, state stored as an integer
  function rand(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    let t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand(s) * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const drawVal = (card) => KINDS[card.k].draw;
  const isWild = (card) => card.c === 'w';
  const cardPoints = (card) => (card.k === 'num' ? card.v : KINDS[card.k].pts);
  function cardName(card) {
    if (card.k === 'num') return `${COLOR_NAME[card.c]} ${card.v}`;
    return isWild(card) ? KINDS[card.k].label : `${KINDS[card.k].label} ${COLOR_NAME[card.c]}`;
  }

  // Visual effects for the page to play (roulette reveal, swaps). Every client plays them from state.
  function fx(s, e) {
    if (!s.fx || s.fx.turn !== s.actNo) s.fx = { id: ++s.fxSeq, turn: s.actNo, list: [] };
    s.fx.list.push(e);
  }

  function log(s, text) {
    s.log.push({ n: ++s.seq, text });
    if (s.log.length > 40) s.log.splice(0, s.log.length - 40);
  }

  const alive = (s) => s.players.filter((p) => !p.out);
  const top = (s) => s.disc[s.disc.length - 1];

  function step(s, from, k) {
    const n = s.players.length;
    let i = from;
    for (let m = 0; m < k; m++) {
      let guard = 0;
      do { i = (i + s.dir + n) % n; } while (s.players[i].out && ++guard <= n);
    }
    return i;
  }
  function nextTurn(s, k) {
    if (s.phase === 'over') return;
    if (k === 0 && s.players[s.cur].out) k = 1;
    s.cur = step(s, s.cur, k);
    s.turnNo++;
  }

  function newGame(cfgIn, players, seed) {
    const cfg = JSON.parse(JSON.stringify(Object.assign({}, DEFAULT_CONFIG, cfgIn)));
    cfg.counts = Object.assign({}, DEFAULT_CONFIG.counts, cfgIn && cfgIn.counts);
    const s = {
      v: 1, cfg, rng: (seed >>> 0) || 1, seq: 0, log: [], round: 0, fx: null, fxSeq: 0, actNo: 0,
      players: players.map((p, i) => ({ id: p.id != null ? p.id : String(i), name: p.name, bot: !!p.bot, score: 0, hand: [], out: false, uno: false })),
    };
    startRound(s);
    return s;
  }

  function startRound(s) {
    s.round++;
    s.draw = shuffle(s, buildDeck(s.cfg.counts));
    s.disc = []; s.aside = [];
    s.dir = 1; s.stack = 0; s.stackMin = 0; s.mustPlay = null;
    s.phase = 'play'; s.unoWindow = null; s.winner = null; s.result = null; s.turnNo = 0;
    for (const p of s.players) { p.hand = []; p.out = false; p.uno = false; p.outThisRound = false; }
    for (let i = 0; i < s.cfg.hand; i++) for (const p of s.players) { const c = s.draw.pop(); if (c) p.hand.push(c); }
    // Flip until a number card shows; action cards flipped first are ignored.
    let c;
    do { c = s.draw.pop(); if (c) s.disc.push(c); } while (c && c.k !== 'num' && s.draw.length);
    s.color = top(s).c === 'w' ? COLORS[Math.floor(rand(s) * 4)] : top(s).c;
    s.cur = Math.floor(rand(s) * s.players.length);
    log(s, `Ronde ${s.round} dimulai. ${s.players[s.cur].name} jalan duluan.`);
  }

  function drawOne(s) {
    if (!s.draw.length) {
      const t = s.disc.pop();
      const pool = s.disc.concat(s.aside);
      s.disc = t ? [t] : []; s.aside = [];
      if (!pool.length) return null;
      s.draw = shuffle(s, pool);
      log(s, 'Tumpukan habis, kartu buangan dikocok ulang.');
    }
    return s.draw.pop() || null;
  }

  function give(s, pi, cards) {
    const p = s.players[pi];
    p.hand.push(...cards);
    if (p.hand.length !== 1) p.uno = false;
  }

  // Returns true when the player got eliminated.
  function checkMercy(s, pi) {
    const p = s.players[pi];
    if (!s.cfg.mercyOn || p.out || p.hand.length < s.cfg.mercy) return false;
    p.out = true; p.outThisRound = true;
    s.aside.push(...p.hand); p.hand = [];
    if (s.unoWindow === pi) s.unoWindow = null;
    fx(s, { t: 'mercy', who: pi });
    log(s, `${p.name} pegang ${s.cfg.mercy}+ kartu. Tereliminasi, tanpa ampun!`);
    const left = alive(s);
    if (left.length === 1) finish(s, s.players.indexOf(left[0]));
    else if (s.cfg.mercyEnd && left.length) {
      // Sudden death: whoever holds the fewest cards wins; a tie goes to the first one in play order after the knocked-out player.
      let best = -1;
      for (let k = 1; k < s.players.length; k++) {
        const i = (pi + s.dir * k + s.players.length * k) % s.players.length;
        const q = s.players[i];
        if (q.out) continue;
        if (best < 0 || q.hand.length < s.players[best].hand.length) best = i;
      }
      log(s, `Aturan tumbang = selesai: ronde berakhir, ${s.players[best].name} paling sedikit kartunya.`);
      finish(s, best);
    }
    return true;
  }

  function drawN(s, pi, n) {
    const got = [];
    for (let i = 0; i < n; i++) { const c = drawOne(s); if (!c) break; got.push(c); }
    give(s, pi, got);
    return got;
  }

  function finish(s, wi) {
    s.phase = 'over'; s.winner = wi; s.mustPlay = null; s.unoWindow = null;
    let pts = 0; const rows = [];
    s.players.forEach((p, i) => {
      if (i === wi) return;
      if (p.outThisRound) { pts += 250; rows.push({ i, pts: 250, mercy: true }); }
      else { const v = p.hand.reduce((a, c) => a + cardPoints(c), 0); pts += v; rows.push({ i, pts: v, cards: p.hand.length }); }
    });
    s.players[wi].score += pts;
    const champ = s.players[wi].score >= s.cfg.target;
    s.result = { winner: wi, pts, rows, champion: champ };
    log(s, `${s.players[wi].name} menang ronde ini, dapat ${pts} poin.`);
  }

  function canPlay(s, pi, card) {
    if (s.phase !== 'play' || pi !== s.cur) return false;
    if (s.mustPlay != null && card.id !== s.mustPlay) return false;
    if (s.stack > 0) return drawVal(card) > 0 && drawVal(card) >= s.stackMin;
    if (isWild(card)) return true;
    if (card.c === s.color) return true;
    const t = top(s);
    if (card.k === 'num') return t.k === 'num' && t.v === card.v;
    return t.k === card.k;
  }

  const twinable = (c) => drawVal(c) === 0 && c.k !== 'roulette';
  const sameFace = (a, b) => a.k === b.k && (a.k !== 'num' || a.v === b.v);
  // Cards in hand that could go down together with this one.
  function twinsOf(s, pi, card) {
    if (!s.cfg.twins || !twinable(card)) return [];
    return s.players[pi].hand.filter((c) => c.id !== card.id && sameFace(c, card));
  }

  function playable(s, pi) {
    return s.players[pi].hand.filter((c) => canPlay(s, pi, c));
  }

  function err(e) { return { ok: false, err: e }; }

  // Actions:
  // {t:'play', card:id, color?:'r|y|g|b', target?:playerIndex}
  // {t:'draw'}  draw until playable, or take the stacked penalty
  // {t:'roulette', color}  victim names a color
  // {t:'uno'}  call UNO
  // {t:'catch', target}  catch someone who forgot UNO
  // {t:'next'}  start the next round (after a round is over)
  function apply(state, pi, a) {
    const s = JSON.parse(JSON.stringify(state));
    const p = s.players[pi];
    if (!p) return err('Pemain tidak dikenal');
    s.actNo = (s.actNo || 0) + 1;

    if (a.t === 'uno') {
      if (p.out || s.phase === 'over') return err('Tidak bisa sekarang');
      const ok = p.hand.length === 1 || (p.hand.length >= 2 && s.cur === pi && s.phase === 'play');
      if (!ok) return err('UNO hanya saat kartu tinggal 1, atau di giliranmu');
      if (p.uno) return err('Sudah teriak UNO');
      p.uno = true;
      if (s.unoWindow === pi) s.unoWindow = null;
      log(s, `${p.name}: "UNO!"`);
      return { ok: true, state: s };
    }

    if (a.t === 'catch') {
      const t = a.target;
      if (s.unoWindow == null || s.unoWindow !== t || t === pi || p.out) return err('Tidak ada yang bisa ditangkap');
      s.unoWindow = null;
      drawN(s, t, s.cfg.unoPenalty);
      fx(s, { t: 'caught', who: t, by: pi, n: s.cfg.unoPenalty });
      log(s, `${p.name} menangkap ${s.players[t].name} lupa teriak UNO! +${s.cfg.unoPenalty} kartu.`);
      checkMercy(s, t);
      if (s.phase === 'play' && s.players[s.cur].out) nextTurn(s, 1);
      return { ok: true, state: s };
    }

    if (a.t === 'next') {
      if (s.phase !== 'over') return err('Ronde belum selesai');
      if (s.result && s.result.champion) s.players.forEach((q) => (q.score = 0));
      startRound(s);
      return { ok: true, state: s };
    }

    // Any turn action closes someone else's UNO window.
    if (s.unoWindow != null && s.unoWindow !== pi) s.unoWindow = null;

    if (a.t === 'roulette') {
      if (s.phase !== 'roulette' || pi !== s.cur) return err('Bukan giliranmu');
      if (!COLORS.includes(a.color)) return err('Pilih warna');
      s.color = a.color;
      const got = [];
      let c;
      while ((c = drawOne(s))) { got.push(c); if (c.c === a.color) break; }
      give(s, pi, got);
      fx(s, { t: 'roulette', who: pi, color: a.color, cards: got });
      log(s, `${p.name} pilih ${COLOR_NAME[a.color]} dan buka ${got.length} kartu sampai ketemu warnanya.`);
      s.phase = 'play';
      checkMercy(s, pi);
      nextTurn(s, 1);
      return { ok: true, state: s };
    }

    if (s.phase !== 'play') return err('Tidak bisa sekarang');
    if (pi !== s.cur) return err('Bukan giliranmu');

    if (a.t === 'pass') {
      if (s.mustPlay == null || s.cfg.forcePlay) return err('Tidak bisa lewat sekarang');
      s.mustPlay = null;
      log(s, `${p.name} simpan kartunya dan lewat.`);
      nextTurn(s, 1);
      return { ok: true, state: s };
    }

    if (a.t === 'draw') {
      if (s.mustPlay != null) return err('Mainkan kartu yang barusan kamu ambil');
      if (s.cfg.forcePlay && s.stack === 0 && playable(s, pi).length) return err('Kamu masih punya kartu yang bisa dimainkan');
      if (s.stack > 0) {
        const n = s.stack;
        s.stack = 0; s.stackMin = 0;
        const got = drawN(s, pi, n);
        log(s, `${p.name} terima hukuman +${n} (dapat ${got.length} kartu).`);
        fx(s, { t: 'hit', who: pi, n: got.length });
        checkMercy(s, pi);
        nextTurn(s, 1);
        return { ok: true, state: s };
      }
      // No card (or choosing not to play): draw exactly one, keep it, turn passes.
      const got = drawN(s, pi, 1);
      log(s, got.length ? `${p.name} ambil 1 kartu dan lewat.` : `${p.name} lewat (tumpukan kosong).`);
      checkMercy(s, pi);
      nextTurn(s, 1);
      return { ok: true, state: s };
    }

    if (a.t !== 'play') return err('Aksi tidak dikenal');
    const card = p.hand.find((c) => c.id === a.card);
    if (!card) return err('Kartu tidak ada');
    if (!canPlay(s, pi, card)) return err('Kartu ini tidak bisa dimainkan');
    if (isWild(card) && card.k !== 'roulette' && !COLORS.includes(a.color)) return err('Pilih warna');
    // Twins: identical cards played together. The chosen card goes down first (it must match),
    // then the extras in the player's order; the last one ends on top and sets the color.
    const extraIds = Array.isArray(a.extra) ? [...new Set(a.extra)].filter((id) => id !== card.id) : [];
    const pool = twinsOf(s, pi, card);
    const extra = extraIds.map((id) => pool.find((c) => c.id === id));
    if (extra.some((c) => !c)) return err('Kartu kembar tidak cocok');
    if (s.mustPlay != null && extra.length) return err('Kartu yang barusan diambil dimainkan sendiri');
    const played = [card].concat(extra);
    const last = played[played.length - 1];
    const times = played.length;
    const others = s.players.map((q, i) => i).filter((i) => i !== pi && !s.players[i].out);
    let target = a.target;
    if (s.cfg.sevenZero && card.k === 'num' && card.v === 7) {
      if (others.length === 1) target = others[0];
      if (!others.includes(target)) return err('Pilih pemain untuk tukar kartu');
    }

    const ids = new Set(played.map((c) => c.id));
    p.hand = p.hand.filter((c) => !ids.has(c.id));
    s.disc.push(...played);
    s.mustPlay = null;
    if (card.k !== 'roulette') s.color = isWild(card) ? a.color : last.c;
    let msg = `${p.name} main ${times > 1 ? times + '× ' + KINDS[card.k].label + (card.k === 'num' ? ' ' + card.v : '') + ', paling atas ' + COLOR_NAME[last.c] : cardName(card)}`;
    if (isWild(card) && card.k !== 'roulette') msg += `, pilih ${COLOR_NAME[a.color]}`;

    // Discard All played alone clears cards of its color; played as twins the effect is gone.
    if (card.k === 'discard' && times === 1) {
      const allowed = p.hand.filter((c) => c.c === card.c);
      let chosen = allowed;
      if (Array.isArray(a.discard)) {
        const want = new Set(a.discard);
        chosen = allowed.filter((c) => want.has(c.id));
        if (chosen.length !== want.size) return err('Kartu yang dibuang harus warnanya sama');
      }
      if (chosen.length) {
        const out = new Set(chosen.map((c) => c.id));
        p.hand = p.hand.filter((c) => !out.has(c.id));
        s.disc.splice(s.disc.length - times, 0, ...chosen);
        msg += ` dan ikut buang ${chosen.length} kartu`;
        fx(s, { t: 'discard', who: pi, n: chosen.length });
      }
    }
    log(s, msg + '.');
    if (times > 1) fx(s, { t: 'twins', who: pi, card, n: times });

    if (p.hand.length === 0) { finish(s, pi); return { ok: true, state: s }; }
    if (p.hand.length === 1 && !p.uno) s.unoWindow = pi;
    if (p.hand.length > 1) p.uno = false;

    const k = card.k;
    if (k === 'num' && s.cfg.sevenZero && card.v === 7) {
      const q = s.players[target];
      const before = s.players.map((x) => x.hand.slice());
      [p.hand, q.hand] = [q.hand, p.hand];
      fx(s, { t: 'swap', a: pi, b: target, steps: [before, s.players.map((x) => x.hand.slice())] });
      log(s, `${p.name} tukar kartu dengan ${q.name}.`);
      afterHandMove(s);
      nextTurn(s, 1);
    } else if (k === 'num' && s.cfg.sevenZero && card.v === 0) {
      const steps = [s.players.map((x) => x.hand.slice())];
      for (let r = 0; r < times; r++) {
        const order = [];
        let i = pi;
        do { order.push(i); i = step(s, i, 1); } while (i !== pi);
        const hands = order.map((j) => s.players[j].hand);
        order.forEach((j, n) => { s.players[step(s, j, 1)].hand = hands[n]; });
        steps.push(s.players.map((x) => x.hand.slice()));
      }
      fx(s, { t: 'rotate', times, dir: s.dir, steps });
      log(s, times > 1 ? `Semua oper kartu ${times} kali!` : 'Semua oper kartu ke pemain berikutnya.');
      afterHandMove(s);
      nextTurn(s, 1);
    } else if (k === 'skip') {
      const hit = [];
      for (let n = 1; n <= times; n++) hit.push(step(s, pi, n));
      fx(s, { t: 'skipped', who: hit, n: times });
      nextTurn(s, 1 + times);
    } else if (k === 'rev') {
      if (times % 2) s.dir *= -1;
      fx(s, { t: 'reverse', n: times, dir: s.dir, changed: times % 2 === 1 });
      if (alive(s).length === 2 && times % 2) { fx(s, { t: 'skipped', who: [step(s, pi, 1)], n: 1 }); nextTurn(s, 2); }
      else nextTurn(s, 1);
    } else if (k === 'skipall') {
      fx(s, { t: 'skipped', who: others, all: true });
      nextTurn(s, 0);
    } else if (drawVal(card) > 0) {
      if (k === 'wrd4') s.dir *= -1;
      s.stack += drawVal(card); s.stackMin = drawVal(card);
      if (s.cfg.stack) {
        nextTurn(s, 1);
      } else {
        const vi = step(s, pi, 1), n = s.stack;
        s.stack = 0; s.stackMin = 0;
        drawN(s, vi, n);
        fx(s, { t: 'hit', who: vi, n });
        log(s, `${s.players[vi].name} dapat +${n} dan dilewati.`);
        checkMercy(s, vi);
        nextTurn(s, 2);
      }
    } else if (k === 'roulette') {
      nextTurn(s, 1);
      s.phase = 'roulette';
    } else {
      nextTurn(s, 1);
    }
    return { ok: true, state: s };
  }

  function afterHandMove(s) {
    s.players.forEach((q, i) => {
      if (q.out) return;
      if (q.hand.length !== 1) q.uno = false; else q.uno = true;
      if (s.unoWindow === i && q.hand.length !== 1) s.unoWindow = null;
    });
    s.players.forEach((q, i) => { if (s.phase !== 'over') checkMercy(s, i); });
    if (s.phase === 'play' && s.players[s.cur].out) nextTurn(s, 1);
  }

  function totalCards(s) {
    return s.draw.length + s.disc.length + s.aside.length + s.players.reduce((a, p) => a + p.hand.length, 0);
  }

  const Engine = { twinsOf, COLORS, COLOR_NAME, KINDS, DEFAULT_CONFIG, deckSize, newGame, apply, canPlay, playable, top, alive, step, cardName, cardPoints, drawVal, isWild, totalCards };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(typeof self !== 'undefined' ? self : this);
