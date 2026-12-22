/* 🔎 Seat finder (tim-cho.html / finder.html): the office map of the game, for newcomers to find where everyone sits.
 * Built from the design page by scripts/build-finder.mjs. This file:
 *  1. puts who-sits-where (window.ROSTER, from /api/roster.js; saved by the admin in the app) on the map's seats,
 *     before the game builds its people list, and again live when the admin changes it (checked every 30 s);
 *  2. turns off the game parts: quests, coins, shop, bag, tasks, quizzes, check-ins, events, the AI boss;
 *  3. admin: sign in, edit / move seats on the map (saved on the server), print the seating plan.
 * Accounts and outfits stay: your character and last position are kept for your next sign-in. */
(function () {
  'use strict';
  var VI = document.documentElement.lang === 'vi';
  var t = function (vi, en) { return VI ? vi : en; };
  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim(); };
  var isGuest = function (s) { return /^Guest \d*$/.test(s.name || ''); };   // a visitor's desk (guestSeat in the game)
  var seatNum = function (v) { var s = String(v == null ? '' : v).trim(); return /^\d+$/.test(s) ? String(+s) : s; };

  /* ---------- 💾 stay signed in on this device (owner, 12/2026: "thêm lưu đăng nhập cho lần sau") ----------
     The game signs in by reloading the page with sessionStorage.whvn_go = { key, name, look }. When "Remember me" was ticked,
     that sign-in is kept in localStorage.xv_remember (no password, only who and the look) and replayed on the next visit, before
     the game starts. 🚪 Log out forgets it. Kept 60 days. */
  var REM = 'xv_remember', REM_DAYS = 60;
  try {
    var go0 = JSON.parse(sessionStorage.getItem('whvn_go') || 'null'), ok0 = sessionStorage.getItem('xv_rem_ok');
    if (go0 && !go0.guest && go0.key) {
      if (ok0 === '0') localStorage.removeItem(REM);
      else if (ok0 === '1' || localStorage.getItem(REM)) localStorage.setItem(REM, JSON.stringify({ key: go0.key, name: go0.name, look: go0.look || null, at: Date.now() }));
    } else if (!go0) {
      var rem0 = JSON.parse(localStorage.getItem(REM) || 'null');
      if (rem0 && rem0.key && Date.now() - (rem0.at || 0) < REM_DAYS * 864e5)
        sessionStorage.setItem('whvn_go', JSON.stringify({ t: Date.now(), key: rem0.key, name: rem0.name, look: rem0.look || undefined, creator: !rem0.look }));
    }
    sessionStorage.removeItem('xv_rem_ok');
  } catch (e) {}
  function rememberMe() {
    // the tick box under the password; its state rides along with the sign-in (the game reloads the page)
    var add = function () {
      var pw = document.getElementById('lgPw'); if (!pw || document.getElementById('lgRem')) return;
      var w = document.createElement('label'); w.id = 'lgRemW';
      w.style.cssText = 'display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600;color:#6d5b4c;margin:8px 0 0;cursor:pointer;text-transform:none;letter-spacing:0';
      w.innerHTML = '<input type="checkbox" id="lgRem" checked style="width:18px;height:18px;margin:0"> ' + t('Ghi nhớ đăng nhập trên máy này', 'Remember me on this device');
      var after = document.getElementById('lgPw2Wrap') || pw; after.parentNode.insertBefore(w, after.nextSibling);
    };
    var mark = function () { var c = document.getElementById('lgRem'); try { sessionStorage.setItem('xv_rem_ok', c && !c.checked ? '0' : '1'); } catch (e) {} };
    document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('#lgGo')) mark(); }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && /^lgPw2?$/.test(e.target.id)) mark(); }, true);
    // 🚪 log out (in the game) = forget this device
    document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('#bChar') && typeof started !== 'undefined' && started) { try { localStorage.removeItem(REM); } catch (x) {} } }, true);
    // the look changes in the game (🧑 Look): keep the remembered one up to date
    setInterval(function () {
      try {
        var r = JSON.parse(localStorage.getItem(REM) || 'null');
        if (r && typeof started !== 'undefined' && started && typeof ACTIVE !== 'undefined' && ACTIVE === r.key && player && player.look) {
          var lk = cleanLook(player.look); if (JSON.stringify(lk) !== JSON.stringify(r.look)) { r.look = lk; localStorage.setItem(REM, JSON.stringify(r)); }
        }
      } catch (e) {}
    }, 15000);
    // no coins on the guest "continue" button (owner, 12/2026: "xóa coin")
    var guestBtn = function () {
      var b = document.getElementById('lgResume'); if (!b || b.dataset.fx) return;
      b.dataset.fx = 1; b.innerHTML = '<b>▶ ' + t('Tiếp tục tham quan (khách)', 'Continue guest visit') + '</b>';
    };
    add(); guestBtn();
    new MutationObserver(function () { add(); guestBtn(); }).observe(document.documentElement, { childList: true, subtree: true });
  }

  /* ---------- 1. who sits where ---------- */
  var F = window.FINDER = { unmatched: [], v: null };
  /** seats of the map ← rows of the sheet (by floor + seat number). Returns the seats whose occupant changed. */
  F.apply = function (SEATS, R) {
    R = R || window.ROSTER; if (!R || !R.rows) return [];
    F.v = R.v;
    var by = {}, used = {}, changed = [], seen = {};
    R.rows.forEach(function (r) { by[r.floor + '/' + seatNum(r.num)] = r; });
    SEATS.forEach(function (s) {
      if (!s.num) return;                                  // named places of the map (boss, reception…) stay
      var key = s.floor + '/' + seatNum(s.num), r = by[key];
      var name = r ? r.name : '';
      if (!name && isGuest(s)) { used[key] = 0; return; }  // a visitor's desk stays theirs while the seat is free
      // two people with the same name: the second one gets the seat number, as in the game
      if (name) { var k = norm(name); if (seen[k]) name += ' (' + s.num + ')'; seen[k] = 1; }
      if (s.name !== name) changed.push(s);
      s.name = name; s.proj = r ? r.proj || '' : ''; s.team = r ? r.team || '' : ''; s.tags = r && r.tags ? r.tags.slice() : []; s.note = r ? r.note || '' : '';
      if (r) used[key] = 1;
    });
    F.unmatched = R.rows.filter(function (r) { return r.name && !used[r.floor + '/' + seatNum(r.num)]; });
    return changed;
  };

  /* the game script is done (it runs before DOMContentLoaded): now change what it does */
  document.addEventListener('DOMContentLoaded', function () {
    if (typeof SEATS === 'undefined' || typeof PEOPLE === 'undefined') return;   // not the game page
    try { strip(); } catch (e) { console.error('finder strip', e); }
    try { live(); } catch (e) { console.error('finder live', e); }
    try { adminButton(); } catch (e) { console.error('finder admin', e); }
    try { adminByName(); } catch (e) { console.error('finder admin name', e); }
    try { keepProfile(); } catch (e) { console.error('finder profile', e); }
    try { rememberMe(); } catch (e) { console.error('finder remember', e); }
    try { tourSetup(); } catch (e) { console.error('finder tour', e); }
    try { tetSetup(); } catch (e) { console.error('finder tet', e); }
    try { projTags(); } catch (e) { console.error('finder project tags', e); }
    try { phoneZoom(); } catch (e) { console.error('finder phone zoom', e); }
  });

  /* ---------- 📱 phones see more of the floor (owner 12/2026: "fix lỗi hiển thị trên điện thoại, zoom out ra chút trên điện thoại") ---------- */
  // on a narrow screen the map starts further out and the "go to a seat" zooms stop short of the desktop close-up
  function isPhone() { return Math.min(innerWidth, innerHeight) < 600; }
  window.finderPhone = isPhone;
  function phoneZoom() {
    if (isPhone() && cam.z > 2) cam.z = 2;
    // the top buttons: 2 even rows of 3 on a phone instead of one row cut off at the edge
    var st = document.createElement('style');
    st.textContent = '@media (max-width:600px){#tools{flex-wrap:wrap!important;overflow:visible!important;row-gap:6px!important;column-gap:6px!important}' +
      '#tools>*{flex:1 1 30%!important;min-width:0!important;max-width:none!important;font-size:12.5px!important;padding:7px 4px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#tetChip{bottom:calc(10px + env(safe-area-inset-bottom))!important}}';
    document.head.appendChild(st);
    if (typeof focusOn === 'function' && !focusOn.__phone) {
      var f0 = focusOn;
      focusOn = function (s) { var z = cam.z; f0(s); if (isPhone()) cam.z = Math.min(cam.z, Math.max(z, 2.6)); };
      focusOn.__phone = true;
    }
  }

  /* ---------- your character follows you to the next sign-in, on any device ----------
     The game keeps the look in the account (claims/<key>.look) only while it still has the sign-in in memory, which a page
     reload after signing in forgets: then the next sign-in elsewhere asks to create the character again. Take the account
     back after the reload, so the game's own save (every 20 s and on log out) writes the look to the server. */
  function keepProfile() {
    var busy = false;
    setInterval(async function () {
      if (busy) return;
      try {
        if (!started || typeof ACTIVE === 'undefined' || !ACTIVE || ACTIVE === 'guest' || LOGIN.claim) return;
        busy = true;
        var c = await getClaim(ACTIVE);
        if (c && c.h && player.seat && seatKey(player.seat.name) === ACTIVE) { LOGIN.claim = c; LOGIN.seat = LOGIN.seat || player.seat; lgSaveLook(); }
      } catch (e) {} finally { busy = false; }
    }, 3000);
  }

  /* ---------- 2. no game: only the map, people, search, lift, chat, outfits ---------- */
  function strip() {
    var css = document.createElement('style');
    css.textContent = '#bQuest,#bShop,#bBag,#bBook,#bSave,#hud .econ,#stats,#taskBox,#evBox,#socBtn,#cHint,#bFashion,#actPanel,#contBox,#lgReset,.lgreset,.wallet{display:none!important}' +
      '#finderAdmin .fa-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}#finderAdmin input[type=text]{flex:1;min-width:220px;padding:9px 11px;border-radius:10px;border:2px solid #d8c7b4;font:inherit}' +
      '#finderAdmin .fa-st{background:#fff8ee;border-radius:12px;padding:10px 12px;margin:8px 0;line-height:1.55;font-size:14px}#finderAdmin .fa-err{color:#b3261e;font-weight:600}' +
      '#finderAdmin .fa-warn{max-height:140px;overflow:auto;font-size:13px;color:#8a5a00}#finderAdmin .fa-help{font-size:13px;color:#6d5b4c;line-height:1.5}' +
      '#finderAdmin h2{margin:0 0 6px}#finderAdmin .msub{margin-bottom:6px}#finderAdmin .fa-l{display:block;font-size:13px;font-weight:600;color:#6d5b4c;margin:8px 0 0}' +
      '#finderAdmin .fa-l input{display:block;width:100%;box-sizing:border-box;margin-top:3px}#finderAdmin .fa-tag{font-size:13px;display:inline-flex;gap:4px;align-items:center;background:#f3ede4;border-radius:9px;padding:4px 8px}' +
      // ⚙️ the seating editor (openAdmin)
      '#faEd{position:fixed;inset:0;z-index:99000;background:#f6efe4;display:flex;flex-direction:column;font-family:inherit;color:#3b2f25}' +
      '#faEd .btn{padding:7px 12px}#faEd .ed-top,#faEd .ed-tabs{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 12px;background:#fffaf3;border-bottom:1px solid #e6d8c6}' +
      '#faEd .ed-t{font-size:17px}#faEd .ed-st{font-size:13px;color:#7a6654}#faEd .ed-sp{flex:1}#faEd #edQ{flex:1;min-width:180px;max-width:360px;padding:8px 12px;border-radius:12px;border:2px solid #d8c7b4;font:inherit}' +
      '#faEd .ed-tabs small{opacity:.7;font-weight:500}#faEd .ed-mv{background:#ff9800;color:#fff;font-weight:600;padding:8px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}' +
      '#faEd .ed-body{flex:1;display:flex;min-height:0}#faEd .ed-map{flex:1;overflow:auto;background:#ece3d6;padding:10px}#faEd .ed-map svg{display:block;background:#fbf8f3;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.12);touch-action:none;user-select:none;min-width:100%}' +
      '#faEd .es{cursor:pointer}#faEd .es:hover circle:last-of-type{stroke:#ffd54f;stroke-width:1.6}#faEd text.n{font:700 5.4px Arial;fill:#fff;text-anchor:middle;pointer-events:none}' +
      '#faEd text.nm{font:700 4px Arial;fill:#111;text-anchor:middle;paint-order:stroke;stroke:#fff;stroke-width:1.6px;stroke-linejoin:round;pointer-events:none}' +
      '#faEd .ed-side{width:340px;max-width:42vw;overflow:auto;background:#fffaf3;border-left:1px solid #e6d8c6;padding:12px 14px}#faEd .ed-h{font-weight:700;margin:4px 0 6px}#faEd .ed-help{font-size:13px;line-height:1.55;color:#6d5b4c;margin-bottom:10px}' +
      '#faEd .ed-row{display:block;width:100%;text-align:left;border:0;background:#fff;border-radius:10px;padding:7px 10px;margin:4px 0;font:inherit;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.08)}#faEd .ed-row small{display:block;color:#8a7764}' +
      '#faEd .fa-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}#faEd .fa-l{display:block;font-size:13px;font-weight:600;color:#6d5b4c;margin:8px 0 0}' +
      '#faEd .fa-l select,#faEd .fa-l input{display:block;width:100%;box-sizing:border-box;margin-top:3px;padding:9px 11px;border-radius:10px;border:2px solid #d8c7b4;font:inherit}#faEd .fa-tag{font-size:13px;display:inline-flex;gap:4px;align-items:center;background:#f3ede4;border-radius:9px;padding:4px 8px}' +
      '#faEd .ed-key{font-size:12.5px;padding:6px 12px;background:#fffaf3;border-top:1px solid #e6d8c6;color:#6d5b4c;line-height:1.7}#faEd .ed-key span{margin-right:14px;white-space:nowrap}#faEd .ed-key i{display:inline-block;width:11px;height:11px;border-radius:50%;vertical-align:-1px;margin-right:4px;box-sizing:border-box}' +
      '#faEd text.pj{font:700 3.6px Arial;fill:#fff;text-anchor:middle;pointer-events:none}#faEd .es.dim{opacity:.18}' +
      '#faEd .ed-pj{display:flex;gap:6px;align-items:center;flex-wrap:wrap;max-height:84px;overflow-y:auto;padding:6px 12px;background:#fffaf3;border-bottom:1px solid #e6d8c6;font-size:13px}' +
      '#faEd .ed-pj>*{flex-shrink:0}#faEd .ed-pj b{white-space:nowrap;color:#6d5b4c}#faEd .pjc{white-space:nowrap;border:2px solid transparent;border-radius:999px;padding:3px 10px;background:#fff;font:inherit;font-size:12.5px;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.1)}' +
      '#faEd .pjc i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}#faEd .pjc.on{border-color:#e53935;background:#fff3e0;font-weight:700}' +
      '#faEd .seg{display:inline-flex;border:2px solid #d8c7b4;border-radius:11px;overflow:hidden}#faEd .seg button{border:0;background:#fff;padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}#faEd .seg button.on{background:#8b5e34;color:#fff;font-weight:700}' +
      '.ed-ghost{position:fixed;z-index:99999;pointer-events:none;background:#ff9800;color:#fff;font-weight:700;padding:5px 10px;border-radius:10px;box-shadow:0 4px 12px rgba(0,0,0,.3)}' +
      '@media (max-width:760px){#faEd .ed-body{flex-direction:column}#faEd .ed-side{width:auto;max-width:none;border-left:0;border-top:1px solid #e6d8c6;max-height:46vh}#faEd .ed-st{display:none}}';
    document.head.appendChild(css);
    var noop = function () {};
    // tasks, quizzes, minigames, the AI boss, colleagues asking questions, events, quests, coins, energy
    window.setTask = noop; window.genTask = function () { return null; };
    window.popQuiz = function () { return false; };
    window.bossTalk = noop; window.openGame = noop; window.openAsk = noop; window.openSocial = noop; window.socNow = noop;
    window.openCheckin = noop; window.openEnh = noop; window.openBox = noop; window.startExam = noop; window.openJourney = noop;
    window.questCheck = noop; window.stat = noop; window.addCoins = noop;
    // colleagues who are not online work at their desk; now and then (every few minutes) one gets up — coffee, printer, WC,
    // a word with a colleague — stays a few seconds and goes back to the seat. Only a couple walk at a time, so the floor is
    // alive but you still find everyone at their desk (owner, 12/2026: "di chuyển như npc nhưng rất ít rồi quay lại chỗ ngồi").
    // The colleague being looked up in 🔎 search is sent straight back to the seat. Someone online is shown by their own device (netHide).
    var SIT = function () { return 120 + Math.random() * 300; };          // seconds at the desk between two short trips
    window.agentsUpdate = function (dt) {
      if (!FL || !FL.seats || !POIS[FL.id]) return;
      var maxW = Math.max(1, Math.min(3, Math.round(FL.seats.length * 0.025))), walking = 0, i, s, a;
      for (i = 0; i < FL.seats.length; i++) { a = FL.seats[i].ag; if (a && a.mode !== 'sit') walking++; }
      var hl = (typeof highlight !== 'undefined' && highlight) ? highlight.s : null;
      for (i = 0; i < FL.seats.length; i++) {
        s = FL.seats[i]; a = s.ag; if (!a || !s.name) continue;
        if (!a.fd) { a.fd = 1; if (a.mode !== 'sit') { try { pSeatFree(s); } catch (e) {} a.mode = 'sit'; a.moving = false; a.path = null; a.sitPose = false; } a.t = T + 20 + Math.random() * 400; }
        if (s === hl || s.netHide || s === player.seat) {                // looked up / online / you: at the desk
          if (a.mode !== 'sit') { a.mode = 'sit'; a.moving = false; a.path = null; a.sitPose = false; a.t = T + SIT(); }
          continue;
        }
        if (a.mode === 'sit') {
          if (T > a.t && walking < maxW) {
            var tgt = null;
            if (Math.random() < 0.3) { var others = FL.seats.filter(function (o) { return o.name && o !== s && o.ag && o.ag.mode === 'sit' && Math.hypot(o.x - s.x, o.y - s.y) < 160; });
              var o = others[Math.floor(Math.random() * others.length)]; if (o) tgt = standPt(o); }
            if (!tgt) { var p = POIS[FL.id][Math.floor(Math.random() * POIS[FL.id].length)]; tgt = [p[1][0] + (Math.random() - 0.5) * 14, p[1][1] + (Math.random() - 0.5) * 10]; }
            if (startWalk(s, tgt[0], tgt[1], 'go')) walking++; else a.t = T + 30 + Math.random() * 60;
          }
        } else if (a.mode === 'go') { if (stepAgent(a, dt, 28)) { a.mode = 'idle'; a.t = T + 5 + Math.random() * 8; a.dir = [Math.random() < 0.5 ? -1 : 1, 0]; } }
        else if (a.mode === 'idle') { a.moving = false; if (T > a.t) { var b = standPt(s); if (!startWalk(s, b[0], b[1], 'back')) { a.mode = 'sit'; a.t = T + SIT(); } } }
        else if (a.mode === 'back') { if (stepAgent(a, dt, 28)) { a.mode = 'sit'; a.t = T + SIT(); } }
        else { try { pSeatFree(s); } catch (e) {} a.mode = 'sit'; a.moving = false; a.path = null; a.sitPose = false; a.t = T + SIT(); }
      }
    };
    window.bossUpdate = noop;
    // 💡 evening: the office lights are on (owner, 12/2026: "buổi tối thì có đèn nhé tối quá"). Ceiling lights on a grid over
    // every walkable part of the floor make warm pools of light; desks with someone at them glow a little (screen / desk lamp).
    // Only what has no light (outside the building) stays dark, and lighter than before. Floor 1 outside and B1: as the game.
    if (typeof drawNight === 'function') {
      var night0 = drawNight, LIT = {};
      var lightsOf = function (f) {
        if (LIT[f.id]) return LIT[f.id];
        // inside the building = the floor drawing is not the dark background there (prepareFloor paints #2a2d33 first)
        var out = [], step = 38, px = null;
        try { px = f.map.getContext('2d').getImageData(0, 0, f.map.width, f.map.height).data; } catch (e) {}
        var inside = function (x, y) {
          if (!px) return true;
          var i = Math.round((x - f.x0) * K), j = Math.round((y - f.y0) * K);
          if (i < 0 || j < 0 || i >= f.map.width || j >= f.map.height) return false;
          var o = (j * f.map.width + i) * 4; return Math.abs(px[o] - 42) + Math.abs(px[o + 1] - 45) + Math.abs(px[o + 2] - 51) > 18;
        };
        for (var y = f.y0 + step / 2; y < f.y0 + f.h; y += step) for (var x = f.x0 + step / 2; x < f.x0 + f.w; x += step) {
          var n = 0; [[0, 0], [-9, 0], [9, 0], [0, -9], [0, 9]].forEach(function (q) { if (inside(x + q[0], y + q[1])) n++; });
          if (n >= 3) out.push([x, y]);
        }
        return (LIT[f.id] = out);
      };
      window.drawNight = function () {
        if (!FL || FL.id === 'B1' || FL.outdoor || !FL.free) return night0.apply(this, arguments);
        var d = darkness(gameHour()); if (d <= 0.01) return;
        if (lightCv.width !== cv.width || lightCv.height !== cv.height) { lightCv.width = cv.width; lightCv.height = cv.height; }
        lctx.globalCompositeOperation = 'source-over'; lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, lightCv.width, lightCv.height);
        lctx.fillStyle = 'rgba(10,16,42,' + (0.42 * d) + ')'; lctx.fillRect(0, 0, lightCv.width, lightCv.height);
        lctx.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (VW / 2 - cam.x * cam.z), DPR * (VH / 2 - cam.y * cam.z));
        lctx.globalCompositeOperation = 'destination-out';
        var x0 = cam.x - VW / 2 / cam.z - 60, x1 = cam.x + VW / 2 / cam.z + 60, y0 = cam.y - VH / 2 / cam.z - 60, y1 = cam.y + VH / 2 / cam.z + 60;
        var L = lightsOf(FL).filter(function (p) { return p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1; });
        var hole = function (x, y, r, a) { var g = lctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(0,0,0,' + a + ')'); g.addColorStop(0.55, 'rgba(0,0,0,' + (a * 0.8) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); lctx.fillStyle = g; lctx.beginPath(); lctx.arc(x, y, r, 0, 7); lctx.fill(); };
        L.forEach(function (p) { hole(p[0], p[1], 40, 0.8); });
        hole(player.x, player.y - 6, 26, 0.9);
        // 💡 yellow lights all along every row of desks (owner, 12/2026: "đèn vàng theo cả dãy luôn"): a linear pendant over each row
        var rows = (FL.desks || []).filter(function (r) { return Math.max(r.w, r.h) >= 40 && r.x + r.w > x0 && r.x < x1 && r.y + r.h > y0 && r.y < y1; });
        var strip = function (c, r, R, stops) {        // a glow along the row's long axis, fading out across it
          var v = r.h > r.w, len = (v ? r.h : r.w) + 10, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
          c.save(); c.translate(cx, cy); if (v) c.rotate(Math.PI / 2);
          var g = c.createLinearGradient(0, -R, 0, R); stops.forEach(function (st) { g.addColorStop(st[0], st[1]); });
          c.fillStyle = g; c.fillRect(-len / 2, -R, len, 2 * R);
          c.restore();
        };
        rows.forEach(function (r) { strip(lctx, r, 30, [[0, 'rgba(0,0,0,0)'], [0.5, 'rgba(0,0,0,.95)'], [1, 'rgba(0,0,0,0)']]); });
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(lightCv, 0, 0); ctx.restore();
        // the warm light itself, and a soft glow at the desks where someone works
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        L.forEach(function (p) { var g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 30); g.addColorStop(0, 'rgba(255,214,150,' + (0.16 * d) + ')'); g.addColorStop(1, 'rgba(255,214,150,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], 30, 0, 7); ctx.fill(); });
        rows.forEach(function (r) {
          strip(ctx, r, 22, [[0, 'rgba(255,196,80,0)'], [0.5, 'rgba(255,196,80,' + (0.34 * d) + ')'], [1, 'rgba(255,196,80,0)']]);
          var v = r.h > r.w, len = (v ? r.h : r.w) * 0.92, cx = r.x + r.w / 2, cy = r.y + r.h / 2;     // the fixture itself
          ctx.fillStyle = 'rgba(255,226,140,' + (0.75 * d) + ')';
          if (v) ctx.fillRect(cx - 0.8, cy - len / 2, 1.6, len); else ctx.fillRect(cx - len / 2, cy - 0.8, len, 1.6);
        });
        FL.seats.forEach(function (st) {
          if (!st.name || (st.ag && st.ag.mode !== 'sit') || st.x < x0 || st.x > x1 || st.y < y0 || st.y > y1) return;
          var x = st.x + st.dir[0] * 9, y = st.y + st.dir[1] * 9, g = ctx.createRadialGradient(x, y, 0, x, y, 12);
          g.addColorStop(0, 'rgba(190,220,255,' + (0.22 * d) + ')'); g.addColorStop(1, 'rgba(190,220,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
        });
        ctx.restore();
      };
    }
    // no game day (no lunch / home / "end of the day" screen); the light follows real Vietnam time (finder-search.js gameHour)
    window.dayUpdate = function () {
      try { var hb = document.getElementById('homeBtn'); if (hb) hb.style.display = 'none'; renderAct(false); } catch (e) {}
    };
    window.goHome = noop;
    // no money: no coins on the floor, no paid spot actions, no rank badges on name tags
    window.doAct = noop; window.renderAct = noop; window.drawCoins = noop; window.econUpdate = noop;
    try { for (var f in FLOORS) FLOORS[f].coins = []; } catch (e) {}
    try { RANKS.forEach(function (r) { r.ic = ''; }); } catch (e) {}
    // the outfit shop costs coins: a free "Look" button opens the character creator instead
    var bf = document.getElementById('bFashion');
    if (bf && !document.getElementById('bLook')) {
      var bl = document.createElement('button'); bl.className = 'btn'; bl.id = 'bLook'; bl.textContent = t('🧑 Ngoại hình', '🧑 My look');
      bl.onclick = function () { try { if (player.seat) lgCreator(player.seat); } catch (e) {} };
      bf.parentNode.insertBefore(bl, bf);
    }
    tidyTop();
    var br = document.querySelector('#hud .brand'); if (br) br.innerHTML = 'WHVN <b style="color:#e53935">S</b>map · ';
    var calm = function () {
      try { BOSS.on = false; if (bossWho) { bossWho.bossOut = false; bossWho = null; } } catch (e) {}
      try { taskNext = 1e12; } catch (e) {}
      try { if (TASK) { TASK = null; renderTask(); } } catch (e) {}
      try { CHK.next = 1e9; CHK.s = null; } catch (e) {}
      try { evNext = 1e15; if (EV) { EV = null; evRender(); } } catch (e) {}
      try { BOSS.seek = false; } catch (e) {}
    };
    calm(); setInterval(calm, 1000);
    // the morning weather forecast talks about mood and work: game only
    if (typeof toast === 'function') { var to = toast; window.toast = function (m) { if (/forecast|Dự báo hôm nay|working day|ngày làm việc/.test(String(m))) return; return to.apply(this, arguments); }; }
    // the info card: no "Socialize" / "Ask" buttons
    if (typeof showInfo === 'function') {
      var si = showInfo;
      window.showInfo = function (s) { si.apply(this, arguments); document.querySelectorAll('#iSoc,#infoBody .socTag,#infoBody .askB,#infoBody [onclick*="openAsk"]').forEach(function (b) { b.remove(); }); };
    }
    // first visit: a short guide instead of the game tutorial
    window.startTutorial = function () {
      showDialog('sys', [
        t('Chào mừng {name} tới toà nhà HAREC — 4A Láng Hạ! 👋', 'Welcome {name} to HAREC Building — 4A Lang Ha! 👋'),
        t('Bấm nút 🔎 Tìm chỗ ngồi (hoặc phím /) và gõ tên, số ghế hay dự án. Bản đồ bay tới chỗ của đồng nghiệp; bấm "Dẫn tôi tới" để nhân vật dẫn đường (kể cả đi thang máy).',
          'Press 🔎 Find a seat (or the / key) and type a name, seat number or project. The map flies to the colleague; press "Walk me there" and your character leads the way (lift included).'),
        t('Chuyển tầng bằng các nút 8 · 3A · 1 · B1. Sơ đồ chỗ ngồi tự cập nhật khi quản trị đổi chỗ trên bản đồ.',
          'Switch floors with the 8 · 3A · 1 · B1 buttons. The seating plan updates by itself when the admin moves people on the map.')
      ], function () { SAVE.tut = 'done'; try { persist(); } catch (e) {} });
    };
    var help = document.getElementById('help');
    if (help) help.textContent = t('🔎 Phím / để tìm đồng nghiệp · WASD / ↑↓←→ di chuyển · Bấm sàn để đi · Bấm vào người để xem chỗ · Lăn chuột để phóng to',
      '🔎 Press / to find a colleague · WASD / ↑↓←→ move · Click the floor to walk · Click people to see their seat · Scroll to zoom');
  }

  /* ---------- a tidy top bar (owner, 12/2026: "bỏ bản vẽ gốc, các item sắp xếp gọn gàng cân đối") ----------
     No "Original plan" button (nor the P key). The buttons on the right: all the same width, in two even rows
     (3 + 3; with the admin button 4 + 3, the short row centred), always in the same order. The 🔎 search pill sits centred in
     the space between the card on the left and the buttons; too little space → right under the card on the left. */
  function tidyTop() {
    window.togglePlan = function () {};
    var css = document.createElement('style');
    css.textContent = '#bPlan,#searchWrap{display:none!important}#bMySeat::before{content:"📍 "}' +
      '#bMySeat{order:1}#bLook{order:2}#bChat{order:3}#bOnline{order:4}#bSeatAdmin{order:5}#tools>[data-lang-switch]{order:6}#bChar{order:7}' +
      '#tools>.btn{justify-content:center;text-align:center;white-space:nowrap;box-sizing:border-box}' +
      '@media (min-width:1151px){#tools{justify-content:center;max-width:none}#tools>.btn{width:var(--tw,auto)}}' +
      '@media (max-width:1150px){#fsRes{bottom:18px!important}#fsBtn{padding:9px 14px!important}}';
    document.head.appendChild(css);
    var busy = false;
    function lay() {
      if (busy) return; busy = true;
      try { core(); } finally { busy = false; }
      // the "looking for… / found" pill goes under everything at the top
      try {
        var rd = document.getElementById('fsRadar'), bottom = 0;
        ['hud', 'fsBtn', 'tools'].forEach(function (id) { var e = document.getElementById(id); if (e && getComputedStyle(e).display !== 'none') { var r = e.getBoundingClientRect(); if (r.top < innerHeight / 2) bottom = Math.max(bottom, r.bottom); } });
        if (rd && bottom) rd.style.top = (bottom + 10) + 'px';
      } catch (e) {}
    }
    function core() {
      {
        var tools = document.getElementById('tools'), hud = document.getElementById('hud'), fb = document.getElementById('fsBtn');
        if (!tools) return;
        if (innerWidth <= 1150) {      // phone / tablet: card, search, buttons stacked at the top (nothing over the lift panel at the bottom)
          tools.style.width = ''; tools.style.removeProperty('--tw');
          if (fb && hud) {
            var hb = hud.getBoundingClientRect();
            fb.style.top = (hb.bottom + 8) + 'px'; fb.style.bottom = 'auto'; var fw = Math.min(innerWidth - 2 * hb.left, 600); fb.style.left = (hb.left + fw / 2) + 'px'; fb.style.width = fw + 'px'; fb.style.minWidth = '0';
            tools.style.top = (hb.bottom + 8 + fb.getBoundingClientRect().height + 8) + 'px';
          }
          return;
        }
        tools.style.top = '';
        if (fb) fb.style.bottom = '';
        var bs = [].filter.call(tools.children, function (b) { return b.classList.contains('btn') && getComputedStyle(b).display !== 'none'; });
        tools.style.removeProperty('--tw'); tools.style.width = 'max-content';
        var w = 0; bs.forEach(function (b) { w = Math.max(w, b.getBoundingClientRect().width); });
        w = Math.ceil(w) + 2;
        var cols = bs.length <= 4 ? bs.length : Math.ceil(bs.length / 2), gap = 8;
        tools.style.setProperty('--tw', w + 'px'); tools.style.width = (cols * w + (cols - 1) * gap) + 'px';
        if (fb && hud) {
          var l = hud.getBoundingClientRect().right + 16, r = tools.getBoundingClientRect().left - 16, room = r - l;
          var hr = hud.getBoundingClientRect(), low = room < 300;
          fb.style.minWidth = '0';
          if (low) { fb.style.left = (hr.left + hr.width / 2) + 'px'; fb.style.width = Math.max(hr.width, 300) + 'px'; fb.style.top = (hr.bottom + 10) + 'px'; }   // under the card on the left
          else { fb.style.left = ((l + r) / 2) + 'px'; fb.style.width = Math.min(room, 440) + 'px'; fb.style.top = ''; }
        }
      }
    }
    addEventListener('resize', lay);
    var t0 = null, later = function () { clearTimeout(t0); t0 = setTimeout(lay, 30); };
    var go = function () {
      lay();
      var tools = document.getElementById('tools'); if (tools) new MutationObserver(later).observe(tools, { childList: true, subtree: true, characterData: true });
      var hud = document.getElementById('hud'); if (hud) new MutationObserver(later).observe(hud, { childList: true, subtree: true, characterData: true });
    };
    setTimeout(go, 0); setTimeout(lay, 800); if (document.fonts) document.fonts.ready.then(lay);
  }

  /* ---------- live: the sheet changed → seats change on the open page ---------- */
  function live() {
    var busy = false;
    async function check() {
      if (busy || document.visibilityState === 'hidden') return; busy = true;
      try {
        var r = await fetch('/api/roster?v=' + encodeURIComponent(F.v || ''), { cache: 'no-store' });
        var j = r.ok ? await r.json() : null;
        if (j && j.rows && j.v !== F.v) update(j);
      } catch (e) {}
      busy = false;
    }
    setInterval(check, 30000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
    F.refresh = check;
  }
  function update(R, mine) {
    var looks = {};
    SEATS.forEach(function (s) { if (s.name && s.look) looks[norm(s.name)] = { look: s.look, eq: s.remoteEq }; });   // a moved person keeps their look
    var changed = F.apply(SEATS, R);
    window.ROSTER = R;
    PEOPLE.splice(0, PEOPLE.length); SEATS.forEach(function (s) { if (s.name) PEOPLE.push(s); });
    changed.forEach(function (s) {
      var lk = s.name && looks[norm(s.name)];
      if (lk) { s.look = lk.look; s.remoteEq = lk.eq; } else { delete s.look; delete s.remoteEq; }
      s.online = false;
      s.ag = s.name && typeof FL !== 'undefined' && FL && s.floor === FL.id ? { mode: 'sit', t: T + 5 + Math.random() * 60 } : null;
    });
    if (R.news && R.news.length && typeof SEAT_NEWS !== 'undefined') SEAT_NEWS.splice(0, SEAT_NEWS.length, ...R.news);
    // my own seat moved?
    try {
      if (player && player.seat && player.name) {
        var me = SEATS.find(function (s) { return s.name && norm(s.name) === norm(player.name); });
        if (me && me !== player.seat) { player.seat = me; toast(t('📋 Chỗ của bạn đổi sang ', '📋 Your seat moved to ') + FLOORS[me.floor].name + t(' · ghế ', ' · seat ') + me.num); return; }
      }
    } catch (e) {}
    if (changed.length && !mine) toast(t('📋 Sơ đồ chỗ ngồi vừa cập nhật (' + changed.length + ' chỗ thay đổi)', '📋 Seating plan updated (' + changed.length + ' seats changed)'));
  }

  /* ---------- 3. admin: sign in, change seats on the map, print the plan ----------
     No file to keep (owner, 12/2026: "tôi ko muốn dựa vào file nào cả, tôi trực tiếp tạo ra bản đồ và admin thay đổi dễ dàng và lưu,
     có thể in ra một sơ đồ dễ hiểu"). The admin signs in with the admin password (🔐 Admin on the sign-in screen), then:
     click a person → ✏️ Edit / 🔀 Move (swap if the new seat is taken); click an empty seat → put someone there.
     Every change is saved on the server at once; other pages see it within 30 s. ⚙️ Seating → 🖨 Print the plan. */
  var KEY = function () { try { return localStorage.getItem('xv_admin_key') || ''; } catch (e) { return ''; } };
  var TAGS = [['l', t('Trưởng nhóm', 'Team leader')], ['n', t('Nhân viên mới', 'New staff')], ['i', t('Thực tập', 'Intern')], ['m', 'MEP'], ['r', 'ARCHI'], ['p', 'Prefab']];
  async function adminButton() {
    loginLink();
    if (!KEY()) { if (/[?&]admin\b/.test(location.search)) setTimeout(adminLogin, 600); return; }
    if (/^u\./.test(KEY())) return;                 // an admin-by-name token: on only while that character is in (adminByName)
    var r = await fetch('/api/me', { headers: { 'x-admin-key': KEY() }, cache: 'no-store' }).then(function (r) { return r.json(); }).catch(function () { return {}; });
    if (r.admin) adminOn(); else if (r.admin === false) { try { localStorage.removeItem('xv_admin_key'); } catch (e) {} }
  }
  // whose admin-by-name token is on this device ('' for none)
  function tokName() { var m = /^u\.([^.]+)\./.exec(KEY()); if (!m) return ''; try { return norm(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return ''; } }
  function adminOn() {
    F.admin = true;
    var tools = document.getElementById('tools'); if (!tools || document.getElementById('bSeatAdmin')) return;
    var b = document.createElement('button'); b.className = 'btn primary'; b.id = 'bSeatAdmin'; b.textContent = t('⚙️ Sơ đồ (admin)', '⚙️ Seating (admin)');
    b.onclick = openAdmin; tools.insertBefore(b, document.getElementById('bPlan'));
  }
  // 🏷 on the map too: for the admin, with "Hiện dự án trên ghế" on, a person's tag above the head reads "name · project"
  // (owner 12/2026: "show dự án của nhân vật lên đầu để admin có thể đổi chỗ dễ dàng"); everyone else sees the name only
  function projTags() {
    if (typeof window.short !== 'function') return;
    var short0 = window.short, pmap = null, at = 0;
    window.short = function (n) {
      var r = short0(n); if (!F.admin || !ED.proj || !n) return r;
      if (!pmap || Date.now() - at > 2000) { pmap = {}; at = Date.now(); SEATS.forEach(function (x) { var m = realName(x), p = projOf(x); if (m && p) pmap[norm(x.name)] = p; });   // x.name: two people of one name carry the seat number }
      var p = pmap[norm(n)]; return p ? r + ' · ' + (p.length > 22 ? p.slice(0, 21) + '…' : p) : r;
    };
  }
  // "🔐 Admin" under the sign-in form (the game redraws the form, so watch for it)
  function loginLink() {
    // not on everyone's sign-in screen (owner, 12/2026: "hiện tại ai cũng có thể mở"): only with ?admin in the address
    if (!/[?&]admin\b/.test(location.search)) return;
    var add = function () {
      document.querySelectorAll('.lgfoot').forEach(function (ft) {
        if (ft.querySelector('.lgAdmIn')) return;
        var a = document.createElement('a'); a.href = '#'; a.className = 'lgAdmIn'; a.style.marginLeft = '10px';
        a.textContent = F.admin ? t('🔐 Admin (đã đăng nhập)', '🔐 Admin (signed in)') : t('🔐 Đăng nhập admin', '🔐 Admin sign-in');
        a.onclick = function (e) { e.preventDefault(); adminLogin(); };
        ft.appendChild(a);
      });
    };
    add(); new MutationObserver(add).observe(document.body, { childList: true, subtree: true });
  }
  function overlay(html) {
    var o = document.createElement('div'); o.id = 'faOv';
    o.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(20,16,12,.55);display:flex;align-items:center;justify-content:center;padding:14px';
    o.innerHTML = '<div id="finderAdmin" style="background:#fffaf3;border-radius:18px;padding:18px 20px;max-width:440px;width:100%;max-height:92vh;overflow:auto;box-shadow:0 14px 40px rgba(0,0,0,.35);font-family:inherit">' + html + '</div>';
    var old = document.getElementById('faOv'); if (old) old.remove();
    document.body.appendChild(o);
    o.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') o.remove(); });
    o.addEventListener('keyup', function (e) { e.stopPropagation(); });
    o.onclick = function (e) { if (e.target === o) o.remove(); };
    return o;
  }
  function myName() {
    try {
      if (typeof started === 'undefined' || !started || typeof ACTIVE === 'undefined' || !ACTIVE || ACTIVE === 'guest') return '';
      var s = (typeof LOGIN !== 'undefined' && LOGIN.seat) || SEATS.find(function (x) { return x.name && seatKey(x.name) === ACTIVE; });
      return s && s.name ? String(s.name).replace(/\s*\(\d+\)$/, '') : '';
    } catch (e) { return ''; }
  }
  function adminLogin() {
    if (F.admin) { openAdmin(); return; }
    var me = myName(), byName = !!me && (F.adminNames || []).indexOf(norm(me)) >= 0;
    var o = overlay('<h2>🔐 ' + t('Đăng nhập admin', 'Admin sign-in') + '</h2><div class="fa-help">' +
      t('Admin xếp và đổi chỗ ngồi trực tiếp trên bản đồ, in sơ đồ.', 'The admin places and moves people on the map and prints the plan.') +
      (byName ? ' ' + t('Gõ mật khẩu nhân vật của bạn (hoặc mật khẩu admin).', 'Type your own character password (or the admin password).') : '') + '</div>' +
      '<div class="fa-row"><input type="password" id="faKey" placeholder="' + (byName ? t('Mật khẩu của ' + me, 'Password of ' + me) : t('Mật khẩu admin', 'Admin password')) + '" autocomplete="current-password" style="flex:1;padding:10px 12px;border-radius:10px;border:2px solid #d8c7b4;font:inherit"></div>' +
      '<div id="faMsg" class="fa-err" style="min-height:18px"></div>' +
      '<div class="fa-row" style="justify-content:flex-end"><button class="btn" id="faNo">' + t('Huỷ', 'Cancel') + '</button><button class="btn primary" id="faGo">' + t('Đăng nhập', 'Sign in') + '</button></div>');
    var inp = o.querySelector('#faKey'); setTimeout(function () { inp.focus(); }, 50);
    o.querySelector('#faNo').onclick = function () { o.remove(); };
    var go = async function () {
      var m = o.querySelector('#faMsg'); m.textContent = t('Đang kiểm tra…', 'Checking…');
      try {
        var post = function (b) { return fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); };
        var r, j = {}, keep = inp.value;
        if (byName) {           // the character's own password first, then the admin password
          r = await post({ name: me, password: inp.value }); j = await r.json().catch(function () { return {}; });
          if (r.ok && j.token) keep = j.token;
        }
        if (!r || !r.ok || !j.token) { r = await post({ key: inp.value }); j = await r.json().catch(function () { return {}; }); keep = j.token || inp.value; }
        if (!r.ok) { m.textContent = '⚠️ ' + (r.status === 503 ? (j.error || 'ADMIN_KEY') : r.status >= 500 ? t('Máy chủ chưa kết nối được database, chưa đăng nhập admin được. Mở /api/health để xem lỗi.', 'The server cannot reach its database yet. Open /api/health to see why.') + (j.error ? ' (' + j.error + ')' : '') : (j.error || ('HTTP ' + r.status))); return; }
        try { localStorage.setItem('xv_admin_key', keep); } catch (e) {}
        var ob = document.getElementById('bSeatAdmin'); if (ob && !F.admin) ob.remove();
        o.remove(); adminOn();
        document.querySelectorAll('.lgAdmIn').forEach(function (a) { a.textContent = t('🔐 Admin (đã đăng nhập)', '🔐 Admin (signed in)'); });
        toast(t('✅ Đã đăng nhập admin. Vào bản đồ → bấm một người để sửa / đổi chỗ.', '✅ Signed in as admin. On the map, click a person to edit / move.'));
      } catch (e) { m.textContent = '⚠️ ' + e.message; }
    };
    o.querySelector('#faGo').onclick = go;
    inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
  }
  /* some people are admins by name (server ADMIN_NAMES, e.g. Pham Xuan Va): signing in with their own character password
     is enough. The password typed in the sign-in form is sent once to /api/admin/login, which checks it against the account
     and returns an admin token (kept like the admin password). Signing out of the character drops that token. */
  async function adminByName() {
    var names = [];
    // the server may be down (e.g. database not reachable): Pham Xuan Va is an admin anyway, so the 🔐 Admin button still shows
    try { names = ((await (await fetch('/api/config', { cache: 'no-store' })).json()).adminNames || []).map(norm); } catch (e) {}
    if (names.indexOf(norm('Pham Xuan Va')) < 0) names.push(norm('Pham Xuan Va'));
    var pw = '';
    var grab = function () { var i = document.getElementById('lgPw'); if (i) pw = i.value; };
    document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('#lgGo')) grab(); }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'lgPw') grab(); }, true);
    if (typeof accEnter === 'function') {
      var a0 = accEnter;
      window.accEnter = async function (o) {
        var p = pw; pw = '';
        (async function () { try {
          if (o && o.name && p && names.indexOf(norm(o.name)) >= 0 && !F.admin) {
            var x = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: o.name, password: p }) });
            var j = await x.json().catch(function () { return {}; });
            if (x.ok && j.token) {
              try { localStorage.setItem('xv_admin_key', j.token); } catch (e) {}
              adminOn(); toast(t('🔐 ' + o.name + ' có quyền admin: ⚙️ Sơ đồ (admin) ở thanh nút trên cùng', '🔐 ' + o.name + ' is an admin: ⚙️ Seating (admin) in the top bar'));
            }
          }
        } catch (e) {} })();              // at once, not after the character creator closes
        return a0.apply(this, arguments);
      };
    }
    // already signed in (the page remembers the character, no password typed this time): a 🔐 Admin button in the top bar
    // asks for the character's own password once (owner, 12/2026: "tôi muốn phần chỉnh chỗ của ADMIN trong này luôn")
    F.adminNames = names;
    /* no password for the admin (owner, 12/2026: "tôi ko muốn admin cần mật khẩu cứ là nhân vật của tôi là sửa đc"): the token got at
       the character's sign-in stays on this device, also after signing out, and is on whenever that character is in. Another
       character on the same device: admin off (token kept). The password is asked once per device only if there is no token yet. */
    var checking = false;
    setInterval(async function () {
      var n = myName(), tn = tokName();
      if (F.admin && tn && n && norm(n) !== tn) { F.admin = false; F.picking = null; banner(null); var ob = document.getElementById('bSeatAdmin'); if (ob) ob.remove(); return; }
      if (!F.admin && tn && n && norm(n) === tn && !checking) {
        checking = true;
        var r = await fetch('/api/me', { headers: { 'x-admin-key': KEY() }, cache: 'no-store' }).then(function (r) { return r.json(); }).catch(function () { return {}; });
        checking = false;
        if (r.admin) { var ob2 = document.getElementById('bSeatAdmin'); if (ob2) ob2.remove(); adminOn(); return; }
        if (r.admin === false) { try { localStorage.removeItem('xv_admin_key'); } catch (e) {} }
      }
      if (F.admin || document.getElementById('bSeatAdmin')) return;
      if (!n || names.indexOf(norm(n)) < 0) return;
      var tools = document.getElementById('tools'); if (!tools) return;
      var b = document.createElement('button'); b.className = 'btn'; b.id = 'bSeatAdmin'; b.textContent = t('🔐 Admin', '🔐 Admin');
      b.title = t('Đăng nhập admin để sửa / đổi chỗ ngồi', 'Sign in as admin to edit / move seats');
      b.onclick = adminLogin; tools.appendChild(b);
    }, 1500);
  }
  function adminOff() {
    try { localStorage.removeItem('xv_admin_key'); } catch (e) {}
    F.admin = false; F.picking = null; banner(null);
    var b = document.getElementById('bSeatAdmin'); if (b) b.remove();
    var o = document.getElementById('faOv'); if (o) o.remove();
    toast(t('🚪 Đã thoát admin', '🚪 Signed out of admin'));
  }
  async function api(method, url, body) {
    var h = { 'x-admin-key': KEY() }; if (body !== undefined) h['Content-Type'] = 'application/json';
    var r = await fetch(url, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) { var e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; e.body = j; throw e; }
    return j;
  }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var when = function (ms) { return ms ? new Date(ms).toLocaleString(VI ? 'vi-VN' : 'en-GB') : t('chưa lưu lần nào', 'never saved'); };
  var flName = function (id) { try { return FLOORS[id].name; } catch (e) { return id; } };
  var key = function (s) { return s.floor + '/' + seatNum(s.num); };
  var realName = function (s) { if (!s.name || isGuest(s)) return ''; return String(s.name).replace(new RegExp(' \\(' + String(s.num).replace(/\W/g, '\\$&') + '\\)$'), ''); };

  /** the whole seating as the map has it now (rows of every numbered seat), by floor/num */
  function rowsNow() {
    var by = {};
    SEATS.forEach(function (s) {
      if (!s.num) return;
      by[key(s)] = { floor: s.floor, num: seatNum(s.num), name: realName(s), proj: realName(s) ? s.proj || '' : '', team: realName(s) ? s.team || '' : '', tags: realName(s) ? (s.tags || []).slice() : [], note: realName(s) ? s.note || '' : '' };
    });
    (F.unmatched || []).forEach(function (r) { var k = r.floor + '/' + seatNum(r.num); if (!by[k]) by[k] = r; });
    return by;
  }
  var saving = false;
  async function save(change, okMsg) {
    if (saving) return false; saving = true;
    try {
      var by = rowsNow(); change(by);
      var rows = Object.keys(by).map(function (k) { return by[k]; });
      var j = await api('PUT', '/api/admin/roster/rows', { rows: rows, base: F.v || null });
      if (j.roster) update(j.roster, true);
      toast(okMsg); return true;
    } catch (e) {
      if (e.status === 409 && e.body && e.body.roster) update(e.body.roster);
      if (e.status === 403) adminOff();
      toast('⚠️ ' + e.message); return false;
    } finally { saving = false; }
  }
  var blank = function (r) { r.name = ''; r.proj = ''; r.team = ''; r.tags = []; r.note = ''; };

  /* ✏️ edit one seat: name, project, tags, note; or empty it */
  F.edit = function (s) {
    if (!F.admin) return;
    var n = realName(s), tg = n ? s.tags || [] : [];
    var o = overlay('<h2>✏️ ' + t('Ghế', 'Seat') + ' ' + esc(s.num) + ' · ' + esc(flName(s.floor)) + '</h2>' +
      '<div class="fa-help">' + (n ? t('Đang ngồi: ', 'Sitting here: ') + '<b>' + esc(n) + '</b>' : t('Ghế trống — nhập tên để xếp người vào.', 'Empty seat — type a name to put someone here.')) + '</div>' +
      '<label class="fa-l">' + t('Họ và tên', 'Full name') + '<input type="text" id="feName" maxlength="80" value="' + esc(n) + '"></label>' +
      '<label class="fa-l">' + t('Dự án / vai trò', 'Project / role') + '<input type="text" id="feProj" maxlength="60" value="' + esc(n ? s.proj : '') + '"></label>' +
      '<label class="fa-l">' + t('Ghi chú', 'Note') + '<input type="text" id="feNote" maxlength="200" value="' + esc(n ? s.note : '') + '"></label>' +
      '<div class="fa-row">' + TAGS.map(function (x) { return '<label class="fa-tag"><input type="checkbox" value="' + x[0] + '"' + (tg.indexOf(x[0]) >= 0 ? ' checked' : '') + '> ' + x[1] + '</label>'; }).join('') + '</div>' +
      '<div class="fa-row" style="justify-content:flex-end;margin-top:12px">' +
        (n ? '<button class="btn" id="feMove">🔀 ' + t('Đổi chỗ', 'Move') + '</button><button class="btn" id="feEmpty">🪑 ' + t('Để trống ghế', 'Empty the seat') + '</button>' : '') +
        '<button class="btn" id="feNo">' + t('Huỷ', 'Cancel') + '</button><button class="btn primary" id="feOk">💾 ' + t('Lưu', 'Save') + '</button></div>');
    var nm = o.querySelector('#feName'); setTimeout(function () { nm.focus(); }, 50);
    o.querySelector('#feNo').onclick = function () { o.remove(); };
    var mv = o.querySelector('#feMove'); if (mv) mv.onclick = function () { o.remove(); F.moveStart(s); };
    var em = o.querySelector('#feEmpty'); if (em) em.onclick = async function () {
      if (!confirm(t('Để trống ghế ' + s.num + ' (bỏ ' + n + ' khỏi sơ đồ)?', 'Empty seat ' + s.num + ' (remove ' + n + ' from the plan)?'))) return;
      o.remove(); await save(function (by) { blank(by[key(s)]); }, t('🪑 Ghế ' + s.num + ' đã để trống', '🪑 Seat ' + s.num + ' is now empty'));
    };
    var ok = async function () {
      var name = nm.value.trim().replace(/\s+/g, ' ');
      if (!name && n && !confirm(t('Tên trống = để trống ghế. Tiếp tục?', 'No name = empty seat. Go on?'))) return;
      var other = name && norm(name) !== norm(n) && SEATS.find(function (x) { return x !== s && x.num && norm(realName(x)) === norm(name); });
      if (other && !confirm(t(name + ' đang có chỗ ở ghế ' + other.num + ' · ' + flName(other.floor) + '. Vẫn thêm một chỗ nữa?', name + ' already has seat ' + other.num + ' · ' + flName(other.floor) + '. Add another seat anyway?'))) return;
      var tags = [].slice.call(o.querySelectorAll('.fa-tag input:checked')).map(function (c) { return c.value; });
      var proj = o.querySelector('#feProj').value.trim(), note = o.querySelector('#feNote').value.trim();
      o.remove();
      await save(function (by) { var r = by[key(s)]; if (!name) return blank(r); r.name = name; r.proj = proj; r.tags = tags; r.note = note; },
        t('💾 Đã lưu ghế ' + s.num, '💾 Seat ' + s.num + ' saved'));
    };
    o.querySelector('#feOk').onclick = ok;
    o.querySelectorAll('input[type=text]').forEach(function (i) { i.onkeydown = function (e) { if (e.key === 'Enter') ok(); }; });
  };

  /* 🔀 move: pick the new seat on the map (any floor); a taken seat → the two swap */
  function banner(html) {
    var b = document.getElementById('faPick');
    if (!html) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'faPick'; document.body.appendChild(b); }
    b.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:9000;background:#1f4e8c;color:#fff;padding:10px 14px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.3);font-weight:600;display:flex;gap:10px;align-items:center;max-width:94vw;flex-wrap:wrap;justify-content:center';
    b.innerHTML = html + '<button class="btn" id="faPickNo">' + t('Huỷ', 'Cancel') + '</button>';
    b.querySelector('#faPickNo').onclick = function () { F.picking = null; banner(null); };
  }
  F.moveStart = function (s) {
    if (!F.admin || !realName(s)) return;
    F.picking = s;
    banner('🔀 ' + t('Bấm vào ghế mới cho <b>' + esc(realName(s)) + '</b> trên bản đồ (đổi tầng bằng nút tầng). Ghế có người → hai người đổi chỗ.',
      'Click the new seat for <b>' + esc(realName(s)) + '</b> on the map (switch floors with the floor buttons). A taken seat → the two swap.'));
  };
  F.pick = async function (to) {
    var from = F.picking; if (!from) return;
    if (!to.num) { toast(t('Chọn một ghế có số', 'Pick a numbered seat')); return; }
    if (to === from) { toast(t('Đó là chỗ hiện tại, chọn ghế khác', 'That is the current seat, pick another')); return; }
    var a = realName(from), b = realName(to);
    var q = b ? t('Đổi chỗ ' + a + ' (ghế ' + from.num + ') ↔ ' + b + ' (ghế ' + to.num + ')?', 'Swap ' + a + ' (seat ' + from.num + ') ↔ ' + b + ' (seat ' + to.num + ')?')
      : t('Chuyển ' + a + ' sang ghế ' + to.num + ' · ' + flName(to.floor) + '?', 'Move ' + a + ' to seat ' + to.num + ' · ' + flName(to.floor) + '?');
    if (!confirm(q)) return;
    F.picking = null; banner(null);
    await save(function (by) {
      var x = by[key(from)], y = by[key(to)], tmp = { name: x.name, proj: x.proj, team: x.team, tags: x.tags, note: x.note };
      x.name = y.name; x.proj = y.proj; x.team = y.team; x.tags = y.tags; x.note = y.note;
      y.name = tmp.name; y.proj = tmp.proj; y.team = tmp.team; y.tags = tmp.tags; y.note = tmp.note;
    }, b ? t('🔀 Đã đổi chỗ ' + a + ' ↔ ' + b, '🔀 Swapped ' + a + ' ↔ ' + b) : t('🔀 ' + a + ' đã chuyển sang ghế ' + to.num, '🔀 ' + a + ' moved to seat ' + to.num));
  };

  /* ⚙️ the admin panel = a simple seating editor, open at once (owner, 12/2026: "tôi muốn tạo ra một bản đồ đơn giản ngay sau khi
     mở tab này để admin sắp xếp bằng việc có những chức năng, xóa người ngồi, điền người ngồi, dữ liệu thông tin và dự án của người đó"):
     the floor plan with every numbered seat (blue = taken, grey = empty), floor tabs, search; click a seat → the form on the right
     (name, project, note, tags · 💾 Save · 🗑 Remove the person · 🔀 Move); drag a person onto another seat = move (a taken seat swaps).
     Every change goes through save() like the edits on the map. */
  var ED = { floor: null, sel: null, zoom: innerWidth < 760 ? 2.4 : 1, q: '', moving: null, pf: '' };
  try { var edPref = JSON.parse(localStorage.getItem('xv_ed_view') || '{}'); ED.proj = edPref.proj !== false; ED.color = edPref.color === 'proj' ? 'proj' : 'team'; } catch (e) { ED.proj = true; ED.color = 'team'; }
  var edKeep = function () { try { localStorage.setItem('xv_ed_view', JSON.stringify({ proj: ED.proj, color: ED.color })); } catch (e) {} };
  var floorsWithSeats = function () { return (typeof FLOOR_ORDER !== 'undefined' ? FLOOR_ORDER : Object.keys(FLOORS)).filter(function (f) { return SEATS.some(function (s) { return s.floor === f && s.num; }); }); };
  var shortN = function (n) { var p = n.split(' '); return p.length > 1 ? p.slice(-2).join(' ') : n; };
  /** one seat on a plan (editor and print, owner 12/2026: "khó đọc quá, to rõ ràng hơn, in a3 đọc đc"): a big numbered dot,
      the name below on two lines (middle name, given name) in bold with a white halo, so nothing runs into the next seat */
  // how much room a seat's name has: as wide as the gap to the next seat in its row; below the dot, or above it when the
  // seat below is too close for the lines
  var gapX = function (s) { var g = 40; SEATS.forEach(function (o) { if (o !== s && o.num && o.floor === s.floor && Math.abs(o.y - s.y) < 4) g = Math.min(g, Math.abs(o.x - s.x)); }); return g; };
  var gapDown = function (s) { var g = 99; SEATS.forEach(function (o) { if (o !== s && o.num && o.floor === s.floor && Math.abs(o.x - s.x) < 8 && o.y > s.y) g = Math.min(g, o.y - s.y); }); return g; };
  var nameLines = function (n, max) {
    var out = [], cur = '';
    String(n || '').split(' ').filter(Boolean).forEach(function (w) { if (cur && (cur + ' ' + w).length > max) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; });
    if (cur) out.push(cur); return out;
  };
  // the full name, with its accents (owner 12/2026: "thống nhất là tên có dấu đầy đủ họ tên"), never running into the next seat
  var byRow = function (a, b) { return a.y - b.y; };   // front rows last, so a project tag is never under the seat above it
  function seatMark(s, n, fill, r, pj) {
    var L = nameLines(n, Math.max(6, Math.floor((gapX(s) - 1.5) / 2.45)));
    var up = 10.2 + 4.2 * (L.length - 1) + 8 > gapDown(s), y0 = up ? s.y - 7.4 - 4.2 * (L.length - 1) : s.y + 10.2;
    var tag = '';
    if (pj && n && projOf(s)) {
      var p = projOf(s), mx = Math.max(5, Math.floor((gapX(s) - 2) / 1.95));
      if (p.length > mx) p = p.slice(0, mx - 1) + '…';
      var w = p.length * 1.95 + 3.2, py = up ? y0 - 8.4 : s.y - 10.4;   // above the dot; when the name sits above, above the name
      tag = '<rect x="' + (s.x - w / 2) + '" y="' + py + '" width="' + w + '" height="5" rx="2.5" fill="' + pj + '" stroke="#fff" stroke-width=".6"/>' +
        '<text x="' + s.x + '" y="' + (py + 3.7) + '" class="pj">' + esc(p) + '</text>';
    }
    return tag + '<circle cx="' + s.x + '" cy="' + s.y + '" r="' + r + '" fill="' + fill + '" stroke="#fff" stroke-width="1"/>' +
      '<text x="' + s.x + '" y="' + (s.y + 1.9) + '" class="n">' + esc(s.num) + '</text>' +
      L.map(function (l, i) { return '<text x="' + s.x + '" y="' + (y0 + 4.2 * i) + '" class="nm">' + esc(l) + '</text>'; }).join('');
  }
  // a name typed without its accents (only Latin letters, no ă â đ ê ô ơ ư or tone marks): to fix in the editor
  var noAccent = function (n) { return !!n && /[a-z]/i.test(n) && n.normalize('NFD') === n && !/[đĐ]/.test(n); };
  /* 🎨 one colour per team, with a key (owner, 12/2026: "đây là thông tin về team, tôi muốn mỗi team 1 màu và có chú thích").
     A seat's team: its own (set in the editor) or, if none, the YEP 2026 list by name (finder-teams.js). */
  var TEAM_LIST = [['Archi', t('Archi · Kiến trúc', 'Archi · Architecture'), '#ef6c00'], ['C&S', t('C&S · Kết cấu', 'C&S · Structure'), '#424242'],
    ['M&E', t('M&E · Cơ điện', 'M&E · MEP'), '#1976d2'], ['Prefab', 'Prefab', '#8e24aa'], ['BIM Developer', 'BIM Developer', '#00897b'],
    ['Web Developer', 'Web Developer', '#795548'], ['Support', t('Support · HR, Tài chính, Helpdesk', 'Support · HR, Finance, Helpdesk'), '#d81b60']];
  var TEAM_OTHER = '#7cb342', SEAT_EMPTY = '#bdbdbd';
  var YEP = null;
  var yepOf = function (n) {
    if (!YEP) { YEP = {}; (window.FINDER_TEAMS || []).forEach(function (x) { var k = norm(x[0]), o = YEP[k];
      if (!o) YEP[k] = { name: x[0], team: x[1] }; else { if (o.name !== x[0]) o.name = ''; if (o.team !== x[1]) o.team = ''; } }); }   // same name twice: keep only what agrees
    return n ? YEP[norm(n)] || null : null;
  };
  var teamOf = function (s) { var n = realName(s); if (!n) return ''; if (s.team) return s.team; var y = yepOf(n); return y ? y.team : ''; };
  var teamColor = function (tm) { var x = TEAM_LIST.find(function (x) { return x[0] === tm; }); return x ? x[2] : TEAM_OTHER; };
  var seatColor = function (s) { return realName(s) ? teamColor(teamOf(s)) : SEAT_EMPTY; };
  /* 🏷 projects (owner 12/2026: "thêm chức năng show dự án của nhân vật lên đầu để admin có thể đổi chỗ dễ dàng"): every project on the
     plan with how many people, biggest first, each its own colour; the admin can show the project above each seat, colour by project,
     and pick a project to light up its people (the others fade) */
  var PROJ_PAL = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#00acc1', '#6d4c41', '#d81b60', '#3949ab', '#7cb342', '#f4511e', '#00897b', '#5e35b1', '#c0ca33', '#546e7a', '#ad1457'];
  var PROJ_NONE = '#9e9e9e';
  var projOf = function (s) { return realName(s) ? String(s.proj || '').trim() : ''; };
  var projects = function () {
    var by = {}; SEATS.forEach(function (s) { if (!s.num || !realName(s)) return; var p = projOf(s), k = norm(p); if (!k) return; (by[k] = by[k] || { k: k, name: p, n: 0 }).n++; });
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name); });
    list.forEach(function (x, i) { x.color = i < PROJ_PAL.length ? PROJ_PAL[i] : '#78909c'; }); return list;
  };
  var projColor = function (s, list) { var k = norm(projOf(s)); if (!realName(s)) return SEAT_EMPTY; if (!k) return PROJ_NONE; var x = (list || projects()).find(function (y) { return y.k === k; }); return x ? x.color : PROJ_NONE; };
  var markColor = function (s, mode, list) { return mode === 'proj' ? projColor(s, list) : seatColor(s); };
  function projKey(seats, tag, list) {
    var here = {}, none = 0, empty = 0; seats.forEach(function (s) { if (!realName(s)) return empty++; var k = norm(projOf(s)); if (!k) return none++; here[k] = (here[k] || 0) + 1; });
    return list.filter(function (x) { return here[x.k]; }).map(function (x) { return '<' + tag + '><i style="background:' + x.color + '"></i>' + esc(x.name) + ' <b>' + here[x.k] + '</b></' + tag + '>'; }).join('') +
      (none ? '<' + tag + '><i style="background:' + PROJ_NONE + '"></i>' + t('Chưa ghi dự án', 'No project') + ' <b>' + none + '</b></' + tag + '>' : '') +
      (empty ? '<' + tag + '><i style="background:' + SEAT_EMPTY + '"></i>' + t('Ghế trống', 'Empty seat') + ' <b>' + empty + '</b></' + tag + '>' : '');
  }
  // the key: each team with how many people (on these seats), then other / empty
  function teamKey(seats, tag) {
    var c = {}, other = 0, empty = 0;
    seats.forEach(function (s) { if (!realName(s)) return empty++; var tm = teamOf(s); if (TEAM_LIST.some(function (x) { return x[0] === tm; })) c[tm] = (c[tm] || 0) + 1; else other++; });
    return TEAM_LIST.filter(function (x) { return c[x[0]]; }).map(function (x) { return '<' + tag + '><i style="background:' + x[2] + '"></i>' + esc(x[1]) + ' <b>' + c[x[0]] + '</b></' + tag + '>'; }).join('') +
      (other ? '<' + tag + '><i style="background:' + TEAM_OTHER + '"></i>' + t('Khác / chưa có team', 'Other / no team') + ' <b>' + other + '</b></' + tag + '>' : '') +
      (empty ? '<' + tag + '><i style="background:' + SEAT_EMPTY + '"></i>' + t('Ghế trống', 'Empty seat') + ' <b>' + empty + '</b></' + tag + '>' : '');
  }
  // seats whose name (accents) or team differs from the YEP list: what 📥 would change
  var yepTodo = function () {
    var out = []; SEATS.forEach(function (s) { var n = realName(s); if (!s.num || !n) return; var y = yepOf(n); if (!y) return;
      var name = y.name || n, team = s.team || y.team; if (name !== n || team !== (s.team || '')) out.push({ s: s, name: name, team: team }); });
    return out;
  };
  var seatOf = function (k) { return SEATS.find(function (s) { return s.num && key(s) === k; }); };
  async function openAdmin() {
    var st = {}; try { st = await api('GET', '/api/admin/roster'); } catch (e) { if (e.status === 403) { adminOff(); adminLogin(); return; } }
    ED.changedAt = st.changedAt; ED.news = st.news || [];
    var fl = floorsWithSeats(); if (!ED.floor || fl.indexOf(ED.floor) < 0) ED.floor = fl.indexOf(FL && FL.id) >= 0 ? FL.id : fl[0];
    var o = document.getElementById('faEd'); if (o) o.remove();
    o = document.createElement('div'); o.id = 'faEd'; document.body.appendChild(o);
    ['keydown', 'keyup', 'wheel'].forEach(function (ev) { o.addEventListener(ev, function (e) { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') { if (ED.moving) { ED.moving = null; edDraw(); } else closeEd(); } }, ev === 'wheel' ? { passive: true } : false); });
    edDraw();
  }
  F.openEditor = openAdmin;
  // 🔑 the admin password lives in the app (settings.admin_pw), not on Vercel; a new one signs out everyone who used the old one
  function changePw() {
    var o = overlay('<h2>🔑 ' + t('Đổi mật khẩu admin', 'Change the admin password') + '</h2><div class="fa-help">' +
      t('Mật khẩu dùng ở nút 🔐 Admin. Đổi xong, mọi máy đang dùng mật khẩu cũ mất quyền admin. Người là admin theo tên (Pham Xuan Va…) không bị ảnh hưởng.', 'Used by 🔐 Admin. Every device signed in with the old password loses admin. Admins by name are not affected.') + '</div>' +
      '<label class="fa-l">' + t('Mật khẩu mới', 'New password') + '<input type="password" id="pw1" maxlength="100" autocomplete="new-password"></label>' +
      '<label class="fa-l">' + t('Nhập lại', 'Again') + '<input type="password" id="pw2" maxlength="100" autocomplete="new-password"></label>' +
      '<label class="fa-tag" style="margin-top:8px"><input type="checkbox" id="pwShow"> ' + t('Hiện mật khẩu', 'Show') + '</label>' +
      '<div id="pwMsg" class="fa-err" style="min-height:18px"></div>' +
      '<div class="fa-row" style="justify-content:flex-end"><button class="btn" id="pwNo">' + t('Huỷ', 'Cancel') + '</button><button class="btn primary" id="pwOk">💾 ' + t('Lưu', 'Save') + '</button></div>');
    o.style.zIndex = 100001;
    var a = o.querySelector('#pw1'), b = o.querySelector('#pw2'), m = o.querySelector('#pwMsg'); setTimeout(function () { a.focus(); }, 50);
    o.querySelector('#pwShow').onchange = function (e) { a.type = b.type = e.target.checked ? 'text' : 'password'; };
    o.querySelector('#pwNo').onclick = function () { o.remove(); };
    o.querySelector('#pwOk').onclick = async function () {
      if (a.value.length < 6) { m.textContent = t('Ít nhất 6 ký tự', 'At least 6 characters'); return; }
      if (a.value !== b.value) { m.textContent = t('Hai lần nhập không giống nhau', 'The two do not match'); return; }
      try {
        var j = await api('POST', '/api/admin/password', { password: a.value });
        if (j.token && !/^u\./.test(KEY())) { try { localStorage.setItem('xv_admin_key', j.token); } catch (e) {} }
        o.remove(); toast(t('🔑 Đã đổi mật khẩu admin', '🔑 Admin password changed'));
      } catch (e) { m.textContent = '⚠️ ' + e.message; }
    };
  }
  function closeEd() { var o = document.getElementById('faEd'); if (o) o.remove(); ED.moving = null; }
  function edDraw() {
    var o = document.getElementById('faEd'); if (!o) return;
    var m0 = o.querySelector('#edMap'), sc = m0 && ED.lastFloor === ED.floor ? [m0.scrollLeft, m0.scrollTop] : null; ED.lastFloor = ED.floor;
    var fl = floorsWithSeats(), F0 = FLOORS[ED.floor];
    var seats = SEATS.filter(function (s) { return s.floor === ED.floor && s.num; });
    var all = SEATS.filter(function (s) { return s.num; });
    var people = all.filter(function (s) { return realName(s); }).length;
    var q = norm(ED.q || ''), hit = function (s) { var n = realName(s); return q && (norm(n).indexOf(q) >= 0 || norm(s.proj || '').indexOf(q) >= 0 || String(s.num) === ED.q.trim()); };
    var img = ''; try { img = F0.map.toDataURL('image/jpeg', 0.8); } catch (e) {}
    var xs = seats.map(function (s) { return s.x; }), ys = seats.map(function (s) { return s.y; });
    var bx = Math.max(F0.x0, Math.min.apply(0, xs) - 24), by = Math.max(F0.y0, Math.min.apply(0, ys) - 24);
    var bw = Math.min(F0.x0 + F0.w, Math.max.apply(0, xs) + 24) - bx, bh = Math.min(F0.y0 + F0.h, Math.max.apply(0, ys) + 24) - by;
    var plist = projects(); if (ED.pf && !plist.some(function (x) { return x.k === ED.pf; })) ED.pf = '';
    var marks = seats.slice().sort(byRow).map(function (s) {
      var n = realName(s), k = key(s), sel = ED.sel === k, h = hit(s), mv = ED.moving === k, dim = ED.pf && norm(projOf(s)) !== ED.pf && !sel && !mv;
      return '<g class="es' + (dim ? ' dim' : '') + '" data-k="' + esc(k) + '">' + (h ? '<circle cx="' + s.x + '" cy="' + s.y + '" r="10" fill="#ffd54f" opacity=".85"/>' : '') +
        (sel || mv ? '<circle cx="' + s.x + '" cy="' + s.y + '" r="8.6" fill="none" stroke="' + (mv ? '#ff9800' : '#e53935') + '" stroke-width="2.2"/>' : '') +
        seatMark(s, n, markColor(s, ED.color, plist), 5.8, ED.proj ? projColor(s, plist) : null) + '</g>';
    }).join('');
    var tabs = fl.map(function (f) {
      var c = SEATS.filter(function (s) { return s.floor === f && s.num; }), p = c.filter(function (s) { return realName(s); }).length;
      return '<button class="btn' + (f === ED.floor ? ' primary' : '') + '" data-f="' + esc(f) + '">' + esc(FLOORS[f].name) + ' <small>' + p + '/' + c.length + '</small></button>';
    }).join('');
    var bare = all.filter(function (s) { return noAccent(realName(s)); });
    var found = ED.bare ? bare : q ? all.filter(hit).slice(0, 30) : ED.pf ? all.filter(function (s) { return norm(projOf(s)) === ED.pf; }) : [];
    o.innerHTML =
      '<div class="ed-top"><b class="ed-t">⚙️ ' + t('Sắp xếp chỗ ngồi', 'Arrange the seating') + '</b>' +
        '<span class="ed-st">👥 ' + people + ' · 🪑 ' + (all.length - people) + ' ' + t('trống', 'empty') + ' · ' + t('lưu', 'saved') + ': ' + esc(when(ED.changedAt)) + '</span>' +
        '<input id="edQ" type="search" placeholder="🔎 ' + t('Tìm tên, dự án, số ghế…', 'Find a name, project, seat…') + '" value="' + esc(ED.q) + '">' +
        (yepTodo().length ? '<button class="btn primary" id="edYep">📥 ' + t('Tên có dấu + team cho ' + yepTodo().length + ' người', 'Accents + team for ' + yepTodo().length + ' people') + '</button>' : '') +
        (bare.length || ED.bare ? '<button class="btn' + (ED.bare ? ' primary' : '') + '" id="edBare" title="' + t('Sơ đồ ghi đầy đủ họ tên có dấu', 'The plan uses full names with accents') + '">⚠️ ' + bare.length + ' ' + t('tên chưa có dấu', 'names without accents') + '</button>' : '') +
        '<span class="ed-sp"></span><button class="btn" id="edPrint">🖨 ' + t('In sơ đồ', 'Print') + '</button>' +
        '<button class="btn" id="edXls">📊 ' + t('Xuất Excel', 'Export Excel') + '</button>' +
        '<button class="btn" id="edPw">🔑 ' + t('Mật khẩu admin', 'Admin password') + '</button>' +
        '<button class="btn" id="edOut">🚪 ' + t('Thoát admin', 'Sign out of admin') + '</button><button class="btn primary" id="edClose">✕ ' + t('Đóng', 'Close') + '</button></div>' +
      '<div class="ed-tabs">' + tabs + '<span class="ed-sp"></span><button class="btn" id="edZo">−</button><button class="btn" id="edZi">+</button></div>' +
      '<div class="ed-pj"><b>🏷 ' + t('Dự án', 'Projects') + '</b><button class="btn' + (ED.proj ? ' primary' : '') + '" id="edPj">' + (ED.proj ? '✓ ' : '') + t('Hiện trên ghế', 'Show on seats') + '</button>' +
        '<span class="seg"><button data-c="team"' + (ED.color === 'team' ? ' class="on"' : '') + '>' + t('Màu theo team', 'Colour: team') + '</button><button data-c="proj"' + (ED.color === 'proj' ? ' class="on"' : '') + '>' + t('Màu theo dự án', 'Colour: project') + '</button></span>' +
        plist.map(function (x) { return '<button class="pjc' + (ED.pf === x.k ? ' on' : '') + '" data-pf="' + esc(x.k) + '" title="' + t('Bấm để làm nổi những người trong dự án này', 'Click to light up this project') + '"><i style="background:' + x.color + '"></i>' + esc(x.name) + ' · ' + x.n + '</button>'; }).join('') +
        (plist.length ? '' : '<span style="color:#8a7764">' + t('Chưa ai có dự án: bấm một ghế để điền.', 'No projects yet: click a seat to add one.') + '</span>') + '</div>' +
      (ED.moving ? '<div class="ed-mv">🔀 ' + t('Bấm ghế mới cho <b>' + esc(realName(seatOf(ED.moving)) || '') + '</b> (có thể đổi tầng). Ghế có người → hai người đổi chỗ.', 'Click the new seat for <b>' + esc(realName(seatOf(ED.moving)) || '') + '</b> (other floors too). A taken seat → the two swap.') + ' <button class="btn" id="edMvNo">' + t('Huỷ', 'Cancel') + '</button></div>' : '') +
      '<div class="ed-body"><div class="ed-map" id="edMap"><svg id="edSvg" viewBox="' + bx + ' ' + by + ' ' + bw + ' ' + bh + '" style="width:' + (100 * ED.zoom) + '%" xmlns="http://www.w3.org/2000/svg">' +
        (img ? '<image href="' + img + '" x="' + F0.x0 + '" y="' + F0.y0 + '" width="' + F0.w + '" height="' + F0.h + '" opacity=".38"/>' : '') + marks + '</svg></div>' +
      '<div class="ed-side" id="edSide">' + edSide(found) + '</div></div>' +
      '<div class="ed-key">' + (ED.color === 'proj' ? projKey(seats, 'span', plist) : teamKey(seats, 'span')) + '<span><i style="background:#fff;border:2px solid #e53935"></i>' + t('Đang chọn', 'Selected') + '</span>' +
        '<br>' + t('Bấm ghế để điền / sửa / xoá · kéo một người sang ghế khác để đổi chỗ', 'Click a seat to fill / edit / remove · drag a person onto another seat to move') + '</div>';
    var $ = function (s) { return o.querySelector(s); };
    $('#edClose').onclick = closeEd; $('#edOut').onclick = function () { closeEd(); adminOff(); };
    $('#edPrint').onclick = printPlan;
    $('#edXls').onclick = exportXlsx;
    $('#edPw').onclick = changePw;
    $('#edZi').onclick = function () { ED.zoom = Math.min(4, ED.zoom * 1.4); edDraw(); };
    $('#edZo').onclick = function () { ED.zoom = Math.max(1, ED.zoom / 1.4); edDraw(); };
    o.querySelectorAll('.ed-tabs [data-f]').forEach(function (b) { b.onclick = function () { ED.floor = b.dataset.f; edDraw(); }; });
    var yb = $('#edYep'); if (yb) yb.onclick = async function () {
      var list = yepTodo(); if (!list.length) return;
      if (!confirm(t('Cập nhật ' + list.length + ' người theo danh sách team (YEP 2026): đầy đủ họ tên có dấu + team?\nVí dụ: ', 'Update ' + list.length + ' people from the team list (YEP 2026): full names with accents + team?\nFor example: ') +
        list.slice(0, 4).map(function (x) { return realName(x.s) + ' → ' + x.name + ' (' + x.team + ')'; }).join(', '))) return;
      if (await save(function (by) { list.forEach(function (x) { var r = by[key(x.s)]; if (!r) return; r.name = x.name; if (x.team) r.team = x.team; }); },
        t('✅ Đã cập nhật ' + list.length + ' người: tên có dấu + team', '✅ ' + list.length + ' people updated: names with accents + team'))) edAfter();
    };
    var bb = $('#edBare'); if (bb) bb.onclick = function () { ED.bare = !ED.bare; edDraw(); };
    $('#edPj').onclick = function () { ED.proj = !ED.proj; edKeep(); edDraw(); };
    o.querySelectorAll('.seg [data-c]').forEach(function (b) { b.onclick = function () { ED.color = b.dataset.c; edKeep(); edDraw(); }; });
    o.querySelectorAll('[data-pf]').forEach(function (b) { b.onclick = function () {
      ED.pf = ED.pf === b.dataset.pf ? '' : b.dataset.pf; ED.q = ''; ED.bare = false;
      if (ED.pf) {   // nobody of it on this floor: go to the floor with most of them
        var c = {}; SEATS.forEach(function (x) { if (x.num && realName(x) && norm(projOf(x)) === ED.pf) c[x.floor] = (c[x.floor] || 0) + 1; });
        if (!c[ED.floor]) { var best = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0]; if (best) ED.floor = best; }
      }
      edDraw(); }; });
    var mvNo = $('#edMvNo'); if (mvNo) mvNo.onclick = function () { ED.moving = null; edDraw(); };
    var qi = $('#edQ'); qi.oninput = function () { ED.q = qi.value; var p = qi.selectionStart; edDraw(); var n = document.getElementById('edQ'); n.focus(); try { n.setSelectionRange(p, p); } catch (e) {} };
    o.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { var s = seatOf(b.dataset.go); if (!s) return; ED.floor = s.floor; ED.sel = b.dataset.go; edDraw(); }; });
    if (sc) { var m1 = $('#edMap'); m1.scrollLeft = sc[0]; m1.scrollTop = sc[1]; }
    edWire(o);
    edDrag(o);
  }
  function edSide(found) {
    if (found.length) return (ED.sel ? edForm() + '<hr>' : '') + '<div class="ed-h">' + (ED.bare ? t('Tên chưa có dấu: bấm để sửa thành đầy đủ họ tên có dấu', 'Names without accents: click to fix') : !ED.q && ED.pf ? '🏷 ' + esc(projOf(found[0])) + ' · ' + t('bấm một người để tới ghế, kéo thả để đổi chỗ', 'click a person to go to the seat, drag to move') : t('Kết quả tìm', 'Found')) + ' (' + found.length + ')</div>' + found.map(function (s) {
      var n = realName(s); return '<button class="ed-row" data-go="' + esc(key(s)) + '"><b>' + esc(s.num) + '</b> ' + (n ? esc(n) : '<i>' + t('trống', 'empty') + '</i>') + '<small>' + esc(flName(s.floor)) + (s.proj && n ? ' · ' + esc(s.proj) : '') + '</small></button>';
    }).join('');
    if (ED.sel) return edForm();
    var news = ED.news.slice().reverse().slice(0, 4).map(function (g) {
      return '<div><b>' + esc(g.date) + '</b>: ' + g.items.slice(0, 5).map(function (i) { return esc(i.name) + ' ' + (i.t === 'new' ? '(+' + esc(i.num) + ')' : i.t === 'move' ? '→ ' + esc(i.num) : '(−)'); }).join(', ') + '</div>';
    }).join('');
    return '<div class="ed-h">' + t('Cách dùng', 'How to') + '</div><div class="ed-help">' +
      t('• Bấm <b>ghế trống</b> (xám nhạt) → gõ tên, dự án → 💾 Lưu.<br>• Bấm <b>ghế có người</b> (màu theo team) → sửa thông tin, 🗑 Xoá người, hoặc 🔀 Chuyển chỗ.<br>• <b>Kéo</b> một người thả vào ghế khác: chuyển (ghế có người thì đổi chỗ).<br>• Mỗi thay đổi lưu ngay; mọi người thấy sau tối đa 30 giây.',
        '• Click an <b>empty seat</b> (grey) → type the name, project → 💾 Save.<br>• Click a <b>taken seat</b> (blue) → edit, 🗑 Remove, or 🔀 Move.<br>• <b>Drag</b> a person onto another seat: move (a taken seat swaps).<br>• Every change is saved at once; everyone sees it within 30 s.') + '</div>' +
      (news ? '<div class="ed-h">' + t('Thay đổi gần đây', 'Recent changes') + '</div><div class="ed-help">' + news + '</div>' : '');
  }
  function edForm() {
    var s = seatOf(ED.sel); if (!s) { ED.sel = null; return ''; }
    var n = realName(s), tg = n ? s.tags || [] : [];
    var names = {}; SEATS.forEach(function (x) { var m = realName(x); if (m) names[m] = 1; }); (F.unmatched || []).forEach(function (r) { if (r.name) names[r.name] = 1; }); (window.FINDER_TEAMS || []).forEach(function (x) { names[x[0]] = 1; });
    return '<div class="ed-h">' + t('Ghế', 'Seat') + ' <b style="font-size:20px">' + esc(s.num) + '</b> · ' + esc(flName(s.floor)) + (n ? '' : ' · <i>' + t('trống', 'empty') + '</i>') + '</div>' +
      '<label class="fa-l">' + t('Họ và tên', 'Full name') + '<input type="text" id="efName" list="efNames" maxlength="80" value="' + esc(n) + '" placeholder="' + t('Đầy đủ họ tên có dấu, vd. Nguyễn Văn An', 'Full name with accents') + '"></label>' +
      (noAccent(n) ? '<div style="font-size:12px;color:#b26a00;margin-top:3px">⚠️ ' + t('Tên chưa có dấu: sửa thành đầy đủ họ tên có dấu rồi 💾 Lưu.', 'No accents yet: type the full name with accents, then 💾 Save.') + '</div>' : '') +
      '<datalist id="efNames">' + Object.keys(names).sort().map(function (m) { return '<option value="' + esc(m) + '">'; }).join('') + '</datalist>' +
      '<label class="fa-l">Team<select id="efTeam">' + (function () { var cur = n ? teamOf(s) : '';
        return '<option value="">' + t('— chưa có team —', '— no team —') + '</option>' + TEAM_LIST.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') +
          (cur && !TEAM_LIST.some(function (x) { return x[0] === cur; }) ? '<option selected value="' + esc(cur) + '">' + esc(cur) + '</option>' : ''); })() + '</select></label>' +
      '<label class="fa-l">' + t('Dự án / vai trò', 'Project / role') + '<input type="text" id="efProj" maxlength="60" value="' + esc(n ? s.proj || '' : '') + '"></label>' +
      '<label class="fa-l">' + t('Ghi chú', 'Note') + '<input type="text" id="efNote" maxlength="200" value="' + esc(n ? s.note || '' : '') + '"></label>' +
      '<div class="fa-row">' + TAGS.map(function (x) { return '<label class="fa-tag"><input type="checkbox" value="' + x[0] + '"' + (tg.indexOf(x[0]) >= 0 ? ' checked' : '') + '> ' + x[1] + '</label>'; }).join('') + '</div>' +
      '<div class="fa-row" style="margin-top:10px"><button class="btn primary" id="efOk">💾 ' + t('Lưu', 'Save') + '</button>' +
        (n ? '<button class="btn" id="efMove">🔀 ' + t('Chuyển chỗ', 'Move') + '</button><button class="btn" id="efDel" style="color:#c62828">🗑 ' + t('Xoá người', 'Remove') + '</button>' : '') +
        '<button class="btn" id="efNo">' + t('Bỏ chọn', 'Deselect') + '</button></div>';
  }
  function edWire(o) {
    var $ = function (s) { return o.querySelector(s); }, s = ED.sel && seatOf(ED.sel);
    if (!s) return;
    var n = realName(s), nm = $('#efName');
    $('#efNo').onclick = function () { ED.sel = null; edDraw(); };
    var mv = $('#efMove'); if (mv) mv.onclick = function () { ED.moving = ED.sel; edDraw(); };
    var del = $('#efDel'); if (del) del.onclick = async function () {
      if (!confirm(t('Xoá ' + n + ' khỏi ghế ' + s.num + '?', 'Remove ' + n + ' from seat ' + s.num + '?'))) return;
      if (await save(function (by) { blank(by[key(s)]); }, t('🗑 Đã xoá ' + n + ' khỏi ghế ' + s.num, '🗑 ' + n + ' removed from seat ' + s.num))) edAfter();
    };
    var ok = async function () {
      var name = nm.value.trim().replace(/\s+/g, ' ');
      if (!name && !n) { nm.focus(); return; }
      if (!name && !confirm(t('Tên trống = xoá người khỏi ghế. Tiếp tục?', 'No name = remove the person. Go on?'))) return;
      var other = name && norm(name) !== norm(n) && SEATS.find(function (x) { return x !== s && x.num && norm(realName(x)) === norm(name); });
      var mvOther = false;
      if (other) {
        if (confirm(t(name + ' đang ngồi ghế ' + other.num + ' · ' + flName(other.floor) + '.\nOK = chuyển sang ghế này (ghế cũ để trống). Huỷ = không lưu.', name + ' sits at seat ' + other.num + ' · ' + flName(other.floor) + '.\nOK = move here (the old seat becomes empty). Cancel = do not save.'))) mvOther = true; else return;
      }
      var tags = [].slice.call(o.querySelectorAll('.fa-tag input:checked')).map(function (c) { return c.value; });
      var proj = $('#efProj').value.trim(), note = $('#efNote').value.trim(), team = $('#efTeam').value;
      var done = await save(function (by) {
        var r = by[key(s)]; if (!name) return blank(r);
        if (mvOther) { var q = by[key(other)]; if (!proj) proj = q.proj; if (!note) note = q.note; if (!team) team = q.team; if (!tags.length) tags = (q.tags || []).slice(); blank(q); }
        if (!team) { var y = yepOf(name); if (y) team = y.team; }
        r.name = name; r.proj = proj; r.team = team; r.tags = tags; r.note = note;
      }, t('💾 Đã lưu ghế ' + s.num, '💾 Seat ' + s.num + ' saved'));
      if (done) edAfter();
    };
    $('#efOk').onclick = ok;
    nm.addEventListener('change', function () { var y = yepOf(nm.value.trim()); var sel = $('#efTeam'); if (y && y.team && !sel.value) sel.value = y.team; });
    o.querySelectorAll('#edSide input[type=text]').forEach(function (i) { i.onkeydown = function (e) { if (e.key === 'Enter') ok(); }; });
    if (!n && innerWidth >= 760) setTimeout(function () { nm.focus({ preventScroll: true }); }, 30);
  }
  function edAfter() { ED.changedAt = Date.now(); edDraw(); }
  async function edMove(fromK, toK) {
    var from = seatOf(fromK), to = seatOf(toK); if (!from || !to || from === to) return;
    var a = realName(from), b = realName(to);
    if (b && !confirm(t('Đổi chỗ ' + a + ' (ghế ' + from.num + ') ↔ ' + b + ' (ghế ' + to.num + ')?', 'Swap ' + a + ' (seat ' + from.num + ') ↔ ' + b + ' (seat ' + to.num + ')?'))) return;
    ED.moving = null;
    var ok = await save(function (by) {
      var x = by[key(from)], y = by[key(to)], tmp = { name: x.name, proj: x.proj, team: x.team, tags: x.tags, note: x.note };
      x.name = y.name; x.proj = y.proj; x.team = y.team; x.tags = y.tags; x.note = y.note;
      y.name = tmp.name; y.proj = tmp.proj; y.team = tmp.team; y.tags = tmp.tags; y.note = tmp.note;
    }, b ? t('🔀 Đã đổi chỗ ' + a + ' ↔ ' + b, '🔀 Swapped ' + a + ' ↔ ' + b) : t('🔀 ' + a + ' → ghế ' + to.num, '🔀 ' + a + ' → seat ' + to.num));
    ED.sel = toK; if (ok) edAfter(); else edDraw();
  }
  // click a seat = select (or the target of 🔀); drag a taken seat onto another = move / swap
  function edDrag(o) {
    var svg = o.querySelector('#edSvg'); if (!svg) return;
    var drag = null;
    var seatAt = function (e) { var el = document.elementFromPoint(e.clientX, e.clientY); var g = el && el.closest && el.closest('.es'); return g ? g.dataset.k : null; };
    svg.addEventListener('pointerdown', function (e) {
      var k = seatAt(e); if (!k) return;
      drag = { k: k, x: e.clientX, y: e.clientY, moved: false }; e.preventDefault();
    });
    window.onpointermove = function (e) {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6 && realName(seatOf(drag.k))) {
        drag.moved = true; drag.ghost = document.createElement('div'); drag.ghost.className = 'ed-ghost'; drag.ghost.textContent = '🔀 ' + realName(seatOf(drag.k)); document.body.appendChild(drag.ghost);
      }
      if (drag.moved) { drag.ghost.style.left = (e.clientX + 12) + 'px'; drag.ghost.style.top = (e.clientY + 12) + 'px'; }
    };
    window.onpointerup = function (e) {
      if (!drag) return; var d = drag; drag = null;
      if (d.ghost) d.ghost.remove();
      if (!document.getElementById('faEd')) return;
      if (d.moved) { var to = seatAt(e); if (to && to !== d.k) edMove(d.k, to); return; }
      if (ED.moving) { if (d.k !== ED.moving) edMove(ED.moving, d.k); return; }
      ED.sel = d.k; edDraw();
    };
  }


  /* 📊 export the seating to Excel (owner, 12/2026: "thêm cho tôi lựa chọn xuất excel"): a real .xlsx made in the page (no library,
     no server, nothing read back: the app stays the only source). Sheet 1: every numbered seat (floor, seat, full name, team,
     project, note, tags), header frozen with a filter; sheet 2: people per team and floor. */
  async function exportXlsx() {
    toast(t('📊 Đang tạo file Excel (kèm ảnh bản đồ)…', '📊 Building the Excel file (with floor maps)…'));
    var X = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); };
    var col = function (i) { var s = ''; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };
    var plist = projects(), mode = ED.color, showPj = ED.proj;
    // styles (owner 12/2026: "phần export của admin thiết kế rõ ràng hơn"): a brown header, thin borders, zebra rows, the team cell in its colour,
    // empty seats grey, totals bold. Style ids: 1 header · 2 title · 3 cell · 4 zebra · 5 empty · 6 total · 7 name (bold) · 8.. team tints
    var tint = function (hex, k) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, m = function (c) { return Math.round(c + (255 - c) * k); };
      return ((1 << 24) + (m(r) << 16) + (m(g) << 8) + m(b)).toString(16).slice(1).toUpperCase(); };
    var TINTS = TEAM_LIST.map(function (x) { return x[2]; }).concat([TEAM_OTHER]);
    var teamStyle = function (tm) { var i = TEAM_LIST.findIndex(function (x) { return x[0] === tm; }); return 8 + (i < 0 ? TEAM_LIST.length : i); };
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="6"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF5A3A1C"/><name val="Calibri"/></font>' +
        '<font><b/><sz val="11"/><name val="Calibri"/></font><font><i/><sz val="11"/><color rgb="FF9E9E9E"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF6D5B4C"/><name val="Calibri"/></font></fonts>' +
      '<fills count="' + (5 + TINTS.length) + '"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FF8B5E34"/><bgColor indexed="64"/></patternFill></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FFFBF6EE"/><bgColor indexed="64"/></patternFill></fill>' +
        '<fill><patternFill patternType="solid"><fgColor rgb="FFEFE4D3"/><bgColor indexed="64"/></patternFill></fill>' +
        TINTS.map(function (h) { return '<fill><patternFill patternType="solid"><fgColor rgb="FF' + tint(h, .72) + '"/><bgColor indexed="64"/></patternFill></fill>'; }).join('') + '</fills>' +
      '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD9CBB8"/></left><right style="thin"><color rgb="FFD9CBB8"/></right><top style="thin"><color rgb="FFD9CBB8"/></top><bottom style="thin"><color rgb="FFD9CBB8"/></bottom><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + (8 + TINTS.length) + '">' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
        '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
        '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
        '<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>' +
        '<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
        '<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
        TINTS.map(function (h, i) { return '<xf numFmtId="0" fontId="3" fillId="' + (5 + i) + '" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'; }).join('') +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    // a cell is a value or { v, s }; rows below the header are zebra unless a cell names its style
    var sheet = function (rows, widths, o) {
      o = o || {};
      var xml = rows.map(function (r, ri) {
        return '<row r="' + (ri + 1) + '"' + (ri === 0 ? ' ht="24" customHeight="1"' : '') + '>' + r.map(function (c, ci) {
          var v = c && typeof c === 'object' ? c.v : c, sid = c && typeof c === 'object' && c.s != null ? c.s : ri === 0 ? 1 : ri % 2 ? 3 : 4;
          var ref = col(ci) + (ri + 1), st = ' s="' + sid + '"';
          return typeof v === 'number' ? '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>' : '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + X(v) + '</t></is></c>';
        }).join('') + '</row>';
      }).join('');
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
        '<cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>' +
        '<sheetData>' + xml + '</sheetData>' + (o.filter ? '<autoFilter ref="A1:' + col(widths.length - 1) + rows.length + '"/>' : '') +
        '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' +
        '<headerFooter><oddFooter>&amp;L' + X(t('WHVN Smap · Sơ đồ chỗ ngồi', 'WHVN Smap · Seating')) + '&amp;R' + X(t('Trang ', 'Page ')) + '&amp;P / &amp;N</oddFooter></headerFooter></worksheet>';
    };
    var tagName = {}; TAGS.forEach(function (x) { tagName[x[0]] = x[1]; });
    var order = floorsWithSeats();
    var seats = SEATS.filter(function (s) { return s.num; }).sort(function (a, b) {
      return order.indexOf(a.floor) - order.indexOf(b.floor) || (+a.num || 1e9) - (+b.num || 1e9) || String(a.num).localeCompare(String(b.num)); });
    // 1 · every seat
    var r1 = [[t('Tầng', 'Floor'), t('Ghế', 'Seat'), t('Họ và tên', 'Full name'), 'Team', t('Dự án / vai trò', 'Project / role'), t('Ghi chú', 'Note'), t('Nhãn', 'Tags'), t('Trạng thái', 'Status')]];
    seats.forEach(function (s) {
      var n = realName(s), num = /^\d+$/.test(String(s.num)) ? +s.num : String(s.num);
      if (!n) { r1.push([{ v: flName(s.floor), s: 5 }, { v: num, s: 5 }, { v: t('— trống —', '— empty —'), s: 5 }, { v: '', s: 5 }, { v: '', s: 5 }, { v: '', s: 5 }, { v: '', s: 5 }, { v: t('Trống', 'Empty'), s: 5 }]); return; }
      var z = r1.length % 2 ? 3 : 4, tm = teamOf(s);
      r1.push([{ v: flName(s.floor), s: z }, { v: num, s: z }, { v: n, s: 7 }, { v: tm, s: teamStyle(tm) }, { v: s.proj || '', s: z }, { v: s.note || '', s: z },
        { v: (s.tags || []).map(function (k) { return tagName[k] || k; }).join(', '), s: z }, { v: t('Có người', 'Taken'), s: z }]);
    });
    // 2 · team × floor, with a total row
    var r2 = [['Team'].concat(order.map(flName)).concat([t('Tổng', 'Total')])], sums = order.map(function () { return 0; });
    TEAM_LIST.concat([['', t('Khác / chưa có team', 'Other / no team')], ['#empty', t('Ghế trống', 'Empty seats')]]).forEach(function (x) {
      var per = order.map(function (f) { return seats.filter(function (s) { if (s.floor !== f) return false; var n = realName(s);
        if (x[0] === '#empty') return !n; if (!n) return false; var tm = teamOf(s); return x[0] ? tm === x[0] : !TEAM_LIST.some(function (y) { return y[0] === tm; }); }).length; });
      var tot = per.reduce(function (a, b) { return a + b; }, 0); if (!tot) return;
      if (x[0] !== '#empty') per.forEach(function (v, i) { sums[i] += v; });
      r2.push([{ v: x[1], s: x[0] === '#empty' ? 5 : teamStyle(x[0] || '?') }].concat(per).concat([tot]));
    });
    r2.push([{ v: t('Tổng số người', 'People in all'), s: 6 }].concat(sums.map(function (v) { return { v: v, s: 6 }; })).concat([{ v: sums.reduce(function (a, b) { return a + b; }, 0), s: 6 }]));
    // 3 · projects: how many people, on which floors, and who (seat)
    var r3 = [[t('Dự án / vai trò', 'Project / role'), t('Số người', 'People')].concat(order.map(flName)).concat([t('Ai ngồi đâu', 'Who sits where')])];
    var byProj = function (k) { return seats.filter(function (s) { return realName(s) && norm(projOf(s)) === k; }); };
    plist.concat([{ k: '', name: t('Chưa ghi dự án', 'No project') }]).forEach(function (x) {
      var ps = byProj(x.k); if (!ps.length) return;
      r3.push([{ v: x.name, s: 7 }, ps.length].concat(order.map(function (f) { return ps.filter(function (s) { return s.floor === f; }).length; }))
        .concat([ps.map(function (s) { return realName(s) + ' (' + flName(s.floor) + ' · ' + s.num + ')'; }).join('; ')]));
    });
    // 🗺 one sheet per floor with the floor map as a picture, as the admin sees it (project tags, colour by team or project)
    var maps = [];
    for (var fi = 0; fi < order.length; fi++) {
      var png = await floorPng(order[fi], 2400, { pj: showPj, color: mode, list: plist });
      if (png) maps.push({ f: order[fi], png: png });
    }
    var mapSheet = function (m, i) {
      var fs = SEATS.filter(function (s) { return s.floor === m.f && s.num; }), n1 = fs.filter(function (s) { return realName(s); }).length;
      var dot = function (hex, label) { return '<r><rPr><b/><sz val="16"/><rFont val="Calibri"/><color rgb="FF' + hex.slice(1).toUpperCase() + '"/></rPr><t>●</t></r><r><rPr><sz val="12"/><rFont val="Calibri"/></rPr><t xml:space="preserve"> ' + X(label) + '     </t></r>'; };
      var cnt = function (pred) { return fs.filter(pred).length; };
      var legend = mode === 'proj' ? plist.map(function (x) { var c = cnt(function (s) { return realName(s) && norm(projOf(s)) === x.k; }); return c ? dot(x.color, x.name + ' ' + c) : ''; }).join('') +
          (function () { var c = cnt(function (s) { return realName(s) && !norm(projOf(s)); }); return c ? dot(PROJ_NONE, t('Chưa ghi dự án ', 'No project ') + c) : ''; })()
        : TEAM_LIST.map(function (x) { var c = cnt(function (s) { return realName(s) && teamOf(s) === x[0]; }); return c ? dot(x[2], x[0] + ' ' + c) : ''; }).join('') +
          (function () { var c = cnt(function (s) { var n = realName(s); return n && !TEAM_LIST.some(function (y) { return y[0] === teamOf(s); }); }); return c ? dot(TEAM_OTHER, t('Khác / chưa có team ', 'Other / no team ') + c) : ''; })();
      legend += fs.length - n1 ? dot(SEAT_EMPTY, t('Ghế trống ', 'Empty ') + (fs.length - n1)) : '';
      var title = t('Sơ đồ chỗ ngồi · ', 'Seating plan · ') + flName(m.f) + ' · ' + n1 + t(' người · ', ' people · ') + (fs.length - n1) + t(' ghế trống · màu theo ', ' empty · colour by ') + (mode === 'proj' ? t('dự án', 'project') : 'team');
      var rows = [title, legend];
      var dispW = 1500, dispH = Math.round(dispW * m.png.h / m.png.w), E = 9525;
      return {
        sheet: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" zoomScale="80" showGridLines="0"/></sheetViews><sheetData>' + rows.map(function (r, ri) {
            return '<row r="' + (ri + 1) + '" ht="' + (ri ? 24 : 28) + '" customHeight="1"><c r="A' + (ri + 1) + '" t="inlineStr"' + (ri ? '' : ' s="2"') + '><is>' + (ri ? r : '<t xml:space="preserve">' + X(r) + '</t>') + '</is></c></row>'; }).join('') +
          '</sheetData><pageMargins left="0.3" right="0.3" top="0.3" bottom="0.3" header="0" footer="0"/><pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="1"/><drawing r:id="rId1"/></worksheet>',
        rels: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' + (i + 1) + '.xml"/></Relationships>',
        drawing: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          '<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>3</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="' + dispW * E + '" cy="' + dispH * E + '"/>' +
          '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (i + 2) + '" name="' + X(flName(m.f)) + '"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
          '<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + dispW * E + '" cy="' + dispH * E + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>',
        drels: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/map' + (i + 1) + '.png"/></Relationships>'
      };
    };
    var sheetName = function (s) { return s.replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31); };
    var day = new Date(), stamp = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
    var names = [t('Sơ đồ chỗ ngồi', 'Seating'), t('Theo team', 'By team'), t('Theo dự án', 'By project')], N0 = names.length;
    var WS = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet';
    var files = {
      '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        names.map(function (x, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + WS + '"/>'; }).join('') +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        (maps.length ? '<Default Extension="png" ContentType="image/png"/>' : '') + maps.map(function (m, i) {
          return '<Override PartName="/xl/worksheets/sheet' + (i + N0 + 1) + '.xml" ContentType="' + WS + '"/><Override PartName="/xl/drawings/drawing' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'; }).join('') + '</Types>',
      '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
        names.map(function (x, i) { return '<sheet name="' + X(x) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') +
        maps.map(function (m, i) { return '<sheet name="' + X(sheetName(t('Bản đồ ', 'Map ') + flName(m.f))) + '" sheetId="' + (i + N0 + 1) + '" r:id="rId' + (i + 10) + '"/>'; }).join('') +
        '</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\'' + X(names[0]) + '\'!$A$1:$H$' + r1.length + '</definedName>' +
        names.map(function (x, i) { return '<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">\'' + X(x) + '\'!$1:$1</definedName>'; }).join('') + '</definedNames></workbook>',
      'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        names.map(function (x, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + '" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId8" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        maps.map(function (m, i) { return '<Relationship Id="rId' + (i + 10) + '" Type="' + REL + '" Target="worksheets/sheet' + (i + N0 + 1) + '.xml"/>'; }).join('') + '</Relationships>',
      'xl/styles.xml': styles,
      'xl/worksheets/sheet1.xml': sheet(r1, [10, 7, 30, 16, 28, 30, 22, 11], { filter: true }),
      'xl/worksheets/sheet2.xml': sheet(r2, [34].concat(order.map(function () { return 12; })).concat([10])),
      'xl/worksheets/sheet3.xml': sheet(r3, [30, 10].concat(order.map(function () { return 10; })).concat([90]))
    };
    maps.forEach(function (m, i) {
      var ms = mapSheet(m, i), n = i + N0 + 1;
      files['xl/worksheets/sheet' + n + '.xml'] = ms.sheet;
      files['xl/worksheets/_rels/sheet' + n + '.xml.rels'] = ms.rels;
      files['xl/drawings/drawing' + (i + 1) + '.xml'] = ms.drawing;
      files['xl/drawings/_rels/drawing' + (i + 1) + '.xml.rels'] = ms.drels;
      files['xl/media/map' + (i + 1) + '.png'] = m.png.bytes;
    });
    var blob = new Blob([zipStore(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'so-do-cho-ngoi-' + stamp + '.xlsx';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast(t('📊 Đã xuất Excel: ' + (r1.length - 1) + ' ghế, ' + plist.length + ' dự án, ' + maps.length + ' ảnh bản đồ', '📊 Excel exported: ' + (r1.length - 1) + ' seats, ' + plist.length + ' projects, ' + maps.length + ' floor maps'));
  }
  // a .zip with the files stored as they are (no compression): what an .xlsx is
  function zipStore(files) {
    var enc = new TextEncoder(), crcT = [];
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
    var crc = function (b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    var parts = [], central = [], off = 0;
    var u16 = function (v) { return [v & 255, (v >>> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
    Object.keys(files).forEach(function (name) {
      var nm = enc.encode(name), data = typeof files[name] === 'string' ? enc.encode(files[name]) : files[name], c = crc(data);
      var head = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c), u32(data.length), u32(data.length), u16(nm.length), u16(0));
      parts.push(new Uint8Array(head), nm, data);
      central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c), u32(data.length), u32(data.length), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), nm);
      off += head.length + nm.length + data.length;
    });
    var csize = central.reduce(function (a, b) { return a + b.length; }, 0);
    return new Blob(parts.concat(central).concat([new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(Object.keys(files).length), u16(Object.keys(files).length), u32(csize), u32(off), u16(0)))]));
  }

  // one floor as a picture: the floor drawing, light, and every seat numbered with the full name in its team colour.
  // Only the part with seats (bigger), a little room around. Shared by 🖨 print and 📊 Excel.
  function floorSvg(f, style, o) {
    o = o || {};
    var F0 = FLOORS[f], seats = SEATS.filter(function (s) { return s.floor === f && s.num; });
    var img = ''; try { img = F0.map.toDataURL('image/jpeg', 0.85); } catch (e) {}
    var marks = seats.slice().sort(byRow).map(function (s) { return '<g>' + seatMark(s, realName(s), markColor(s, o.color, o.list), 5.8, o.pj ? projColor(s, o.list) : null) + '</g>'; }).join('');
    var xs = seats.map(function (s) { return s.x; }), ys = seats.map(function (s) { return s.y; });
    var bx = Math.max(F0.x0, Math.min.apply(0, xs) - 24), by = Math.max(F0.y0, Math.min.apply(0, ys) - 24);
    var w = Math.min(F0.x0 + F0.w, Math.max.apply(0, xs) + 24) - bx, h = Math.min(F0.y0 + F0.h, Math.max.apply(0, ys) + 24) - by;
    return { w: w, h: h, svg: '<svg viewBox="' + bx + ' ' + by + ' ' + w + ' ' + h + '" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"' + (style ? ' ' + style : '') + '>' +
      (style ? '<rect x="' + bx + '" y="' + by + '" width="' + w + '" height="' + h + '" fill="#fbf8f3"/>' : '') +
      (img ? '<image href="' + img + '" xlink:href="' + img + '" x="' + F0.x0 + '" y="' + F0.y0 + '" width="' + F0.w + '" height="' + F0.h + '" opacity=".35"/>' : '') + marks + '</svg>' };
  }
  // the floor picture as PNG bytes (for the Excel file)
  var PJ_CSS = 'text.pj{font:700 3.5px Arial,sans-serif;fill:#fff;text-anchor:middle}';
  function floorPng(f, width, o) {
    return new Promise(function (ok) {
      var fs = floorSvg(f, '', o), hgt = Math.round(width * fs.h / fs.w);
      var css = '<style>text.n{font:700 5.4px Arial,sans-serif;fill:#fff;text-anchor:middle}text.nm{font:700 4px Arial,sans-serif;fill:#000;text-anchor:middle;paint-order:stroke;stroke:#fff;stroke-width:1.6px;stroke-linejoin:round}' + PJ_CSS + '</style>';
      var src = floorSvg(f, 'width="' + width + '" height="' + hgt + '"', o).svg.replace('>', '>' + css);
      var im = new Image();
      im.onload = function () {
        try {
          var c = document.createElement('canvas'); c.width = width; c.height = hgt; c.getContext('2d').drawImage(im, 0, 0, width, hgt);
          c.toBlob(function (b) { if (!b) return ok(null); b.arrayBuffer().then(function (ab) { ok({ bytes: new Uint8Array(ab), w: width, h: hgt }); }); }, 'image/png');
        } catch (e) { ok(null); }
      };
      im.onerror = function () { ok(null); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src);
    });
  }

  /* ---------- 🧭 first tour with Linh (owner, 12/2026: "lúc mới vào hãy để chị Giang dẫn đi Tour lần đầu: nhân vật dẫn đi lễ tân,
     pantry, máy in, phòng IT, chỗ của trưởng nhóm và đồng đội"; then "Giang sửa thành ms. Linh") ----------
     Ms. Linh (HR, Ngô Ngọc Khánh Linh) walks a step ahead of you on your path and stops at each place with a few words: reception, pantry, printer (floor 8),
     the IT room (floor 3A), then your team leader (seat tagged "Trưởng nhóm") and your own seat with the teammates around it.
     It replaces the game tutorial on the first visit; "Bỏ qua" ends it any time. */
  var TOUR = null;
  // the guide: Ngô Ngọc Khánh Linh (HR); her own character when she has a seat, a woman's default look otherwise
  var GUIDE = 'Ngô Ngọc Khánh Linh';
  function guideSeat() { var n = norm(GUIDE); return SEATS.find(function (x) { return x.name && norm(realName(x) || '') === n; }) || null; }
  function guideLook(gs) {
    var L = gs && gs.look ? Object.assign({}, gs.look) : Object.assign({}, defaultLook(GUIDE));
    if (!(gs && gs.look)) { L.fem = true; if (['long', 'pony', 'bun', 'bob', 'twin', 'curlylong'].indexOf(L.hair) < 0) L.hair = 'long'; L.beard = 'none'; }
    return L;
  }
  function tourSpot(re) {          // a point you can walk to inside the zone whose name matches
    var Z = FL.zones.find(function (z) { return re.test(z[0]); }); if (!Z) return null;
    var r = Z[1][0], cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2;
    for (var d = 0; d <= 40; d += 4) for (var a = 0; a < 8; a++) {
      var x = cx + Math.cos(a * Math.PI / 4) * d, y = cy + Math.sin(a * Math.PI / 4) * d;
      try { if (findPath(player.x, player.y, x, y)) return [x, y]; } catch (e) {}
      if (!d) break;
    }
    return null;
  }
  function tourMe() {
    var me = player.seat && player.seat.floor && player.seat.num ? player.seat : null;
    if (!me) { var n = norm(player.name || ''); me = SEATS.find(function (x) { return x.num && realName(x) && norm(realName(x)) === n; }) || null; }
    return me && realName(me) ? me : null;
  }
  function tourStops() {
    var me = tourMe(), team = me ? teamOf(me) : '', S = [];
    var place = function (f, re, title, lines) { S.push({ f: f, re: re, title: title, lines: lines }); };
    var it = function () { place('3A', /\bIT\b/, t('Phòng IT', 'IT room'), [
      t('Đây là phòng IT · Nhân sự ở tầng 3A. Máy tính, tài khoản, mạng, máy in không chạy… cứ qua đây nhé.', 'This is the IT · HR room on floor 3A. Computer, accounts, network, a printer that won\'t print… come here.'),
      t('Khi nhờ IT, bạn nhớ báo số ghế, các bạn ấy tìm bạn trên bản đồ này cho nhanh 😉', 'Give IT your seat number when you ask for help, they find you on this map in no time 😉')]); };
    if (me && me.floor === '8') it();
    place('8', /recep|lễ tân/i, t('Lễ tân', 'Reception'), [
      t('Đây là quầy lễ tân tầng 8. Khách tới, nhận thư, nhận hàng, gửi đồ… đều qua đây.', 'This is the reception on floor 8. Visitors, mail, parcels… all come through here.')]);
    place('8', /pantry/i, 'Pantry', [
      t('Pantry · phòng nghỉ: có nước, cà phê, tủ lạnh, lò vi sóng. Trưa mọi người hay ăn ở đây.', 'The pantry: water, coffee, fridge, microwave. Many of us eat lunch here.'),
      t('Dùng xong nhớ rửa cốc và lau bàn giúp mình nhé ☕', 'Please wash your cup and wipe the table when you\'re done ☕')]);
    place('8', /printer|máy in/i, t('Máy in', 'Printer'), [
      t('Đây là máy in. In bản vẽ A3, A1 thì gửi lệnh in rồi ra đây lấy.', 'This is the printer. Send A3 / A1 drawings to print, then pick them up here.'),
      t('Hết giấy hay kẹt giấy thì báo IT ở tầng 3A, lát nữa mình dẫn bạn xuống đó.', 'Out of paper or jammed? Tell IT on floor 3A, I\'ll take you there next.')]);
    if (!me || me.floor !== '8') it();
    if (me && team) {
      var lead = SEATS.filter(function (x) { return x !== me && realName(x) && (x.tags || []).indexOf('l') >= 0 && teamOf(x) === team; })
        .sort(function (a, b) { return (a.floor === me.floor ? 0 : 1) - (b.floor === me.floor ? 0 : 1); })[0];
      // right after the other stops on the leader's floor: no extra lift ride
      var at = -1; S.forEach(function (x, i) { if (x.f === (lead || {}).floor) at = i; });
      if (lead) S.splice(at >= 0 ? at + 1 : S.length, 0, { f: lead.floor, seat: lead, title: t('Trưởng nhóm', 'Team leader'), lines: [
        t('Đây là chỗ của ' + realName(lead) + ', trưởng nhóm ' + team + ' của bạn.', 'This is ' + realName(lead) + '\'s seat, your ' + team + ' team leader.'),
        t('Việc gì chưa rõ, cần duyệt bản vẽ hay xin nghỉ… bạn hỏi trưởng nhóm trước nhé.', 'Anything unclear, drawings to approve, a day off… ask your leader first.')] });
    }
    if (me) {
      var mates = SEATS.filter(function (x) { return x !== me && x.floor === me.floor && realName(x) && team && teamOf(x) === team; })
        .sort(function (a, b) { return Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y); }).slice(0, 4);
      S.push({ f: me.floor, seat: me, mine: true, mates: mates, title: t('Chỗ của bạn', 'Your seat'), lines: [
        t('Và đây là chỗ của bạn: ' + FLOORS[me.floor].name + ', ghế ' + me.num + (team ? ', team ' + team : '') + ' 🎉', 'And this is your seat: ' + FLOORS[me.floor].name + ', seat ' + me.num + (team ? ', team ' + team : '') + ' 🎉'),
        mates.length ? t('Ngồi quanh bạn là đồng đội: ' + mates.map(function (x) { return realName(x) + ' (ghế ' + x.num + ')'; }).join(', ') + '. Chào mọi người một tiếng nhé!',
          'Around you are your teammates: ' + mates.map(function (x) { return realName(x) + ' (seat ' + x.num + ')'; }).join(', ') + '. Say hi!')
          : t('Đồng đội của bạn sẽ hiện ở đây khi admin xếp chỗ xong.', 'Your teammates show up here once the admin has placed them.'),
        t('Cần tìm ai thì bấm 🔎 hoặc phím /, gõ tên, số ghế hay dự án. Chúc bạn ngày đầu vui vẻ!', 'To find anyone press 🔎 or /, type a name, seat number or project. Have a great first day!')] });
    } else S.push({ f: '8', re: /open-plan|làm việc mở/i, title: t('Khu làm việc', 'Work area'), lines: [
      t('Đây là khu làm việc chung. Khi admin xếp chỗ cho bạn, chỗ ngồi và đồng đội sẽ hiện trên bản đồ.', 'This is the open-plan work area. Once the admin gives you a seat, it shows on the map with your teammates.'),
      t('Cần tìm ai thì bấm 🔎 hoặc phím /. Chúc bạn ngày đầu vui vẻ!', 'To find anyone press 🔎 or /. Have a great first day!')] });
    return S;
  }
  function tourBar() {
    var b = document.getElementById('tourBar');
    if (!TOUR) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.id = 'tourBar'; document.body.appendChild(b); }
    var st = TOUR.stops[TOUR.i];
    b.innerHTML = '🧭 <b>' + t('Tour cùng Linh', 'Tour with Linh') + '</b> · ' + (st ? (TOUR.i + 1) + '/' + TOUR.stops.length + ' · ' + esc(st.title) : t('bắt đầu', 'starting')) +
      ' <button class="btn" id="tourSkip">' + t('Bỏ qua', 'Skip') + '</button>';
    document.getElementById('tourSkip').onclick = function () { tourEnd(); };
  }
  function tourEnd() {
    if (!TOUR) return;
    clearInterval(TOUR.chk); if (TOUR.gs) TOUR.gs.netHide = TOUR.gsHide;
    TOUR = null; tourBar();
    try { SAVE.tut = 'done'; persist(); } catch (e) {}
    try { localStorage.setItem('xv_tour', '1'); } catch (e) {}
  }
  function tourStart() {
    if (TOUR || typeof started === 'undefined' || !started) return;
    try { closeEd(); hideInfo(); } catch (e) {}
    var gs = guideSeat();
    TOUR = { stops: tourStops(), i: -1, gs: gs, gsHide: gs ? gs.netHide : false, look: guideLook(gs),
      g: { x: player.x + 10, y: player.y, dir: [0, 1], moving: false, floor: FL.id, say: '', sayUntil: 0 } };
    if (gs) gs.netHide = true;          // she walks with you, not at her desk
    tourBar();
    var names = TOUR.stops.map(function (x) { return x.title.toLowerCase(); });
    showDialog('linh', [
      t('Chào {name}! Mình là Linh bên Nhân sự 👋 Chào mừng bạn tới WHVN, tầng 8 và 3A toà HAREC, 4A Láng Hạ.', 'Hi {name}! I\'m Linh from HR 👋 Welcome to WHVN, floors 8 and 3A of the HAREC building, 4A Lang Ha.'),
      t('Mình dẫn bạn đi một vòng nhé: ' + names.join(', ') + '. Bạn cứ đi theo mình, tới mỗi chỗ mình nói vài câu. Muốn dừng thì bấm "Bỏ qua" ở dưới.',
        'Let me show you around: ' + names.join(', ') + '. Just follow me, I\'ll say a few words at each place. Press "Skip" below to stop.')
    ], function () { if (TOUR) setTimeout(tourNext, 200); });
  }
  function tourNext() {
    if (!TOUR) return;
    TOUR.i++; if (TOUR.i >= TOUR.stops.length) return tourEnd();
    var st = TOUR.stops[TOUR.i]; tourBar();
    var go = function () {
      var pt = st.seat ? standPt(st.seat) : tourSpot(st.re);
      if (!pt) return talk();
      TOUR.g.say = t('Đi theo mình nhé! 👉 ', 'Follow me! 👉 ') + st.title; TOUR.g.sayUntil = T + 4;
      try { if (st.seat) highlight = { s: st.seat, until: T + 30 }; } catch (e) {}
      if (!goTo(pt[0], pt[1])) return talk();
      cam.follow = true;
      clearInterval(TOUR.chk);
      TOUR.chk = setInterval(function () {
        if (!TOUR) return;
        if (FL.id === st.f && !player.path && !riding) { clearInterval(TOUR.chk); setTimeout(talk, 250); }
      }, 300);
    };
    var talk = function () {
      if (!TOUR) return;
      if (st.seat) { player.dir = [st.seat.x - player.x, st.seat.y - player.y]; try { highlight = { s: st.seat, until: T + 12 }; } catch (e) {} }
      if (st.mates) { var k = 0; st.mates.forEach(function (m) { setTimeout(function () { try { if (TOUR) highlight = { s: m, until: T + 2.4 }; } catch (e) {} }, 2400 * k++); }); }
      showDialog('linh', st.lines, function () { if (TOUR) setTimeout(tourNext, 200); });
    };
    if (FL.id !== st.f) {
      TOUR.g.say = t('Mình đi thang máy lên ', 'Let\'s take the lift to ') + FLOORS[st.f].name + ' 🛗'; TOUR.g.sayUntil = T + 4;
      goTo(FL.liftFront[0], FL.liftFront[1], null, function () { ride(st.f, function () { setTimeout(go, 200); }); });
    } else go();
  }
  // Linh: a step ahead of you on your path, beside you when you stop; same floor as you
  function tourDraw() {
    if (!TOUR) return;
    var bar = document.getElementById('tourBar'); if (bar) bar.style.display = DLG ? 'none' : 'flex';    // not over Linh's dialog
    var g = TOUR.g, now = performance.now(), dt = Math.min(0.1, (now - (g.t || now)) / 1000); g.t = now;
    if (g.floor !== FL.id) { g.floor = FL.id; g.x = player.x + 8; g.y = player.y + 4; }
    var tx, ty, p = player.path;
    if (p && p.length) {          // 14 units ahead along the path
      var left = 14, px = player.x, py = player.y; tx = p[p.length - 1][0]; ty = p[p.length - 1][1];
      for (var i = 0; i < p.length; i++) { var d = Math.hypot(p[i][0] - px, p[i][1] - py); if (d >= left) { tx = px + (p[i][0] - px) * left / d; ty = py + (p[i][1] - py) * left / d; break; } left -= d; px = p[i][0]; py = p[i][1]; }
    } else { var dx = player.dir[0] || 0, dy = player.dir[1] || 1, l = Math.hypot(dx, dy) || 1; tx = player.x - dy / l * 9 + dx / l * 4; ty = player.y + dx / l * 9 + dy / l * 4; }
    var mx = tx - g.x, my = ty - g.y, md = Math.hypot(mx, my), step = Math.min(md, (md > 30 ? 160 : 70) * dt);
    g.moving = md > 0.8;
    if (md > 0.01) { g.x += mx / md * step; g.y += my / md * step; if (g.moving) g.dir = [mx, my]; else g.dir = [player.x - g.x, player.y - g.y]; }
    ctx.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (VW / 2 - cam.x * cam.z), DPR * (VH / 2 - cam.y * cam.z));
    drawChar(ctx, g.x, g.y, TOUR.look, g.dir, g.moving ? T : 0, false);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.font = '700 12.5px "Be Vietnam Pro"'; ctx.textAlign = 'center';
    var sx = (g.x - cam.x) * cam.z + VW / 2, sy = (g.y - 25 - cam.y) * cam.z + VH / 2;
    nameTag('🧭 ' + t('Linh · Nhân sự', 'Linh · HR'), sx, sy, 'task');
    if (g.say && g.sayUntil > T && !DLG) bubble(g.say, sx, sy - 24);
  }
  function tourSetup() {
    var css = document.createElement('style');
    css.textContent = '#tourBar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9000;background:#fffaf3;border:2px solid #f5a623;border-radius:14px;' +
      'padding:7px 8px 7px 14px;box-shadow:0 4px 16px rgba(0,0,0,.18);font-size:14px;display:flex;gap:8px;align-items:center;white-space:nowrap;max-width:94vw}' +
      '#tourBar .btn{padding:5px 12px}#bTour{order:6}';
    document.head.appendChild(css);
    window.startTutorial = function () { setTimeout(tourStart, 600); };
    var sp0 = window.speaker;
    window.speaker = function (who) {
      if (who === 'linh') return { name: t('Linh · Nhân sự', 'Linh · HR'), look: TOUR ? TOUR.look : guideLook(guideSeat()), col: '#c2185b' };
      return sp0.apply(this, arguments);
    };
    var r0 = window.render;
    window.render = function () { r0.apply(this, arguments); try { tourDraw(); } catch (e) { console.error('tour', e); } };
    var tools = document.getElementById('tools'), bc = document.getElementById('bChar');
    // no 🧭 Tour button: the tour plays once, on the first visit only (owner 12/2026: "bỏ cái này, chỉ xuất hiện lần đầu khi mới vào")
    // a first visit from a device that already played the game tutorial: still one tour, once
    var tries = 0, wait = setInterval(function () {
      if (++tries > 120) return clearInterval(wait);
      if (typeof started === 'undefined' || !started || !player.look) return;
      clearInterval(wait);
      var seen = false; try { seen = localStorage.getItem('xv_tour') === '1'; } catch (e) {}
      if (!seen && !TOUR && !DLG) setTimeout(tourStart, 1500);
    }, 500);
    F.tour = tourStart;
  }

  /* ---------- 🧧 countdown to the Lunar New Year holiday, in the HAREC lobby (owner, 12/2026: "tại sảnh hãy để thêm dòng
     đếm ngược số ngày còn lại cho đến nghỉ tết âm lịch"). Counts Vietnam days to mùng 1 Tết. ---------- */
  var TET = [['2027-02-06', 'Đinh Mùi'], ['2028-01-26', 'Mậu Thân'], ['2029-02-13', 'Kỷ Dậu'], ['2030-02-03', 'Canh Tuất'], ['2031-01-23', 'Tân Hợi']];
  function tetInfo(now) {
    var vn = Math.floor(((now || Date.now()) + 7 * 3600e3) / 864e5);           // today's date number, Vietnam time
    for (var i = 0; i < TET.length; i++) {
      var d = Math.floor(Date.parse(TET[i][0] + 'T00:00:00Z') / 864e5), left = d - vn;
      if (left > -7) return { left: left, year: TET[i][1], y: TET[i][0].slice(0, 4), date: TET[i][0].split('-').reverse().join('/') };
    }
    return null;
  }
  function tetText(short) {
    var k = tetInfo(); if (!k) return '';
    if (k.left <= 0) return t('🧧 Chúc mừng năm mới ' + k.year + ' ' + k.y + '!', '🧧 Happy Lunar New Year ' + k.y + '!');
    if (short) return t('TẾT ' + k.year.toUpperCase() + ' · CÒN ' + k.left + ' NGÀY', 'LUNAR NEW YEAR · ' + k.left + ' DAYS');
    return t('🧧 Còn <b>' + k.left + ' ngày</b> nữa là Tết ' + k.year + ' (mùng 1: ' + k.date + ')', '🧧 <b>' + k.left + ' days</b> to the Lunar New Year (' + k.date + ')');
  }
  function tetDraw() {
    if (typeof FL === 'undefined' || FL.id !== '1') { var c0 = document.getElementById('tetChip'); if (c0) c0.style.display = 'none'; return; }
    var G = 2.6, x0 = 404 * G, y0 = 340.5 * G, w = 17 * G, h = 5 * G;
    ctx.setTransform(DPR * cam.z, 0, 0, DPR * cam.z, DPR * (VW / 2 - cam.x * cam.z), DPR * (VH / 2 - cam.y * cam.z));
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x0 + 1, y0 + 1.5, w, h);
    ctx.fillStyle = '#b71c1c'; ctx.fillRect(x0, y0, w, h); ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 0.8; ctx.strokeRect(x0 + 0.6, y0 + 0.6, w - 1.2, h - 1.2);
    ctx.fillStyle = '#ffe082'; ctx.textAlign = 'center'; ctx.font = '800 ' + (h * 0.42) + 'px "Be Vietnam Pro"';
    var tx = tetText(true).replace(/^🧧 /, ''); while (ctx.measureText(tx).width > w - 3 && parseFloat(ctx.font.split(' ')[1]) > 2) ctx.font = '800 ' + (parseFloat(ctx.font.split(' ')[1]) - 0.3) + 'px "Be Vietnam Pro"';
    ctx.fillText(tx, x0 + w / 2, y0 + h * 0.66);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // the line on screen while you stand in the lobby or on the forecourt
    var z = zoneAt(player.x, player.y), here = /HAREC Building lobby|Sảnh toà nhà HAREC|Building forecourt|Sân trước toà nhà/.test(z);
    var chip = document.getElementById('tetChip');
    if (!chip) { chip = document.createElement('div'); chip.id = 'tetChip'; document.body.appendChild(chip); }
    var html = tetText(false); if (chip.innerHTML !== html) chip.innerHTML = html;
    chip.style.display = here && html && !DLG ? 'block' : 'none';
  }
  function tetSetup() {
    var css = document.createElement('style');
    css.textContent = '#tetChip{position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:8990;background:#b71c1c;color:#ffe9a8;border:2px solid #ffd54f;' +
      'border-radius:999px;padding:7px 16px;font:600 14px "Be Vietnam Pro",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);white-space:nowrap;display:none;pointer-events:none}#tetChip b{color:#fff}' +
      '@media (max-width:600px){#tetChip{white-space:normal;width:max-content;max-width:calc(100vw - 24px);text-align:center;font-size:12px;line-height:1.35;border-radius:14px;padding:6px 12px}}';
    document.head.appendChild(css);
    var r1 = window.render;
    window.render = function () { r1.apply(this, arguments); try { tetDraw(); } catch (e) {} };
    F.tet = tetInfo;
  }

  /* 🖨 a plan anyone can read on paper: per floor, the floor map with every seat numbered and the short name, then the list */
  function printPlan() {
    var floors = (typeof FLOOR_ORDER !== 'undefined' ? FLOOR_ORDER : Object.keys(FLOORS)).filter(function (f) { return SEATS.some(function (s) { return s.floor === f && s.num; }); });
    var w = window.open('', '_blank'); if (!w) { toast(t('Trình duyệt chặn cửa sổ in, hãy cho phép pop-up', 'The browser blocked the print window, allow pop-ups')); return; }
    var day = new Date().toLocaleDateString(VI ? 'vi-VN' : 'en-GB');
    var plist = projects(), vo = { pj: ED.proj, color: ED.color, list: plist };
    var body = floors.map(function (f) {
      var F0 = FLOORS[f], seats = SEATS.filter(function (s) { return s.floor === f && s.num; })
        .sort(function (a, b) { return (+a.num || 1e9) - (+b.num || 1e9) || String(a.num).localeCompare(String(b.num)); });
      var n1 = seats.filter(function (s) { return realName(s); }).length;
      var third = Math.ceil(seats.length / 3), cols = [seats.slice(0, third), seats.slice(third, 2 * third), seats.slice(2 * third)];
      return '<section><h2>' + esc(F0.name) + ' <small>· ' + n1 + t(' người · ', ' people · ') + (seats.length - n1) + t(' ghế trống', ' empty') + '</small></h2>' + '<div class="key">' + (ED.color === 'proj' ? projKey(seats, 'span', plist) : teamKey(seats, 'span')) + '</div>' +
        '<div class="map">' + floorSvg(f, '', vo).svg + '</div>' +
        '<div class="cols">' + cols.map(function (c) {
          return '<table><thead><tr><th>' + t('Ghế', 'Seat') + '</th><th>' + t('Họ và tên', 'Name') + '</th><th>Team</th><th>' + t('Dự án', 'Project') + '</th></tr></thead><tbody>' +
            c.map(function (s) { var n = realName(s); return '<tr' + (n ? '' : ' class="e"') + '><td>' + esc(s.num) + '</td><td>' + (n ? esc(n) : t('— trống —', '— empty —')) + '</td><td>' + (n ? '<i style="background:' + seatColor(s) + '"></i>' + esc(teamOf(s)) : '') + '</td><td>' + esc(n ? s.proj : '') + '</td></tr>'; }).join('') +
            '</tbody></table>';
        }).join('') + '</div></section>';
    }).join('') + (plist.length ? '<section><h2>🏷 ' + t('Theo dự án', 'By project') + '</h2><table class="pj"><thead><tr><th>' + t('Dự án / vai trò', 'Project / role') + '</th><th>' + t('Người', 'People') + '</th><th>' + t('Ai ngồi đâu', 'Who sits where') + '</th></tr></thead><tbody>' +
      plist.map(function (x) { var ps = SEATS.filter(function (s) { return s.num && realName(s) && norm(projOf(s)) === x.k; });
        return '<tr><td><i style="background:' + x.color + '"></i><b>' + esc(x.name) + '</b></td><td>' + ps.length + '</td><td>' + ps.map(function (s) { return esc(realName(s)) + ' <small>(' + esc(flName(s.floor)) + ' · ' + esc(s.num) + ')</small>'; }).join(', ') + '</td></tr>'; }).join('') +
      '</tbody></table></section>' : '');
    w.document.write('<!DOCTYPE html><html lang="' + (VI ? 'vi' : 'en') + '"><head><meta charset="utf-8"><title>' + t('Sơ đồ chỗ ngồi', 'Seating plan') + ' · WHVN Smap · ' + day + '</title><style>' +
      'body{font-family:"Be Vietnam Pro",Arial,sans-serif;margin:18px;color:#222}h1{font-size:20px;margin:0 0 2px}h1 b{color:#e53935}.sub{color:#666;font-size:12px;margin-bottom:10px}' +
      'section{page-break-after:always;margin-bottom:24px}section:last-child{page-break-after:auto}h2{font-size:17px;margin:6px 0}h2 small{font-weight:400;color:#666;font-size:12px}' +
      '.map{border:1px solid #ccc;border-radius:6px;overflow:hidden}.map svg{width:100%;height:auto;max-height:252mm;display:block;background:#fbf8f3}' +
      PJ_CSS + 'text.n{font:700 5.4px Arial;fill:#fff;text-anchor:middle}text.nm{font:700 4px Arial;fill:#000;text-anchor:middle;paint-order:stroke;stroke:#fff;stroke-width:1.6px;stroke-linejoin:round}' +
      '.cols{display:flex;gap:12px;align-items:flex-start;margin-top:10px;break-before:page}table{border-collapse:collapse;flex:1;font-size:13px}th,td{border:1px solid #ddd;padding:2px 5px;text-align:left}td:first-child{font-weight:700;width:28px}th{background:#f3ede4}tr.e td{color:#999}' +
      '.key{font-size:14px;margin:4px 0 8px;display:flex;flex-wrap:wrap;gap:6px 18px}.key i{display:inline-block;width:13px;height:13px;border-radius:50%;vertical-align:-1px;margin-right:5px}td i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px}' +
      'table.pj{width:100%;font-size:13px}table.pj td{vertical-align:top}table.pj td:first-child{width:220px;font-weight:400}table.pj i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:6px}table.pj small{color:#888}tbody tr:nth-child(even) td{background:#fbf6ee}' +
      '.bar{margin-bottom:10px}.bar button{font:inherit;padding:8px 14px;border-radius:10px;border:0;background:#1565c0;color:#fff;cursor:pointer}@page{size:A3 landscape;margin:8mm}section .map{break-after:page}@media print{.bar{display:none}body{margin:0}}' +
      '</style></head><body><div class="bar"><button onclick="print()">🖨 ' + t('In (A3 ngang) / Lưu PDF', 'Print (A3 landscape) / Save as PDF') + '</button></div>' +
      '<h1>WHVN <b>S</b>map · ' + t('Sơ đồ chỗ ngồi', 'Seating plan') + '</h1><div class="sub">' + t('Toà nhà HAREC, 4A Láng Hạ · cập nhật ', 'HAREC Building, 4A Lang Ha · as of ') + day + '</div>' +

      body + '</body></html>');
    w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 700);
  }
})();
