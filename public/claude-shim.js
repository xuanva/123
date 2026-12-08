/* window.claude outside claude.ai.
 * The game (index.html) was built as a claude.ai artifact and talks to claude.use('db' | 'user' | 'room' | 'sample').
 * This file gives it the same calls, backed by this app's own server (/api/*), so the page runs unchanged.
 * If the server cannot be reached (e.g. index.html opened as a file), use() answers null and the game plays offline,
 * exactly as it does on claude.ai when the user is not signed in. */
(function () {
  'use strict';
  var API = '/api';
  var cfg = fetch(API + '/config', { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; });

  function rid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
    return (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---- user: a stable id for this browser; admin = opened once with ?admin=KEY (the server's ADMIN_KEY) ---- */
  var UID = lsGet('xv_uid'); if (!UID) { UID = rid(); lsSet('xv_uid', UID); }
  (function () {
    try {
      var u = new URL(location.href), k = u.searchParams.get('admin');
      if (k != null) { lsSet('xv_admin_key', k); u.searchParams.delete('admin'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
    } catch (e) {}
  })();

  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }
  async function call(method, url, body) {
    var r;
    try {
      r = await fetch(API + url, { method: method, cache: 'no-store',
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
        body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch (e) { throw err('unavailable', 'network'); }
    var j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw err((j && j.code) || (r.status === 429 ? 'rate_limited' : 'unavailable'), j && j.error);
    return j;
  }
  function split(p) { var i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; }
  function enc(p) { var a = split(p); return '/doc/' + encodeURIComponent(a[0]) + '/' + encodeURIComponent(a[1]); }
  function snap(id, exists, data) { return { id: id, exists: exists, data: function () { return data; } }; }

  /* ---- writes: skip a save that changes nothing. Save time stamps (savedAt, at) never count; what only ticks along
     (position, game clock, play time) is sent at most every 30 s: other games see you move through the room every
     ~1 s anyway. So the game can save every few seconds and the database only gets real changes. ---- */
  var lastPut = {}, STAMP = { savedAt: 1, at: 1 }, TICK = { pos: 1, clock: 1, playSec: 1 };
  function sig(d, all) {
    return JSON.stringify(d, function (k, v) { return STAMP[k] || (!all && TICK[k]) ? undefined : v; });
  }
  async function put(p, data) {
    var key = sig(data, false), full = sig(data, true), last = lastPut[p], now = Date.now();
    if (last && last.key === key && (last.full === full || (now - last.t < 30000 && document.visibilityState !== 'hidden'))) return;   // leaving: always send
    await call('PUT', enc(p), { data: data });
    lastPut[p] = { key: key, full: full, t: now };
  }

  /* ---- real time: collection(name).onSnapshot(cb) keeps a copy of the collection and asks only for what changed.
     The question rides on the room request (~1.2 s) when a room is open, else its own request every 4 s. ---- */
  var OVERLAP = 5000, watches = {};
  function watchOf(name) {
    var w = watches[name];
    if (!w) w = watches[name] = { since: 0, docs: {}, subs: [], loaded: null, fed: 0 };
    return w;
  }
  function feed(name, ch) {   // ch = { now, docs: [{ id, t, data | deleted }] } → tell subscribers if anything changed
    var w = watches[name]; if (!w || !ch) return;
    var changed = false;
    ch.docs.forEach(function (d) {
      var o = w.docs[d.id];
      if (d.deleted) { if (o) { delete w.docs[d.id]; changed = true; } }
      else if (!o || o.t !== d.t) { w.docs[d.id] = { t: d.t, data: d.data }; changed = true; }
    });
    w.since = Math.max(w.since, ch.now - OVERLAP); w.fed = Date.now();
    if (changed) emit(w);
  }
  function emit(w) {
    w.subs.forEach(function (s) {
      var list = Object.keys(w.docs).map(function (id) { return { id: id, t: w.docs[id].t, data: w.docs[id].data }; })
        .sort(function (a, b) { return b.t - a.t; }).slice(0, s.lim)
        .map(function (d) { return snap(d.id, true, d.data); });
      try { s.cb({ docs: list }); } catch (e) { console.error(e); }
    });
  }
  function watchBody() {
    var o = null;
    Object.keys(watches).forEach(function (n) { var w = watches[n]; if (w.subs.length && w.since) (o || (o = {}))[n] = w.since; });
    return o;
  }

  /* ---- db: doc(path).get/set/delete, collection(name).limit(n).onSnapshot(cb, onError) ---- */
  var db = {
    doc: function (p) {
      return {
        get: async function () { var j = await call('GET', enc(p)); return snap(split(p)[1], !!j.exists, j.data); },
        set: async function (data) { await put(p, JSON.parse(JSON.stringify(data))); },
        delete: async function () { delete lastPut[p]; await call('DELETE', enc(p)); }
      };
    },
    collection: function (name) {
      var lim = 400;
      var q = {
        limit: function (n) { lim = n; return q; },
        get: async function () {
          var j = await call('GET', '/docs/' + encodeURIComponent(name) + '?limit=' + lim);
          return { docs: j.docs.map(function (d) { return snap(d.id, true, d.data); }) };
        },
        onSnapshot: function (cb, onErr) {
          var w = watchOf(name), sub = { cb: cb, lim: lim }, stop = false, t = null;
          w.subs.push(sub);
          async function first() {
            var j = await call('GET', '/docs/' + encodeURIComponent(name) + '?limit=400');
            w.docs = {}; j.docs.forEach(function (d) { w.docs[d.id] = { t: d.t, data: d.data }; });
            w.since = j.now - OVERLAP; w.fed = Date.now();
          }
          async function tick() {
            if (stop) return;
            try {
              if (!w.loaded) w.loaded = first().catch(function (e) { w.loaded = null; throw e; });
              await w.loaded;
              if (!sub.seen) { sub.seen = true; emit({ docs: w.docs, subs: [sub] }); }
              // no open room feeding us lately: ask ourselves
              else if (Date.now() - w.fed > 3500) feed(name, await call('GET', '/docs/' + encodeURIComponent(name) + '?since=' + w.since));
            } catch (e) { if (onErr) try { onErr(e); } catch (x) {} }
            if (!stop) t = setTimeout(tick, document.visibilityState === 'hidden' ? 30000 : 4000);
          }
          tick();
          return function () { stop = true; clearTimeout(t); w.subs = w.subs.filter(function (x) { return x !== sub; }); };
        }
      };
      return q;
    }
  };

  var user = {
    id: async function () { return UID; },
    canEdit: async function () {
      var k = lsGet('xv_admin_key'); if (!k) return false;
      try { var r = await fetch(API + '/me', { headers: { 'x-admin-key': k }, cache: 'no-store' }); return !!(r.ok && (await r.json()).admin); }
      catch (e) { return false; }
    }
  };

  /* ---- room: presence(p) + onPeers(cb, onClose); one POST /api/room about every 1.2 s ---- */
  var PEER = rid(), room = null;
  function makeRoom() {
    var pending, have = false, listeners = [], timer = null, busy = false, fails = 0, lastSend = 0;
    async function sync() {
      if (busy) return; busy = true; clearTimeout(timer);
      var body = { peer: PEER }; if (have) { body.presence = pending; have = false; }
      var wb = watchBody(); if (wb) body.watch = wb;
      try {
        var j = await call('POST', '/room', body); fails = 0; lastSend = Date.now();
        if (j.changes) Object.keys(j.changes).forEach(function (n) { feed(n, j.changes[n]); });
        var peers = j.peers.map(function (p) { return { peer: p.peer, isMe: p.peer === PEER, kind: 'viewer', guest: false, presence: p.presence }; });
        listeners.forEach(function (l) { try { l.cb({ peers: peers }); } catch (e) { console.error(e); } });
      } catch (e) {
        if (body.presence !== undefined && !have) { pending = body.presence; have = true; }
        if (++fails === 30) listeners.forEach(function (l) { if (l.close) try { l.close(); } catch (x) {} });
      }
      busy = false;
      timer = setTimeout(sync, document.visibilityState === 'hidden' ? 8000 : 1200);
    }
    addEventListener('pagehide', function () {
      try { navigator.sendBeacon(API + '/room', new Blob([JSON.stringify({ peer: PEER, presence: null })], { type: 'application/json' })); } catch (e) {}
    });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') sync(); });
    sync();
    return {
      presence: async function (p) {
        pending = p; have = true;
        if (Date.now() - lastSend > 400) sync();
      },
      onPeers: function (cb, onClose) { listeners.push({ cb: cb, close: onClose }); return function () { listeners = listeners.filter(function (l) { return l.cb !== cb; }); }; }
    };
  }

  /* ---- sample: SAMPLE(messages, { onText }) → { text }, streamed from Claude through /api/sample ---- */
  async function sample(messages, opts) {
    opts = opts || {};
    var r;
    try {
      r = await fetch(API + '/sample', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: UID, messages: messages }) });
    } catch (e) { throw err('unavailable'); }
    if (!r.ok) { var j = null; try { j = await r.json(); } catch (e) {} throw err((j && j.code) || (r.status === 429 ? 'rate_limited' : 'unavailable')); }
    var rd = r.body.getReader(), dec = new TextDecoder(), text = '';
    for (;;) {
      var c = await rd.read(); if (c.done) break;
      text += dec.decode(c.value, { stream: true });
      if (text.indexOf('\u0000ERR') >= 0) throw err('unavailable');
      if (opts.onText) try { opts.onText({ text: text }); } catch (e) {}
    }
    return { text: text };
  }

  window.claude = {
    use: async function (name) {
      var c = await cfg; if (!c) return null;   // no server: play offline
      if (name === 'db') return db;
      if (name === 'user') return user;
      if (name === 'room') return room || (room = makeRoom());
      if (name === 'sample') return c.ai ? sample : null;
      return null;
    }
  };
})();
