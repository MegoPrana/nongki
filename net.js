// NONGKI! online play: transport (Claude room, or a BroadcastChannel stand-in on localhost for testing)
// and the per-player view the host sends to each friend (only that player's own cards).
(function (root) {
  'use strict';

  // ---------- transport ----------
  async function roomApi() {
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (local && !(root.claude && root.claude.use)) { const lobby = mockRoom('lobby'); lobby.join = async (name) => mockRoom(name); return lobby; }
    if (!root.claude || !root.claude.use) return null;
    try { return await root.claude.use('room'); } catch (e) { return null; }
  }

  // Same calls as a Claude named room, over BroadcastChannel between tabs of one browser.
  function mockRoom(name) {
    const me = Math.random().toString(36).slice(2, 10);
    const ch = new BroadcastChannel('nongki-mock-' + name);
    const peers = new Map(); // peer -> {presence, seen}
    let mine = {};
    const evH = {}, peerH = [];
    const snapshot = () => [...peers.entries()].map(([peer, v]) => ({ peer, presence: v.presence, isMe: peer === me, sameTab: peer === me, kind: 'viewer', guest: false, by: null, updatedAt: v.seen }));
    const notify = (joined = [], left = [], updated = []) => { const ps = snapshot(); peerH.forEach((f) => f({ peers: ps, joined, left, updated })); };
    peers.set(me, { presence: mine, seen: Date.now() });
    const post = (m) => { try { ch.postMessage(m); } catch (e) { /* closed */ } };
    ch.onmessage = (ev) => {
      const m = ev.data;
      if (m.k === 'p') {
        const had = peers.has(m.peer);
        peers.set(m.peer, { presence: m.presence, seen: Date.now() });
        const p = snapshot().find((x) => x.peer === m.peer);
        if (!had) { notify([p]); post({ k: 'p', peer: me, presence: mine }); } else notify([], [], [p]);
      } else if (m.k === 'e') {
        (evH[m.topic] || []).forEach((f) => f({ topic: m.topic, data: m.data, peer: m.peer, isMe: false, sameTab: false, kind: 'viewer', guest: false, by: null }));
      } else if (m.k === 'bye') {
        if (peers.delete(m.peer)) notify([], [{ peer: m.peer, presence: {} }]);
      }
    };
    const beat = setInterval(() => {
      post({ k: 'p', peer: me, presence: mine });
      const now = Date.now();
      for (const [p, v] of peers) if (p !== me && now - v.seen > 3500) { peers.delete(p); notify([], [{ peer: p, presence: v.presence }]); }
    }, 900);
    return {
      name,
      emit: async (topic, data) => {
        post({ k: 'e', topic, data, peer: me });
        (evH[topic] || []).forEach((f) => f({ topic, data, peer: me, isMe: true, sameTab: true, kind: 'viewer', guest: false, by: null }));
      },
      on: (topic, fn) => { (evH[topic] = evH[topic] || []).push(fn); return () => { evH[topic] = evH[topic].filter((x) => x !== fn); }; },
      presence: async (patch) => {
        mine = Object.assign({}, mine, patch);
        for (const k in mine) if (mine[k] === null) delete mine[k];
        peers.set(me, { presence: mine, seen: Date.now() });
        post({ k: 'p', peer: me, presence: mine });
        notify([], [], [snapshot().find((x) => x.peer === me)]);
      },
      peers: snapshot,
      onPeers: (fn) => { peerH.push(fn); setTimeout(() => fn({ peers: snapshot(), joined: snapshot(), left: [], updated: [] }), 0); return () => {}; },
      connected: () => true,
      onConnection: (fn) => { setTimeout(() => fn(true), 0); return () => {}; },
      leave: async () => { post({ k: 'bye', peer: me }); clearInterval(beat); ch.close(); },
    };
  }

  // ---------- PeerJS transport (outside Claude: anyone with the link can play, no login) ----------
  // Star network: the host's browser is the hub. Same calls as the Claude room, for one game code.
  const PEER_OPTS = () => {
    const q = new URLSearchParams(location.search);
    return q.get('ps') ? { host: q.get('ps'), port: +(q.get('pp') || 9000), path: q.get('ppath') || '/', secure: q.get('psec') === '1' } : {};
  };
  function usePeer() {
    if (root.claude && root.claude.use) return false;
    const q = new URLSearchParams(location.search);
    if (q.get('peer') === '1') return true;
    return !(location.hostname === 'localhost' || location.hostname === '127.0.0.1');
  }
  function loadPeerLib() {
    if (root.Peer) return Promise.resolve(true);
    return new Promise((res) => {
      const sc = document.createElement('script');
      sc.src = 'peerjs.min.js';
      sc.onload = () => res(!!root.Peer); sc.onerror = () => res(false);
      document.head.appendChild(sc);
    });
  }
  async function peerRoom(code, role) {
    if (!(await loadPeerLib())) return null;
    const hostId = 'nongki-v1-' + code;
    const isHost = role === 'host';
    const evH = {}, peerH = [], connH = [];
    let mine = {}, myId = null, closed = false, connected = false;
    const pres = new Map(); // peer id -> {presence, seen}
    const conns = new Map(); // host: peer id -> DataConnection
    let toHost = null, lastHost = 0;
    const snapshot = () => [...pres.entries()].map(([peer, v]) => ({ peer, presence: v.presence, isMe: peer === myId, sameTab: peer === myId, kind: 'viewer', guest: false, by: null, updatedAt: v.seen }));
    const notify = (joined = [], left = [], updated = []) => { const ps = snapshot(); peerH.forEach((f) => { try { f({ peers: ps, joined, left, updated }); } catch (e) { console.error(e); } }); };
    const setConn = (c) => { if (c !== connected) { connected = c; connH.forEach((f) => f(c)); } };
    const fire = (topic, data, from) => (evH[topic] || []).forEach((f) => f({ topic, data, peer: from, isMe: from === myId, sameTab: from === myId, kind: 'viewer', guest: false, by: null }));
    const sendTo = (c, m) => { try { if (c && c.open) c.send(m); } catch (e) { /* closed */ } };
    const peerList = () => [...pres.entries()].map(([peer, v]) => ({ peer, presence: v.presence }));
    const pushList = () => conns.forEach((c) => sendTo(c, { k: 'peers', list: peerList() }));

    const opts = Object.assign({ debug: 0 }, PEER_OPTS());
    const peer = await new Promise((res) => {
      let tries = 0;
      const make = () => {
        const pr = isHost ? new root.Peer(hostId, opts) : new root.Peer(opts);
        pr.on('open', (id) => res(pr));
        pr.on('error', (e) => {
          // A host id still held from a reload frees itself after a few seconds.
          if (e.type === 'unavailable-id' && tries++ < 8) { pr.destroy(); setTimeout(make, 2500); }
          else if (!pr.open && e.type !== 'peer-unavailable') { pr.destroy(); res(null); }
        });
      };
      make();
    });
    if (!peer) return null;
    myId = peer.id;
    pres.set(myId, { presence: mine, seen: Date.now() });
    peer.on('disconnected', () => { if (!closed) setTimeout(() => { try { peer.reconnect(); } catch (e) { /* ignore */ } }, 1000); });

    let beat;
    if (isHost) {
      setConn(true);
      peer.on('connection', (c) => {
        c.on('open', () => { conns.set(c.peer, c); sendTo(c, { k: 'peers', list: peerList() }); });
        c.on('data', (m) => {
          if (!m || typeof m !== 'object') return;
          if (m.k === 'p' && m.presence && typeof m.presence === 'object') {
            const had = pres.has(c.peer);
            pres.set(c.peer, { presence: m.presence, seen: Date.now() });
            const me = snapshot().find((x) => x.peer === c.peer);
            if (had) notify([], [], [me]); else notify([me]);
            pushList();
          } else if (m.k === 'hb') { const v = pres.get(c.peer); if (v) v.seen = Date.now(); }
        });
        const drop = () => { conns.delete(c.peer); const v = pres.get(c.peer); if (pres.delete(c.peer)) { notify([], [{ peer: c.peer, presence: v.presence }]); pushList(); } };
        c.on('close', drop); c.on('error', drop);
      });
      beat = setInterval(() => {
        const now = Date.now();
        for (const [p, v] of pres) if (p !== myId && now - v.seen > 9000) { const c = conns.get(p); if (c) c.close(); conns.delete(p); pres.delete(p); notify([], [{ peer: p, presence: v.presence }]); }
        pushList();
      }, 2000);
    } else {
      const connect = () => {
        if (closed) return;
        const c = peer.connect(hostId, { reliable: true });
        c.on('open', () => { toHost = c; lastHost = Date.now(); setConn(true); sendTo(c, { k: 'p', presence: mine }); });
        c.on('data', (m) => {
          if (!m || typeof m !== 'object') return;
          lastHost = Date.now();
          if (m.k === 'peers' && Array.isArray(m.list)) {
            const before = new Set(pres.keys());
            pres.clear();
            for (const x of m.list) if (x && typeof x.peer === 'string') pres.set(x.peer, { presence: x.presence || {}, seen: Date.now() });
            if (!pres.has(myId)) pres.set(myId, { presence: mine, seen: Date.now() });
            const joined = snapshot().filter((x) => !before.has(x.peer));
            const left = [...before].filter((p) => !pres.has(p)).map((p) => ({ peer: p, presence: {} }));
            notify(joined, left, snapshot());
          } else if (m.k === 'e' && typeof m.topic === 'string') fire(m.topic, m.data, hostId);
        });
        const lost = () => { if (toHost === c) { toHost = null; setConn(false); } };
        c.on('close', lost); c.on('error', lost);
      };
      peer.on('error', (e) => { if (e.type === 'peer-unavailable') setConn(false); });
      connect();
      beat = setInterval(() => {
        if (toHost && toHost.open) sendTo(toHost, { k: 'hb' });
        if (Date.now() - lastHost > 7000) {
          // Host silent: show it as gone and dial again.
          if (pres.size > 1) { const left = [...pres.keys()].filter((p) => p !== myId).map((p) => ({ peer: p, presence: {} })); for (const p of [...pres.keys()]) if (p !== myId) pres.delete(p); notify([], left); }
          if (toHost) { try { toHost.close(); } catch (e) { /* ignore */ } toHost = null; }
          setConn(false); lastHost = Date.now(); connect();
        }
      }, 2000);
    }

    return {
      name: code, transport: 'peer',
      emit: async (topic, data) => {
        if (!isHost) throw new Error('only host emits');
        const m = { k: 'e', topic, data };
        if (data && data.to) { for (const [p, c] of conns) { const v = pres.get(p); if (v && v.presence.cid === data.to) sendTo(c, m); } }
        else conns.forEach((c) => sendTo(c, m));
      },
      on: (topic, fn) => { (evH[topic] = evH[topic] || []).push(fn); return () => { evH[topic] = evH[topic].filter((x) => x !== fn); }; },
      presence: async (patch) => {
        mine = Object.assign({}, mine, patch);
        for (const k in mine) if (mine[k] === null) delete mine[k];
        pres.set(myId, { presence: mine, seen: Date.now() });
        if (isHost) pushList(); else sendTo(toHost, { k: 'p', presence: mine });
        notify([], [], [snapshot().find((x) => x.peer === myId)]);
      },
      peers: snapshot,
      onPeers: (fn) => { peerH.push(fn); setTimeout(() => fn({ peers: snapshot(), joined: snapshot(), left: [], updated: [] }), 0); return () => { const i = peerH.indexOf(fn); if (i >= 0) peerH.splice(i, 1); }; },
      connected: () => connected,
      onConnection: (fn) => { connH.push(fn); setTimeout(() => fn(connected), 0); return () => { const i = connH.indexOf(fn); if (i >= 0) connH.splice(i, 1); }; },
      leave: async () => { closed = true; clearInterval(beat); conns.forEach((c) => c.close()); if (toHost) toHost.close(); setTimeout(() => peer.destroy(), 300); },
    };
  }

  // ---------- views ----------
  const enc = (c) => `${c.id}.${c.c}.${c.k}${c.v != null ? '.' + c.v : ''}`;
  function dec(s) {
    const [id, c, k, v] = s.split('.');
    const card = { id: +id, c, k };
    if (v !== undefined) card.v = +v;
    return card;
  }
  const ghost = (n, seed) => Array.from({ length: n }, (_, i) => ({ id: -1 - i - seed * 100, c: 'w', k: 'num', v: 0 }));

  function makeView(S, seat, offline) {
    const cfgKeys = ['hand', 'mercy', 'mercyOn', 'mercyEnd', 'stack', 'sevenZero', 'forcePlay', 'twins', 'unoPenalty', 'target'];
    const cfg = {}; cfgKeys.forEach((k) => (cfg[k] = S.cfg[k]));
    let fx = null;
    if (S.fx) {
      fx = { id: S.fx.id, turn: S.fx.turn, list: S.fx.list.map((e) => {
        const o = Object.assign({}, e);
        if (e.steps) o.steps = e.steps.map((st) => ({ n: st.map((h) => h.length), h: st[seat].map(enc) }));
        if (e.cards) o.cards = e.cards.map(enc);
        if (e.card) o.card = enc(e.card);
        return o;
      }) };
    }
    const v = {
      v: 2, seat, round: S.round, phase: S.phase, cur: S.cur, dir: S.dir, color: S.color, stack: S.stack, stackMin: S.stackMin,
      mustPlay: S.mustPlay, unoWindow: S.unoWindow, winner: S.winner, result: S.result, turnNo: S.turnNo, actNo: S.actNo, cfg,
      top: enc(S.disc[S.disc.length - 1]), dc: S.draw.length,
      pl: S.players.map((p, i) => ({ n: p.name, b: p.bot ? 1 : 0, s: p.score, o: p.out ? 1 : 0, u: p.uno ? 1 : 0, c: p.hand.length, f: offline && offline(i) ? 1 : 0, h: i === seat ? p.hand.map(enc) : undefined })),
      log: S.log.slice(-6), fx,
    };
    // Keep each message under the room's 4 KiB limit.
    const size = () => new TextEncoder().encode(JSON.stringify(v)).length;
    if (size() > 3800) v.log = v.log.slice(-2);
    if (size() > 3800 && v.fx) v.fx.list.forEach((e) => { if (e.steps) e.steps = e.steps.map((st) => ({ n: st.n, h: [] })); });
    if (size() > 3800 && v.fx) v.fx.list.forEach((e) => { if (e.cards) e.cards = e.cards.slice(-20); });
    if (size() > 3800) v.log = [];
    return v;
  }

  // Turns a view back into something shaped like the engine state, for the page to draw.
  function readView(v) {
    const players = v.pl.map((p, i) => ({ name: p.n, bot: !!p.b, score: p.s, out: !!p.o, uno: !!p.u, offline: !!p.f, hand: i === v.seat ? p.h.map(dec) : ghost(p.c, i + 1) }));
    let fx = null;
    if (v.fx) {
      fx = { id: v.fx.id, turn: v.fx.turn, list: v.fx.list.map((e) => {
        const o = Object.assign({}, e);
        if (e.steps) o.steps = e.steps.map((st) => st.n.map((n, i) => (i === v.seat && st.h.length === n ? st.h.map(dec) : ghost(n, i + 1))));
        if (e.cards) o.cards = e.cards.map(dec);
        if (e.card) o.card = dec(e.card);
        return o;
      }) };
    }
    return {
      v: 1, online: true, seat: v.seat, cfg: v.cfg, players, round: v.round, phase: v.phase, cur: v.cur, dir: v.dir, color: v.color,
      stack: v.stack, stackMin: v.stackMin, mustPlay: v.mustPlay, unoWindow: v.unoWindow, winner: v.winner, result: v.result,
      turnNo: v.turnNo, actNo: v.actNo, disc: [dec(v.top)], draw: new Array(v.dc), aside: [], log: v.log, fx, seq: v.log.length ? v.log[v.log.length - 1].n : 0,
    };
  }

  const Net = { roomApi, peerRoom, usePeer, makeView, readView };
  if (typeof module !== 'undefined' && module.exports) module.exports = Net;
  else root.Net = Net;
})(typeof self !== 'undefined' ? self : this);
