/* 🔎 Seat finder (tim-cho.html / finder.html): the office map of the game, for newcomers to find where everyone sits.
 * Built from the design page by scripts/build-finder.mjs. This file:
 *  1. puts who-sits-where from the admin's Excel sheet (window.ROSTER, from /api/roster.js) on the map's seats,
 *     before the game builds its people list, and again live when the sheet changes (checked every minute);
 *  2. turns off the game parts: quests, coins, shop, bag, tasks, quizzes, check-ins, events, the AI boss;
 *  3. gives the admin a panel: OneDrive link, read now, upload a file, download the Excel template.
 * Accounts and outfits stay: your character and last position are kept for your next sign-in. */
(function () {
  'use strict';
  var VI = document.documentElement.lang === 'vi';
  var t = function (vi, en) { return VI ? vi : en; };
  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim(); };
  var isGuest = function (s) { return /^Guest \d*$/.test(s.name || ''); };   // a visitor's desk (guestSeat in the game)
  var seatNum = function (v) { var s = String(v == null ? '' : v).trim(); return /^\d+$/.test(s) ? String(+s) : s; };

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
      s.name = name; s.proj = r ? r.proj || '' : ''; s.tags = r && r.tags ? r.tags.slice() : []; s.note = r ? r.note || '' : '';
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
    try { keepProfile(); } catch (e) { console.error('finder profile', e); }
  });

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
    css.textContent = '#bQuest,#bShop,#bBag,#bBook,#bSave,#hud .econ,#stats,#taskBox,#evBox,#socBtn,#cHint,#bFashion,#actPanel,#contBox,#lgReset,.lgreset{display:none!important}' +
      '#finderAdmin .fa-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}#finderAdmin input[type=text]{flex:1;min-width:220px;padding:9px 11px;border-radius:10px;border:2px solid #d8c7b4;font:inherit}' +
      '#finderAdmin .fa-st{background:#fff8ee;border-radius:12px;padding:10px 12px;margin:8px 0;line-height:1.55;font-size:14px}#finderAdmin .fa-err{color:#b3261e;font-weight:600}' +
      '#finderAdmin .fa-warn{max-height:140px;overflow:auto;font-size:13px;color:#8a5a00}#finderAdmin .fa-help{font-size:13px;color:#6d5b4c;line-height:1.5}' +
      '#finderAdmin h2{margin:0 0 2px}#finderAdmin .msub{margin-bottom:6px}';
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
    var br = document.querySelector('#hud .brand'); if (br) br.textContent = t('4A Láng Hạ · Tìm chỗ · ', '4A Lang Ha · Seat finder · ');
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
        t('Chuyển tầng bằng các nút 8 · 3A · 1 · B1. Sơ đồ chỗ ngồi tự cập nhật khi quản trị sửa file Excel.',
          'Switch floors with the 8 · 3A · 1 · B1 buttons. The seating plan updates by itself when the admin edits the Excel sheet.')
      ], function () { SAVE.tut = 'done'; try { persist(); } catch (e) {} });
    };
    var help = document.getElementById('help');
    if (help) help.textContent = t('🔎 Phím / để tìm đồng nghiệp · WASD / ↑↓←→ di chuyển · Bấm sàn để đi · Bấm vào người để xem chỗ · Lăn chuột để phóng to · P bản vẽ gốc',
      '🔎 Press / to find a colleague · WASD / ↑↓←→ move · Click the floor to walk · Click people to see their seat · Scroll to zoom · P original plan');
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
    setInterval(check, 60000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });
    F.refresh = check;
  }
  function update(R) {
    var changed = F.apply(SEATS, R);
    window.ROSTER = R;
    PEOPLE.splice(0, PEOPLE.length); SEATS.forEach(function (s) { if (s.name) PEOPLE.push(s); });
    changed.forEach(function (s) {
      delete s.look; delete s.remoteEq; s.online = false;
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
    if (changed.length) toast(t('📋 Sơ đồ chỗ ngồi vừa cập nhật (' + changed.length + ' chỗ thay đổi)', '📋 Seating plan updated (' + changed.length + ' seats changed)'));
  }

  /* ---------- 3. admin ---------- */
  var KEY = function () { try { return localStorage.getItem('xv_admin_key') || ''; } catch (e) { return ''; } };
  async function adminButton() {
    if (!KEY() || !window.claude) return;
    var u = await claude.use('user'); if (!u || !(await u.canEdit())) return;
    var tools = document.getElementById('tools'); if (!tools) return;
    var b = document.createElement('button'); b.className = 'btn'; b.id = 'bSeatAdmin'; b.textContent = t('⚙️ Sơ đồ (admin)', '⚙️ Seating (admin)');
    b.onclick = openAdmin; tools.insertBefore(b, document.getElementById('bPlan'));
  }
  async function api(method, url, body, raw) {
    var h = { 'x-admin-key': KEY() }; if (body !== undefined && !raw) h['Content-Type'] = 'application/json';
    var r = await fetch(url, { method: method, headers: h, body: body === undefined ? undefined : raw ? body : JSON.stringify(body), cache: 'no-store' });
    if ((r.headers.get('content-type') || '').indexOf('json') < 0) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; }
    var j = await r.json(); if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j;
  }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var when = function (ms) { return ms ? new Date(ms).toLocaleString(VI ? 'vi-VN' : 'en-GB') : t('chưa có', 'never'); };

  async function openAdmin() {
    MODAL = 'finderAdmin'; document.getElementById('modal').style.display = 'flex';
    var box = document.getElementById('mbox');
    box.innerHTML = '<div id="finderAdmin"><h2>⚙️ ' + t('Sơ đồ chỗ ngồi', 'Seating plan') + '</h2><div class="msub">' + t('Đang tải…', 'Loading…') + '</div></div>';
    var st; try { st = await api('GET', '/api/admin/roster'); } catch (e) { box.querySelector('.msub').textContent = e.message; return; }
    var src = st.source === 'upload' ? t('file tải lên', 'uploaded file') : st.source === 'link' ? 'OneDrive / SharePoint' : t('dữ liệu có sẵn trong bản đồ', 'built into the map');
    var un = F.unmatched || [];
    box.innerHTML = '<div id="finderAdmin"><h2>⚙️ ' + t('Sơ đồ chỗ ngồi', 'Seating plan') + '</h2>' +
      '<div class="msub">' + t('Sửa file Excel trên OneDrive → trang tự đọc lại sau tối đa 1 phút và cập nhật cho mọi người.', 'Edit the Excel file on OneDrive → the page reads it again within a minute and updates everyone.') + '</div>' +
      '<div class="fa-st">' + t('Nguồn', 'Source') + ': <b>' + src + '</b><br>' +
        t('Đọc file lần cuối', 'Last read') + ': <b>' + when(st.at) + '</b> · ' + t('đổi chỗ lần cuối', 'last change') + ': <b>' + when(st.changedAt) + '</b><br>' +
        t('Số người', 'People') + ': <b>' + st.count + '</b> / ' + st.seats + t(' dòng', ' rows') +
        (st.error ? '<br><span class="fa-err">⚠️ ' + esc(st.error) + '</span>' : '') + '</div>' +
      '<b>' + t('Link file Excel (OneDrive / SharePoint)', 'Excel file link (OneDrive / SharePoint)') + '</b>' +
      '<div class="fa-row"><input type="text" id="faLink" placeholder="https://…sharepoint.com/:x:/… ' + t('hoặc', 'or') + ' https://1drv.ms/x/…" value="' + esc(st.link) + '">' +
        '<button class="btn primary" id="faSave">' + t('Lưu & đọc ngay', 'Save & read now') + '</button></div>' +
      '<div class="fa-row"><button class="btn" id="faNow">🔄 ' + t('Đọc lại ngay', 'Read now') + '</button>' +
        '<button class="btn" id="faTpl">📥 ' + t('Tải file Excel mẫu (chỗ ngồi hiện tại)', 'Download Excel template (current seating)') + '</button>' +
        '<label class="btn" style="cursor:pointer">📤 ' + t('Tải file lên thay link', 'Upload a file instead') + '<input type="file" id="faUp" accept=".xlsx" hidden></label></div>' +
      '<div id="faMsg" class="fa-st" style="display:none"></div>' +
      ((st.warnings && st.warnings.length) || un.length ? '<b>' + t('Cần xem lại trong file', 'Check in the file') + '</b><div class="fa-warn">' +
        un.map(function (r) { return '• ' + t('Không có ghế ', 'No seat ') + esc(r.num) + t(' ở tầng ', ' on floor ') + esc(r.floor) + t(' trên bản đồ', ' on the map') + ': ' + esc(r.name); }).concat(
        (st.warnings || []).map(function (w) { return '• ' + esc(w); })).join('<br>') + '</div>' : '') +
      '<div class="fa-help">' + t('<b>Cách lấy link:</b> mở file trên OneDrive → <b>Chia sẻ</b> → chọn <b>"Bất kỳ ai có liên kết"</b> (chỉ xem) → <b>Sao chép liên kết</b>, dán vào ô trên.<br>' +
        'File cần các cột: <b>Tầng · Số ghế · Họ tên</b> (thêm Dự án, Nhãn, Ghi chú nếu có). Số ghế phải trùng số ghế trên bản đồ. Ghế không có trong file = ghế trống.',
        '<b>How to get the link:</b> open the file on OneDrive → <b>Share</b> → <b>"Anyone with the link"</b> (view) → <b>Copy link</b>, paste it above.<br>' +
        'The file needs the columns <b>Floor · Seat · Name</b> (plus Project, Tags, Note if any). Seat numbers must match the map. A seat missing from the file is empty.') + '</div>' +
      '<div class="row2" style="justify-content:center;margin-top:10px"><button class="btn" onclick="closeModal()">' + t('Đóng', 'Close') + '</button></div></div>';
    var msg = function (m, err) { var e = document.getElementById('faMsg'); e.style.display = 'block'; e.innerHTML = err ? '<span class="fa-err">⚠️ ' + esc(m) + '</span>' : esc(m); };
    var done = async function (r) {
      if (r && r.error) return msg(r.error, true);
      msg(r && r.changed ? t('✅ Đã cập nhật: ', '✅ Updated: ') + (r.items ? r.items.length : 0) + t(' thay đổi', ' changes') : t('✅ Đã đọc, không có thay đổi', '✅ Read, nothing changed'));
      if (F.refresh) { F.v = F.v || ''; await F.refresh(); }
      setTimeout(openAdmin, 1200);
    };
    var go = async function (fn) { msg(t('Đang đọc file…', 'Reading the file…')); try { await done(await fn()); } catch (e) { msg(e.message, true); } };
    document.getElementById('faSave').onclick = function () { go(function () { return api('PUT', '/api/admin/roster', { link: document.getElementById('faLink').value }); }); };
    document.getElementById('faNow').onclick = function () { go(function () { return api('POST', '/api/admin/roster/refresh'); }); };
    document.getElementById('faUp').onchange = function (e) { var f = e.target.files[0]; if (f) go(function () { return api('POST', '/api/admin/roster/upload', f, true); }); };
    document.getElementById('faTpl').onclick = async function () {
      try {
        var seats = SEATS.filter(function (s) { return s.num; }).map(function (s) { return isGuest(s) ? { floor: s.floor, num: s.num, name: '', tags: [] } : s; }).map(function (s) {
          return { floor: s.floor, num: s.num, name: String(s.name || '').replace(/ \(\d+\)$/, ''), proj: s.proj, tags: s.tags, note: s.note };
        }).sort(function (a, b) { return a.floor < b.floor ? 1 : a.floor > b.floor ? -1 : (+a.num || 0) - (+b.num || 0); });
        var r = await api('POST', '/api/admin/roster/template', { seats: seats });
        var a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'so-do-cho-ngoi.xlsx'; a.click();
      } catch (e) { msg(e.message, true); }
    };
  }
})();
