/* 🔎 Seat finder: the search, with a lively "finding" scene. Loaded with finder.js on tim-cho.html / finder.html.
 *  1. Big search: name / seat number / project, no accents needed; character portraits; floor, online, new-colleague filters.
 *  2. Choosing someone plays a short scene: lift ride (doors, floor counter) when they sit on another floor → whole floor seen from
 *     above with a radar sweep → the camera flies to the seat while the way from the lift is drawn → a pin drops, a spotlight,
 *     the colleague waves. A card then offers "Walk me there", replay, search again.
 *  3. People online get a green ring; real (Vietnam) time drives day and night.
 * Uses the game's own globals (FLOORS, PEOPLE, NET, cam, ctx, drawChar, findPath, travelTo…). Any click, drag or key skips the scene. */
(function () {
  'use strict';
  var VI = document.documentElement.lang === 'vi';
  var t = function (vi, en) { return VI ? vi : en; };
  var nrm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim(); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ease = function (x) { x = Math.max(0, Math.min(1, x)); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var bounce = function (x) { x = Math.max(0, Math.min(1, x)); var n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
  var now = function () { return performance.now() / 1000; };
  var fl = function (id) { return FLOORS[id] ? FLOORS[id].name : id; };

  document.addEventListener('DOMContentLoaded', function () {
    if (typeof SEATS === 'undefined' || typeof render !== 'function') return;
    css(); ui(); hookRender(); realTime(); hookRide();
  });

  /* ---------------- real time (Vietnam, UTC+7) ---------------- */
  function vnHour() { var d = new Date(Date.now() + 7 * 3600e3); return d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600; }
  function realTime() {
    window.gameHour = vnHour;                 // the game's day / night lighting follows the real clock
    var line = document.querySelector('#hud .t2');
    if (line) { var c = document.createElement('span'); c.id = 'fsClock'; line.appendChild(c); }
    var tick = function () {
      var el = document.getElementById('fsClock'); if (!el) return;
      var h = vnHour(), hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
      el.textContent = ' · ' + (h >= 6 && h < 18 ? '☀️ ' : '🌙 ') + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    };
    tick(); setInterval(tick, 10000);
  }

  /* ---------------- look ---------------- */
  function css() {
    var s = document.createElement('style');
    s.textContent = [
      '#searchWrap{display:none!important}',
      '#fsBtn{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:10px;padding:11px 18px 11px 16px;border-radius:999px;border:2px solid #f0a23a;background:#fffaf2;box-shadow:0 6px 22px rgba(60,35,10,.25);font:600 15px "Be Vietnam Pro",system-ui;color:#4a3426;cursor:pointer;min-width:min(360px,70vw);transition:transform .15s,box-shadow .15s}',
      '#fsBtn:hover{transform:translateX(-50%) translateY(-1px);box-shadow:0 10px 26px rgba(60,35,10,.32)}',
      '#fsBtn .fsI{font-size:19px;animation:fsWig 3.2s ease-in-out infinite}#fsBtn kbd{margin-left:auto;font:600 12px system-ui;border:1px solid #d9c3a8;border-radius:6px;padding:1px 7px;color:#8a7462;background:#fff}',
      '@keyframes fsWig{0%,80%,100%{transform:rotate(0)}85%{transform:rotate(-14deg)}90%{transform:rotate(12deg)}95%{transform:rotate(-6deg)}}',
      '@media (max-width:1150px){#fsBtn{top:auto;bottom:18px;min-width:min(420px,88vw)}#help{display:none!important}}',
      '#fs{position:fixed;inset:0;z-index:60;display:none;align-items:flex-start;justify-content:center;background:rgba(28,18,10,.42);backdrop-filter:blur(3px)}',
      '#fs.on{display:flex;animation:fsFade .18s ease-out}@keyframes fsFade{from{opacity:0}to{opacity:1}}',
      '#fsCard{margin-top:9vh;width:min(660px,94vw);background:#fffaf3;border-radius:22px;box-shadow:0 24px 60px rgba(30,15,5,.45);overflow:hidden;animation:fsPop .22s cubic-bezier(.2,.9,.3,1.3);font-family:"Be Vietnam Pro",system-ui}',
      '@keyframes fsPop{from{transform:translateY(-14px) scale(.97);opacity:0}to{transform:none;opacity:1}}',
      '#fsTop{display:flex;align-items:center;gap:10px;padding:16px 18px 10px}#fsTop .fsI{font-size:22px}',
      '#fsIn{flex:1;border:none;outline:none;background:transparent;font:600 19px "Be Vietnam Pro",system-ui;color:#3b2a1e}#fsIn::placeholder{color:#b5a08c;font-weight:500}',
      '#fsX{border:none;background:#f1e6d8;border-radius:10px;padding:6px 10px;cursor:pointer;font:600 13px system-ui;color:#6d5b4c}',
      '#fsChips{display:flex;gap:7px;flex-wrap:wrap;padding:0 18px 12px;border-bottom:1px solid #eee0cf}',
      '.fsChip{border:1.5px solid #e3d2bd;background:#fff;border-radius:999px;padding:5px 12px;font:600 13px "Be Vietnam Pro",system-ui;color:#6d5b4c;cursor:pointer}.fsChip.on{background:#8a5a2b;border-color:#8a5a2b;color:#fff}',
      '#fsList{max-height:min(52vh,460px);overflow:auto;padding:6px 8px 8px}',
      '.fsH{font:700 12px "Be Vietnam Pro",system-ui;letter-spacing:.06em;text-transform:uppercase;color:#a0866e;padding:10px 12px 4px}',
      '.fsR{display:flex;align-items:center;gap:12px;padding:8px 10px;border-radius:14px;cursor:pointer;transition:background .1s}.fsR.sel,.fsR:hover{background:#fbecd8}',
      '.fsR canvas,.fsCardP canvas{width:52px;height:52px;border-radius:14px;background:linear-gradient(160deg,#fdf0de,#f1dcc2);flex:none}',
      '.fsN{font:700 15.5px "Be Vietnam Pro",system-ui;color:#3b2a1e}.fsN mark{background:#ffe08a;color:inherit;border-radius:4px;padding:0 1px}',
      '.fsS{font:500 13px "Be Vietnam Pro",system-ui;color:#8a7462;margin-top:2px}.fsS b{color:#5d4330}',
      '.fsGo{margin-left:auto;font:700 13px "Be Vietnam Pro",system-ui;color:#c0641c;opacity:0;transition:opacity .1s}.fsR.sel .fsGo,.fsR:hover .fsGo{opacity:1}',
      '.fsOn{display:inline-block;width:8px;height:8px;border-radius:50%;background:#2fbf5b;box-shadow:0 0 0 3px rgba(47,191,91,.22);margin-left:6px;vertical-align:middle}',
      '.fsTag{display:inline-block;font:700 11px system-ui;border-radius:6px;padding:1px 6px;margin-left:6px;background:#e3f2fd;color:#1565c0;vertical-align:middle}',
      '#fsFoot{display:flex;justify-content:space-between;gap:10px;padding:9px 18px;border-top:1px solid #eee0cf;font:500 12px "Be Vietnam Pro",system-ui;color:#a0866e}',
      '.fsEmpty{padding:26px 16px;text-align:center;color:#8a7462;font:500 14px "Be Vietnam Pro",system-ui}.fsEmpty b{color:#3b2a1e}',
      '#fsRadar{position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:55;display:none;align-items:center;gap:10px;padding:10px 18px 10px 12px;border-radius:999px;background:rgba(25,18,12,.88);color:#fff;font:600 14.5px "Be Vietnam Pro",system-ui;box-shadow:0 8px 24px rgba(0,0,0,.3)}',
      '#fsRadar .rd{width:26px;height:26px;border-radius:50%;border:2px solid #4cd97b;position:relative;overflow:hidden}',
      '#fsRadar .rd:after{content:"";position:absolute;inset:0;background:conic-gradient(from 0deg,rgba(76,217,123,.85),rgba(76,217,123,0) 30%);animation:fsSpin 1s linear infinite}',
      '@keyframes fsSpin{to{transform:rotate(360deg)}}',
      /* 🛗 the lift, seen from inside the car: walls, ceiling lights, floor indicator, button panel, steel doors.
         The doorway is a hole: while the doors are open you see the real map of the floor behind them. */
      '#fsLift{position:fixed;inset:0;z-index:58;display:none;pointer-events:auto;cursor:pointer;--dw:min(46vw,400px);--dh:min(60vh,520px);opacity:0;transition:opacity .45s,transform .55s cubic-bezier(.3,.7,.3,1);transform:scale(1.08);transform-origin:50% 55%}',
      '#fsLift.in{opacity:1;transform:none}#fsLift.out{opacity:0;transform:scale(1.4);transition:opacity .5s .1s,transform .6s cubic-bezier(.5,0,.7,.4)}',
      '#fsLift .cab{position:absolute;inset:0;display:grid;grid-template-columns:1fr var(--dw) 1fr;grid-template-rows:minmax(96px,1fr) var(--dh) minmax(64px,.7fr)}',
      '#fsLift.ride .cab{animation:fsHum .13s linear infinite}#fsLift.stop .cab{animation:fsStop .45s ease-out}',
      '@keyframes fsHum{0%,100%{transform:translateY(0)}50%{transform:translateY(.7px)}}@keyframes fsStop{0%{transform:translateY(0)}35%{transform:translateY(5px)}70%{transform:translateY(-2px)}100%{transform:none}}',
      '#fsLift .ceil{grid-column:1/4;position:relative;background:radial-gradient(60px 26px at 22% 30%,#fff6dc,rgba(255,240,200,0) 70%),radial-gradient(60px 26px at 50% 30%,#fff6dc,rgba(255,240,200,0) 70%),radial-gradient(60px 26px at 78% 30%,#fff6dc,rgba(255,240,200,0) 70%),linear-gradient(#3a3d42,#5c6168 70%,#7d848c)}',
      '#fsLift .ceil::after{content:"";position:absolute;left:0;right:0;bottom:0;height:10px;background:linear-gradient(#9aa1a9,#6e757d)}',
      '#fsLift .ind{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;align-items:center;gap:12px;background:linear-gradient(#0d0d0f,#1c1c20);border:2px solid #2c2f34;border-radius:10px;padding:6px 16px;box-shadow:inset 0 0 12px rgba(0,0,0,.9),0 2px 0 rgba(255,255,255,.15)}',
      '#fsLift .arr{width:0;height:0;border-left:11px solid transparent;border-right:11px solid transparent;border-bottom:16px solid #ffb02e;filter:drop-shadow(0 0 6px rgba(255,160,40,.9));opacity:.25}',
      '#fsLift .arr.dn{border-bottom:0;border-top:16px solid #ffb02e}#fsLift.ride .arr{opacity:1;animation:fsBlink .7s steps(2) infinite}#fsLift.arrive .arr{opacity:1;animation:fsBlink .3s steps(2) 3}',
      '@keyframes fsBlink{50%{opacity:.3}}',
      '#fsLift .num{position:relative;font:700 40px/1 "Courier New",monospace;color:#ffb02e;text-shadow:0 0 10px rgba(255,160,40,.85);min-width:74px;text-align:center;letter-spacing:2px}',
      '#fsLift .num::before{content:"88";position:absolute;inset:0;color:rgba(255,176,46,.07);text-shadow:none}',
      '#fsLift .lbl{font:600 11px "Be Vietnam Pro",system-ui;color:#c9b08a;max-width:150px;line-height:1.25;text-align:left}',
      '#fsLift .wall{position:relative;background:repeating-linear-gradient(90deg,rgba(255,255,255,.045) 0 1px,transparent 1px 3px),linear-gradient(90deg,#5f666e,#a9b1b9 55%,#8f979f 80%,#6a7179)}',
      '#fsLift .wall.r{background:repeating-linear-gradient(90deg,rgba(255,255,255,.045) 0 1px,transparent 1px 3px),linear-gradient(270deg,#5f666e,#a9b1b9 55%,#8f979f 80%,#6a7179)}',
      '#fsLift .wall::before{content:"";position:absolute;left:0;right:0;top:0;bottom:0;background:linear-gradient(rgba(255,250,235,.18),rgba(0,0,0,.18))}',
      '#fsLift .rail{position:absolute;top:58%;height:12px;border-radius:6px;background:linear-gradient(#f4f6f8,#9da4ab 55%,#e3e7ea);box-shadow:0 5px 8px rgba(0,0,0,.35)}#fsLift .wall.l .rail{left:-6px;right:18%}#fsLift .wall.r .rail{right:-6px;left:48%}',
      '#fsLift .cop{position:absolute;left:12%;top:8%;width:min(74px,30%);bottom:8%;max-height:calc(var(--dh) * .84);border-radius:8px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.07) 0 1px,transparent 1px 3px),linear-gradient(90deg,#b8bfc6,#e1e5e9 50%,#aeb5bc);box-shadow:0 3px 10px rgba(0,0,0,.35),inset 0 0 0 1px rgba(0,0,0,.25);display:flex;flex-direction:column;align-items:center;gap:7px;padding:10px 0;box-sizing:border-box;overflow:hidden}',
      '#fsLift .cop .plate{font:700 7.5px/1.3 system-ui;color:#4b5258;text-align:center;letter-spacing:.04em;margin-bottom:2px}',
      '#fsLift .cop b{width:30px;height:30px;flex:none;border-radius:50%;display:grid;place-items:center;font:700 11px system-ui;color:#3b4046;background:radial-gradient(circle at 40% 35%,#fdfdfd,#c7ccd1 70%);box-shadow:inset 0 0 0 2px #8b9299,0 1px 2px rgba(0,0,0,.4);transition:color .2s,box-shadow .2s}',
      '#fsLift .cop b.on{color:#ff9e1f;box-shadow:inset 0 0 0 2px #ffae3d,0 0 10px rgba(255,160,40,.9),0 1px 2px rgba(0,0,0,.4)}#fsLift .cop b.press{transform:scale(.92)}',
      '#fsLift .cop i{font-style:normal;font:700 10px system-ui;color:#5b6167}',
      '#fsLift .door{position:relative;overflow:hidden;box-shadow:0 0 0 9px #737a82,0 0 0 11px #4d535a,0 0 30px 11px rgba(0,0,0,.35)}',
      '#fsLift .lf,#fsLift .rf{position:absolute;top:0;bottom:0;width:50%;transition:transform .9s cubic-bezier(.55,.05,.35,1);background:linear-gradient(115deg,rgba(255,255,255,0) 30%,rgba(255,255,255,.28) 42%,rgba(255,255,255,0) 54%),repeating-linear-gradient(90deg,rgba(255,255,255,.06) 0 1px,transparent 1px 2px),linear-gradient(90deg,#8c949c,#cfd5da 50%,#9ea6ae)}',
      '#fsLift .lf{left:0;transform:translateX(-100%);box-shadow:inset -2px 0 0 #3c4248}#fsLift .rf{right:0;transform:translateX(100%);box-shadow:inset 2px 0 0 #3c4248}',
      '#fsLift.shut .lf,#fsLift.shut .rf{transform:none}',
      '#fsLift .flr{grid-column:1/4;position:relative;background:radial-gradient(circle at 20% 40%,rgba(255,255,255,.12) 0 1px,transparent 2px) 0 0/9px 11px,radial-gradient(circle at 70% 60%,rgba(255,255,255,.08) 0 1px,transparent 2px) 0 0/13px 7px,linear-gradient(#2c2e31,#17181a)}',
      '#fsLift .sill{position:absolute;top:0;left:50%;transform:translateX(-50%);width:calc(var(--dw) + 22px);height:16px;background:repeating-linear-gradient(90deg,#b9bfc5 0 3px,#7b8188 3px 5px)}',
      '#fsLift .cap{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);font:600 13px "Be Vietnam Pro",system-ui;color:#d9cdb9;white-space:nowrap;opacity:.85}',
      '#fsLift .vig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 45%,rgba(0,0,0,.45))}',
      '@media (max-width:700px){#fsLift{--dw:56vw;--dh:52vh}#fsLift .cop{left:10%;width:42px}#fsLift .cop b{width:24px;height:24px;font-size:9.5px}#fsLift .num{font-size:30px;min-width:56px}#fsLift .lbl{display:none}}',
      '#fsRes{position:fixed;left:50%;bottom:18px;transform:translateX(-50%) translateY(140%);z-index:40;width:min(560px,94vw);background:#fffaf3;border-radius:20px;box-shadow:0 18px 50px rgba(30,15,5,.4);padding:14px 16px;transition:transform .35s cubic-bezier(.2,.9,.3,1.2);font-family:"Be Vietnam Pro",system-ui}',
      '#fsRes{pointer-events:none;visibility:hidden}#fsRes.on{transform:translateX(-50%);pointer-events:auto;visibility:visible}',
      '.fsCardP{display:flex;gap:14px;align-items:center}.fsCardP canvas{width:64px;height:64px}',
      '#fsRes h3{margin:0;font:800 19px "Be Vietnam Pro",system-ui;color:#3b2a1e}#fsRes .meta{font:500 13.5px "Be Vietnam Pro",system-ui;color:#6d5b4c;margin-top:3px;line-height:1.5}#fsRes .meta b{color:#3b2a1e}',
      '#fsRes .st{display:inline-flex;align-items:center;gap:6px;margin-top:6px;font:600 12.5px "Be Vietnam Pro",system-ui;border-radius:999px;padding:3px 10px;background:#f1e6d8;color:#6d5b4c}#fsRes .st.on{background:#e3f7e8;color:#1e7b3a}',
      '#fsRes .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#fsRes .x{position:absolute;right:10px;top:8px;border:none;background:none;font-size:20px;color:#a0866e;cursor:pointer}',
      '@media (max-width:1150px){#fsRes{bottom:78px}}@media (pointer:coarse){#fsBtn kbd{display:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ---------------- portraits: the colleague's own character ---------------- */
  function lookOf(s) { try { return s.look || defaultLook(s.name); } catch (e) { return null; } }
  function portrait(s, px) {
    var c = document.createElement('canvas'), r = Math.min(window.devicePixelRatio || 1, 2);
    c.width = c.height = px * r;
    try {
      var g = c.getContext('2d'), k = px / 52 * r * 2.35;
      g.setTransform(k, 0, 0, k, 0, 0);
      drawChar(g, 52 / 2.35 / 2, 52 / 2.35 * 0.93, lookOf(s), [0, 1], 0, false, 1, s.remoteEq);
    } catch (e) {}
    return c;
  }

  /* ---------------- who is online ---------------- */
  function liveOf(s) {
    if (typeof NET === 'undefined' || !s || !s.name) return null;
    for (var k in NET) { var o = NET[k]; if (o.seat && nrm(o.seat) === nrm(s.name)) return o; }
    return null;
  }

  /* ---------------- search ---------------- */
  var filt = 'all', sel = 0, rows = [];
  function ui() {
    var b = document.createElement('button'); b.id = 'fsBtn';
    b.innerHTML = '<span class="fsI">🔎</span><span>' + t('Tìm chỗ ngồi của đồng nghiệp…', 'Find where a colleague sits…') + '</span><kbd>/</kbd>';
    b.onclick = openSearch; document.body.appendChild(b);
    var o = document.createElement('div'); o.id = 'fs';
    o.innerHTML = '<div id="fsCard"><div id="fsTop"><span class="fsI">🔎</span><input id="fsIn" autocomplete="off" placeholder="' +
      t('Gõ tên, số ghế hoặc dự án… (không cần dấu)', 'Type a name, seat number or project…') + '"><button id="fsX">Esc</button></div>' +
      '<div id="fsChips"></div><div id="fsList"></div><div id="fsFoot"><span>↑↓ ' + t('chọn', 'choose') + ' · Enter ' + t('tìm', 'find') + ' · Esc ' + t('đóng', 'close') +
      '</span><span id="fsCount"></span></div></div>';
    document.body.appendChild(o);
    o.addEventListener('mousedown', function (e) { if (e.target === o) closeSearch(); });
    document.getElementById('fsX').onclick = closeSearch;
    var inp = document.getElementById('fsIn');
    inp.addEventListener('input', function () { sel = 0; list(); });
    inp.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') closeSearch();
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(rows.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); mark(); }
      else if (e.key === 'Enter' && rows[sel]) { pick(rows[sel]); }
    });
    var r = document.createElement('div'); r.id = 'fsRadar'; document.body.appendChild(r);
    var l = document.createElement('div'); l.id = 'fsLift';
    l.innerHTML = '<div class="cab"><div class="ceil"><div class="ind"><div class="arr" id="fsArr"></div><div class="num" id="fsNum">1</div><div class="lbl" id="fsLbl"></div></div></div>' +
      '<div class="wall l"><div class="rail"></div></div><div class="door"><div class="lf"></div><div class="rf"></div></div>' +
      '<div class="wall r"><div class="cop" id="fsCop"></div><div class="rail"></div></div>' +
      '<div class="flr"><div class="sill"></div><div class="cap" id="fsCap"></div></div></div><div class="vig"></div>';
    document.body.appendChild(l);
    var c = document.createElement('div'); c.id = 'fsRes'; document.body.appendChild(c);
    addEventListener('keydown', function (e) {
      var tg = e.target && e.target.tagName;
      if (tg === 'INPUT' || tg === 'TEXTAREA') return;
      if ((e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey)) || e.key === 'f' || e.key === 'F') && started && !MODAL && (typeof DLG === 'undefined' || !DLG)) { e.preventDefault(); openSearch(); }
      else if (e.key === 'Escape' && H) endHunt(true);
    }, true);
    // the old search box and clicking a person both lead here
    var si0 = window.showInfo;
    window.showInfo = function (s) {
      var A = window.FINDER || {};
      if (s && A.picking && A.pick) { A.pick(s); return; }                                   // admin: choosing the new seat
      if (s && s.num && s.name && !/^Guest \d*$/.test(s.name)) focusCard(s);
      else if (s && s.num && A.admin && A.edit) A.edit(s);                                     // admin: an empty seat → put someone there
      else if (si0) si0.apply(this, arguments);
    };
  }
  function openSearch() {
    if (typeof started !== 'undefined' && !started) return;
    endHunt(true);
    document.getElementById('fs').classList.add('on');
    var inp = document.getElementById('fsIn'); inp.value = ''; sel = 0; chips(); list();
    setTimeout(function () { inp.focus(); }, 30);
  }
  function closeSearch() { document.getElementById('fs').classList.remove('on'); }
  function chips() {
    var floors = FLOOR_ORDER.filter(function (f) { return PEOPLE.some(function (p) { return p.floor === f; }); });
    var C = [['all', t('Tất cả', 'Everyone')]].concat(floors.map(function (f) { return ['f:' + f, fl(f)]; }), [['on', '🟢 ' + t('Đang online', 'Online')], ['new', '🆕 ' + t('Người mới', 'New')]]);
    var el = document.getElementById('fsChips');
    el.innerHTML = C.map(function (c) { return '<button class="fsChip' + (filt === c[0] ? ' on' : '') + '" data-f="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join('');
    el.querySelectorAll('.fsChip').forEach(function (b) { b.onclick = function () { filt = b.dataset.f; sel = 0; chips(); list(); document.getElementById('fsIn').focus(); }; });
  }
  function match(p, toks) {
    var hay = nrm(p.name) + ' | ' + nrm(p.proj) + ' | ' + nrm(p.group) + ' | ' + nrm(fl(p.floor));
    for (var i = 0; i < toks.length; i++) { var k = toks[i]; if (/^\d+$/.test(k) ? String(p.num) !== k && hay.indexOf(k) < 0 : hay.indexOf(k) < 0) return -1; }
    var n = nrm(p.name), q = toks.join(' ');
    return toks.length && String(p.num) === q ? 0 : n.indexOf(q) === 0 ? 1 : (' ' + n).indexOf(' ' + toks[0]) >= 0 ? 2 : 3;
  }
  function list() {
    var q = nrm(document.getElementById('fsIn').value), toks = q ? q.split(' ') : [];
    var pool = PEOPLE.filter(function (p) {
      if (!p.num || /^Guest \d*$/.test(p.name)) return false;
      if (filt.indexOf('f:') === 0) return p.floor === filt.slice(2);
      if (filt === 'on') return !!liveOf(p);
      if (filt === 'new') return (p.tags || []).indexOf('n') >= 0;
      return true;
    });
    var box = document.getElementById('fsList'), html = '';
    if (!toks.length && filt === 'all') {
      var online = pool.filter(liveOf), fresh = pool.filter(function (p) { return (p.tags || []).indexOf('n') >= 0; });
      rows = online.concat(fresh.filter(function (p) { return online.indexOf(p) < 0; })).slice(0, 30);
      if (online.length) html += '<div class="fsH">🟢 ' + t('Đang online', 'Online now') + '</div>' + online.slice(0, 15).map(row).join('');
      var fr = fresh.filter(function (p) { return online.indexOf(p) < 0; }).slice(0, 15);
      if (fr.length) html += '<div class="fsH">🆕 ' + t('Đồng nghiệp mới', 'New colleagues') + '</div>' + fr.map(row).join('');
      if (!html) html = '<div class="fsEmpty">' + t('Gõ tên người bạn muốn tìm, ví dụ <b>Hùng</b>, số ghế <b>31</b> hoặc dự án <b>MVR</b>.', 'Type the name you are looking for, e.g. <b>Hung</b>, seat <b>31</b> or project <b>MVR</b>.') + '</div>';
    } else {
      rows = pool.map(function (p) { return [match(p, toks), p]; }).filter(function (x) { return x[0] >= 0; })
        .sort(function (a, b) { return a[0] - b[0] || a[1].name.localeCompare(b[1].name); }).map(function (x) { return x[1]; }).slice(0, 60);
      html = rows.length ? rows.map(row).join('') : '<div class="fsEmpty">😕 ' + t('Không tìm thấy', 'Nobody matches') + ' “<b>' + esc(document.getElementById('fsIn').value) + '</b>”.<br>' +
        t('Thử gõ một phần tên (không dấu cũng được), hoặc số ghế.', 'Try part of the name, or a seat number.') + '</div>';
    }
    box.innerHTML = html;
    document.getElementById('fsCount').textContent = (toks.length || filt !== 'all' ? rows.length + ' / ' : '') + pool.length + t(' người', ' people');
    box.querySelectorAll('.fsR').forEach(function (el, i) {
      var p = rows[i]; el.querySelector('.fsAv').appendChild(portrait(p, 52));
      el.onmouseenter = function () { sel = i; mark(); };
      el.onclick = function () { pick(p); };
    });
    mark();
    function row(p) {
      var name = esc(p.name);
      if (toks.length) {   // highlight what was typed (accent-insensitive)
        var n = nrm(p.name), k = toks[0], i = n.indexOf(k);
        if (i >= 0 && n.length === p.name.length) name = esc(p.name.slice(0, i)) + '<mark>' + esc(p.name.slice(i, i + k.length)) + '</mark>' + esc(p.name.slice(i + k.length));
      }
      var tg = (p.tags || []).indexOf('n') >= 0 ? '<span class="fsTag">' + t('Mới', 'New') + '</span>' : '';
      return '<div class="fsR"><span class="fsAv"></span><div><div class="fsN">' + name + (liveOf(p) ? '<span class="fsOn"></span>' : '') + tg + '</div>' +
        '<div class="fsS"><b>' + esc(fl(p.floor)) + '</b> · ' + t('Ghế', 'Seat') + ' <b>' + esc(p.num) + '</b>' + (p.proj ? ' · ' + esc(p.proj) : '') + '</div></div>' +
        '<span class="fsGo">' + t('Tìm', 'Find') + ' ➜</span></div>';
    }
  }
  function mark() {
    var els = document.querySelectorAll('#fsList .fsR');
    els.forEach(function (e, i) { e.classList.toggle('sel', i === sel); });
    if (els[sel]) els[sel].scrollIntoView({ block: 'nearest' });
  }
  function pick(p) { closeSearch(); hunt(p); }

  /* ---------------- the finding scene ---------------- */
  var H = null;   // { s, phase, t0, path, route, from }
  function radar(on, html) { var r = document.getElementById('fsRadar'); r.style.display = on ? 'flex' : 'none'; if (html) r.innerHTML = '<span class="rd"></span><span>' + html + '</span>'; }
  function hunt(s) {
    endHunt(true);
    hideRes();
    H = { s: s, phase: 'start', t0: now(), conf: [] };
    radar(true, t('Đang tìm ', 'Looking for ') + '<b>' + esc(short(s.name) || s.name) + '</b>…');
    try { highlight = { s: s, until: T + 1e6 }; } catch (e) {}
    if (s.floor !== FL.id) liftTo(s.floor, function () { overview(); });
    else setTimeout(overview, 350);
  }
  function liftTo(f, then) {
    H.phase = 'lift';
    lift(FL.id, f, function () { try { switchFloor(f); } catch (e) { console.error(e); } }, function () { if (H) then(); });
  }
  /* 🛗 a lift ride that feels real (owner, 12/2026: "hoạt cảnh thang máy chưa đẹp, làm thật hơn"), from inside the car:
     you step in (the doorway shows the floor you are on), the floor button lights, the doors close, the car hums and the
     indicator counts every floor of the building on the way (speeding up, then slowing down), a small bump, "ding", the doors
     open on the new floor (the real map behind them) and you step out. Tap / click / any key = hurry up.
     Used by 🔎 search and by the game's own lift (walk me there, the lift panel). */
  var BUILDING = ['B1', '1', '2', '3', '3A', '5', '6', '7', '8'];      // the floors the indicator passes (no 4: 3A)
  var LBUSY = false;
  function lift(from, to, change, done) {
    var L = document.getElementById('fsLift');
    if (!L) { change(); done(); return; }
    LBUSY = true;
    var i0 = BUILDING.indexOf(from), i1 = BUILDING.indexOf(to), seq = [];
    if (i0 < 0 || i1 < 0) seq = [from, to];
    else for (var i = i0; i !== i1; i += (i1 > i0 ? 1 : -1)) seq.push(BUILDING[i]);
    if (i0 >= 0 && i1 >= 0) seq.push(to);
    var up = i1 > i0, num = document.getElementById('fsNum'), arr = document.getElementById('fsArr');
    num.textContent = from; arr.className = 'arr' + (up ? '' : ' dn');
    document.getElementById('fsLbl').innerHTML = (up ? t('Đi lên', 'Going up') : t('Đi xuống', 'Going down')) + '<br>' + esc(fl(to));
    document.getElementById('fsCap').textContent = t('Thang máy · ', 'Lift · ') + fl(from) + ' → ' + fl(to);
    var order = (typeof FLOOR_ORDER !== 'undefined' ? FLOOR_ORDER : ['8', '3A', '1', 'B1']);
    document.getElementById('fsCop').innerHTML = '<div class="plate">HAREC<br>1000 kg · 13</div>' +
      order.map(function (f) { return '<b data-f="' + esc(f) + '">' + esc(f) + '</b>'; }).join('') + '<i>◀▶</i><i>▶◀</i>';
    var btn = document.querySelector('#fsCop b[data-f="' + to + '"]');
    // a timeline; hurrying up makes every step after it short
    var k = 1, steps = [], at = 0, gone = false;
    var add = function (ms, fn) { steps.push([ms, fn]); };
    var run = function () {
      if (!steps.length) return;
      var st = steps.shift();
      setTimeout(function () { if (gone) return; try { st[1](); } catch (e) { console.error(e); } run(); }, st[0] * k);
    };
    var hurry = function (e) { if (e) { e.preventDefault(); e.stopPropagation(); } k = 0.18; };
    L.onpointerdown = hurry;
    var key = function (e) { if (LBUSY) hurry(); };
    addEventListener('keydown', key, true);
    L.className = ''; L.style.display = 'block';
    add(30, function () { L.classList.add('in'); });                                   // step in
    add(520, function () { if (btn) { btn.classList.add('on', 'press'); click(); setTimeout(function () { btn.classList.remove('press'); }, 160); } });
    add(320, function () { L.classList.add('shut'); whoosh(); });                     // doors close
    add(900, function () { change(); L.classList.add('ride'); hum(true); });           // behind closed doors: the new floor
    var n = seq.length - 1, total = Math.max(900, Math.min(3200, n * 420));
    for (var j = 1; j <= n; j++) (function (j) {
      var x = j / n, w = 0.6 + 0.9 * Math.pow(Math.abs(x - 0.5) * 2, 2);              // slower at both ends
      add(total / n * w / 1.0, function () { num.textContent = seq[j]; });
    })(j);
    add(260, function () { L.classList.remove('ride'); L.classList.add('stop'); hum(false); });
    add(380, function () { L.classList.add('arrive'); ding(); });
    add(420, function () { L.classList.remove('shut'); whoosh(); });                  // doors open on the new floor
    add(950, function () { L.classList.add('out'); });                                 // step out
    add(560, function () {
      gone = true; L.style.display = 'none'; L.className = ''; L.onpointerdown = null; removeEventListener('keydown', key, true);
      if (btn) btn.classList.remove('on'); LBUSY = false; done();
    });
    run();
  }
  window.FINDER_LIFT = lift;
  // the game's own lift (walk me there, the lift panel): same ride. The car to the basement keeps its own screen.
  function hookRide() {
    if (typeof ride !== 'function' || ride.fsLift) return;
    var r0 = ride;
    window.ride = function (floor, then, spawnPt, text) {
      if (text || riding || floor === FL.id) return r0.apply(this, arguments);
      riding = true; try { standUp(); } catch (e) {} player.path = null; rideStart = performance.now();
      lift(FL.id, floor, function () {
        try { switchFloor(floor, spawnPt); } catch (e) { console.error(e); }
        try { econRide(); } catch (e) {}
      }, function () { riding = false; rideStart = 0; if (then) { try { then(); } catch (e) { console.error(e); } } });
    };
    window.ride.fsLift = 1;
  }
  var AC = function () { var A = window.AudioContext || window.webkitAudioContext; return A ? (ding.a || (ding.a = new A())) : null; };
  function click() {
    try { var a = AC(); if (!a) return; var o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.value = 2400;
      g.gain.setValueAtTime(0.05, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.05); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.06); } catch (e) {}
  }
  function whoosh() {      // the doors: soft filtered noise
    try { var a = AC(); if (!a) return; var len = a.sampleRate * 0.9, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
      var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0.05;
      src.buffer = b; src.connect(f); f.connect(g); g.connect(a.destination); src.start(); } catch (e) {}
  }
  function hum(on) {       // the motor while the car moves
    try { var a = AC(); if (!a) return;
      if (on) { var o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.value = 62; var f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
        g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.035, a.currentTime + 0.5); o.connect(f); f.connect(g); g.connect(a.destination); o.start(); hum.n = [o, g]; }
      else if (hum.n) { var n = hum.n; hum.n = null; n[1].gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.35); n[0].stop(a.currentTime + 0.4); }
    } catch (e) {}
  }
  function ding() {
    try {
      var a = AC(); if (!a) return;
      [[1318, 0], [1046, 0.16]].forEach(function (n) { var o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, a.currentTime + n[1]); g.gain.exponentialRampToValueAtTime(0.18, a.currentTime + n[1] + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + n[1] + 0.6);
        o.connect(g); g.connect(a.destination); o.start(a.currentTime + n[1]); o.stop(a.currentTime + n[1] + 0.65); });
    } catch (e) {}
  }
  function overview() {
    if (!H) return;
    var s = H.s, F = FL;
    cam.follow = false; cam.pan = false;
    H.from = { x: cam.x, y: cam.y, z: cam.z };
    H.over = { x: F.x0 + F.w / 2, y: F.y0 + F.h / 2, z: Math.max(0.6, Math.min(VW / (F.w * 1.08), (VH - 60) / (F.h * 1.08))) };
    H.to = { x: s.x, y: s.y - 4, z: (window.finderPhone && window.finderPhone()) ? Math.max(2.8, Math.min(3.4, cam.z)) : Math.max(5.2, Math.min(6.2, cam.z)) };   // phones stop further out
    var st = standPt(s), p = null;
    try { p = findPath(player.x, player.y, st[0], st[1], FL); } catch (e) {}
    H.route = p && p.length ? [[player.x, player.y]].concat(p) : [[player.x, player.y], st];
    H.len = 0; for (var i = 1; i < H.route.length; i++) H.len += Math.hypot(H.route[i][0] - H.route[i - 1][0], H.route[i][1] - H.route[i - 1][1]);
    H.phase = 'over'; H.t0 = now();
    radar(true, t('Quét ', 'Scanning ') + '<b>' + esc(fl(s.floor)) + '</b>…');
  }
  function found() {
    if (!H) return;
    H.phase = 'found'; H.t0 = now(); radar(false);
    cam.x = H.to.x; cam.y = H.to.y; cam.z = H.to.z;
    for (var i = 0; i < 26; i++) H.conf.push({ a: Math.random() * 6.28, v: 90 + Math.random() * 140, c: ['#ff5a3c', '#f5b014', '#2fbf5b', '#3a8ee6', '#c45ad8'][i % 5], r: Math.random() * 6.28 });
    ding(); showRes(H.s, true);
  }
  function skip() { if (!H) return; if (H.phase === 'over' || H.phase === 'zoom') found(); }
  function endHunt(quiet) {
    if (!H) return;
    var s = H.s; H = null; radar(false);
    try { if (highlight && highlight.s === s) highlight = null; } catch (e) {}
    if (!quiet) { cam.follow = true; }
  }
  // the user takes over: drag, wheel or keys end the camera flight
  ['pointerdown', 'wheel'].forEach(function (ev) { addEventListener(ev, function (e) { if (H && e.target && e.target.id === 'cv') skip(); }, true); });
  addEventListener('keydown', function (e) { if (H && /^(arrow|[wasd]$)/i.test(e.key)) { if (H.phase !== 'found') skip(); cam.follow = true; } }, true);

  /* camera + drawing, every frame, on top of the game */
  function hookRender() {
    var r0 = render;
    window.render = function () {
      if (H && (H.phase === 'over' || H.phase === 'zoom')) fly();
      r0.apply(this, arguments);
      try { overlay(); } catch (e) { console.error(e); }
    };
  }
  function fly() {
    var k = now() - H.t0;
    if (H.phase === 'over') {
      var a = ease(k / 0.8);
      cam.x = H.from.x + (H.over.x - H.from.x) * a; cam.y = H.from.y + (H.over.y - H.from.y) * a; cam.z = H.from.z + (H.over.z - H.from.z) * a;
      if (k > 1.9) { H.phase = 'zoom'; H.t0 = now(); radar(true, '📍 ' + t('Thấy rồi! ', 'Found! ') + '<b>' + esc(fl(H.s.floor)) + ' · ' + t('ghế ', 'seat ') + esc(H.s.num) + '</b>'); }
    } else {
      var b = ease(k / 1.6), zl = Math.log(H.over.z) + (Math.log(H.to.z) - Math.log(H.over.z)) * b;
      cam.x = H.over.x + (H.to.x - H.over.x) * b; cam.y = H.over.y + (H.to.y - H.over.y) * b; cam.z = Math.exp(zl);
      if (k > 1.75) found();
    }
  }
  var S = function (x, y) { return [(x - cam.x) * cam.z + VW / 2, (y - cam.y) * cam.z + VH / 2]; };
  function overlay() {
    if (!started) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    onlineRings();
    if (!H || H.phase === 'lift' || H.phase === 'start' || H.s.floor !== FL.id) return;
    var s = H.s, k = now() - H.t0, p = S(s.x, s.y), z = cam.z;
    if (H.phase === 'over') {
      // dim the floor, radar sweep over it, every colleague a blip, the one we look for glows
      ctx.fillStyle = 'rgba(8,20,14,' + (0.45 * Math.min(1, k / 0.5)) + ')'; ctx.fillRect(0, 0, VW, VH);
      var R = Math.max(VW, VH) * 0.75, ang = k * 4.2, c = S(H.over.x, H.over.y);
      var g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], R);
      ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(ang);
      var cg = ctx.createLinearGradient(0, 0, R, 0); cg.addColorStop(0, 'rgba(76,217,123,.35)'); cg.addColorStop(1, 'rgba(76,217,123,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, -0.5, 0); ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.strokeStyle = 'rgba(76,217,123,.25)'; ctx.lineWidth = 1;
      for (var i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(c[0], c[1], R * i / 4.5, 0, 7); ctx.stroke(); }
      PEOPLE.forEach(function (q) { if (q.floor !== FL.id || q === s) return; var b = S(q.x, q.y);
        var seen = ((Math.atan2(b[1] - c[1], b[0] - c[0]) - ang) % 6.283 + 6.283) % 6.283; var al = Math.max(0.15, 1 - seen / 2.2);
        ctx.fillStyle = 'rgba(140,255,180,' + (al * 0.8) + ')'; ctx.beginPath(); ctx.arc(b[0], b[1], 2.2, 0, 7); ctx.fill(); });
      if (k > 0.9) { var pu = (k * 1.6) % 1; ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,90,60,' + (1 - pu) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p[0], p[1], 6 + pu * 40, 0, 7); ctx.stroke(); }
      return;
    }
    // route from the lift, drawn as the camera flies in, then marching
    var grow = H.phase === 'zoom' ? ease(k / 1.6) : 1;
    route(grow);
    if (H.phase === 'zoom') {
      var pz = (k * 1.4) % 1; ctx.strokeStyle = 'rgba(255,90,60,' + (1 - pz) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p[0], p[1] - 6 * z, 8 + pz * 60, 0, 7); ctx.stroke();
      return;
    }
    // found: spotlight, pin drop, rings, confetti, a wave
    var sp = k < 0.35 ? k / 0.35 : k < 3.2 ? 1 : Math.max(0, 1 - (k - 3.2) / 0.8);
    if (sp > 0) {
      var hole = 30 * z;
      var gr = ctx.createRadialGradient(p[0], p[1] - 8 * z, hole * 0.55, p[0], p[1] - 8 * z, hole * 1.6);
      gr.addColorStop(0, 'rgba(10,6,2,0)'); gr.addColorStop(1, 'rgba(10,6,2,' + (0.58 * sp) + ')');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, VH);
    }
    for (var j = 0; j < 2; j++) { var q = ((k * 0.9) + j / 2) % 1; ctx.strokeStyle = 'rgba(255,90,60,' + (0.8 * (1 - q)) + ')'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(p[0], p[1] + 2 * z, (5 + q * 16) * z, (2.2 + q * 7) * z, 0, 0, 7); ctx.stroke(); }
    // pin
    var drop = bounce(Math.min(1, k / 0.9)), py = p[1] - 30 * z - (1 - drop) * 160 + Math.sin(k * 3) * 3 * (k > 0.9 ? 1 : 0);
    ctx.save(); ctx.translate(p[0], py);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0, 30 * z - (py - (p[1] - 30 * z)) * 0 + 0, 6, 2, 0, 0, 7);
    ctx.fillStyle = '#ff5a3c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 22); ctx.bezierCurveTo(-4, 12, -16, 4, -16, -8); ctx.arc(0, -8, 16, Math.PI, 0); ctx.bezierCurveTo(16, 4, 4, 12, 0, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -8, 6.5, 0, 7); ctx.fill(); ctx.restore();
    // name card above the pin
    var lab = short(s.name) || s.name, sub = fl(s.floor) + ' · ' + t('ghế ', 'seat ') + s.num;
    ctx.font = '800 15px "Be Vietnam Pro",system-ui'; var w = Math.max(ctx.measureText(lab).width, (ctx.font = '600 12px "Be Vietnam Pro",system-ui', ctx.measureText(sub).width)) + 26;
    var cy = py - 36, al2 = Math.min(1, Math.max(0, (k - 0.5) / 0.3));
    ctx.globalAlpha = al2; ctx.fillStyle = '#fffaf3'; ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = 2;
    rrect(p[0] - w / 2, cy - 40, w, 42, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3b2a1e'; ctx.textAlign = 'center'; ctx.font = '800 15px "Be Vietnam Pro",system-ui'; ctx.fillText(lab, p[0], cy - 21);
    ctx.fillStyle = '#c0641c'; ctx.font = '600 12px "Be Vietnam Pro",system-ui'; ctx.fillText(sub, p[0], cy - 6); ctx.globalAlpha = 1;
    // a wave from the colleague
    if (k > 0.8 && k < 4.5 && !liveOf(s)) {
      var wa = Math.min(1, (k - 0.8) / 0.2) * Math.min(1, (4.5 - k) / 0.3), hx = p[0] + 26, hy = py + 4;
      ctx.globalAlpha = wa; ctx.font = '600 13px "Be Vietnam Pro",system-ui'; var tx = '👋 ' + t('Mình ở đây!', "I'm here!"), tw = ctx.measureText(tx).width + 18;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2fbf5b'; ctx.lineWidth = 2; rrect(hx, hy - 30, tw, 26, 13); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1e7b3a'; ctx.textAlign = 'left'; ctx.fillText(tx, hx + 9, hy - 12); ctx.globalAlpha = 1; ctx.textAlign = 'center';
    }
    // confetti
    if (k < 1.6) H.conf.forEach(function (c) { var tt = k, x = p[0] + Math.cos(c.a) * c.v * tt, y = p[1] - 30 * z + Math.sin(c.a) * c.v * tt + 160 * tt * tt;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - tt / 1.6); ctx.translate(x, y); ctx.rotate(c.r + tt * 8); ctx.fillStyle = c.c; ctx.fillRect(-3, -1.5, 6, 3); ctx.restore(); });
  }
  function route(grow) {
    var R = H.route; if (!R || R.length < 2) return;
    var want = H.len * grow, got = 0, pts = [S(R[0][0], R[0][1])];
    for (var i = 1; i < R.length && got < want; i++) {
      var d = Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]);
      if (got + d <= want) { pts.push(S(R[i][0], R[i][1])); got += d; }
      else { var f = (want - got) / d; pts.push(S(R[i - 1][0] + (R[i][0] - R[i - 1][0]) * f, R[i - 1][1] + (R[i][1] - R[i - 1][1]) * f)); got = want; }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 9; line(pts);
    ctx.strokeStyle = '#3a8ee6'; ctx.lineWidth = 5; ctx.setLineDash([2, 12]); ctx.lineDashOffset = -now() * 30; line(pts);
    ctx.setLineDash([]);
    var a = pts[0]; ctx.fillStyle = '#3a8ee6'; ctx.beginPath(); ctx.arc(a[0], a[1], 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(t('Bạn', 'You'), a[0], a[1] - 10);
  }
  function line(pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); }
  function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  // colleagues online now: a green ring at their feet (they move with their own device)
  function onlineRings() {
    if (typeof NET === 'undefined') return;
    for (var k in NET) { var o = NET[k]; if (o.floor !== FL.id || !o.look) continue;
      var p = S(o.x, o.y), q = (now() * 0.8 + (k.length % 7) / 7) % 1;
      ctx.strokeStyle = 'rgba(47,191,91,' + (0.9 - q * 0.7) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p[0], p[1] + 1.5 * cam.z, (4 + q * 5) * cam.z, (1.8 + q * 2.2) * cam.z, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = '#2fbf5b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0] + 5 * cam.z, p[1] - 22 * cam.z, 5, 0, 7); ctx.fill(); ctx.stroke(); }
  }

  /* ---------------- the result card ---------------- */
  function focusCard(s) {   // clicking a person on the map: a pin right away, no flight
    if (s.floor !== FL.id) { hunt(s); return; }
    endHunt(true); hideRes();
    try { hideInfo(); } catch (e) {}
    H = { s: s, phase: 'start', t0: now(), conf: [] };
    try { highlight = { s: s, until: T + 1e6 }; } catch (e) {}
    overview(); H.to = { x: cam.x, y: cam.y, z: cam.z }; found();
  }
  function hideRes() { document.getElementById('fsRes').classList.remove('on'); }
  function showRes(s) {
    var el = document.getElementById('fsRes'), live = liveOf(s), zone = '';
    try { zone = zoneAt(s.x, s.y, FLOORS[s.floor]); } catch (e) {}
    var secs = H && H.len ? Math.max(3, Math.round(H.len / 58)) : 0;
    var st = live ? '<span class="st on">🟢 ' + t('Đang online', 'Online') + (live.floor ? ' · ' + t('đang ở ', 'now on ') + esc(fl(live.floor)) : '') + '</span>'
      : '<span class="st">💼 ' + t('Đang ngồi làm việc tại bàn', 'Working at their desk') + '</span>';
    el.innerHTML = '<button class="x" title="Esc">×</button><div class="fsCardP"><span class="pp"></span><div style="min-width:0">' +
      '<h3>' + esc(s.name) + '</h3><div class="meta">📍 <b>' + esc(fl(s.floor)) + '</b> · ' + t('Ghế', 'Seat') + ' <b>' + esc(s.num) + '</b>' + (zone ? ' · ' + esc(zone) : '') +
      (s.proj ? '<br>🏗️ ' + t('Dự án / vai trò', 'Project / role') + ': <b>' + esc(s.proj) + '</b>' : '') +
      (secs ? '<br>🚶 ' + t('Từ chỗ bạn đứng ≈ ', 'From where you stand ≈ ') + secs + t(' giây đi bộ', ' s walk') : '') + '</div>' + st + '</div></div>' +
      '<div class="acts"><button class="btn primary" id="fsWalk">🚶 ' + t('Dẫn tôi tới', 'Walk me there') + '</button>' +
      '<button class="btn" id="fsAgain">🔁 ' + t('Xem lại', 'Replay') + '</button><button class="btn" id="fsNew">🔎 ' + t('Tìm người khác', 'Find someone else') + '</button>' +
      (window.FINDER && FINDER.admin ? '<button class="btn" id="fsEdit">✏️ ' + t('Sửa', 'Edit') + '</button><button class="btn" id="fsMove">🔀 ' + t('Đổi chỗ', 'Move') + '</button>' : '') + '</div>';
    el.querySelector('.pp').appendChild(portrait(s, 64));
    el.classList.add('on');
    el.querySelector('.x').onclick = function () { hideRes(); endHunt(); };
    document.getElementById('fsAgain').onclick = function () { hunt(s); };
    document.getElementById('fsNew').onclick = function () { hideRes(); openSearch(); };
    var be = document.getElementById('fsEdit'), bm = document.getElementById('fsMove');
    if (be) be.onclick = function () { hideRes(); endHunt(true); FINDER.edit(s); };
    if (bm) bm.onclick = function () { hideRes(); endHunt(true); FINDER.moveStart(s); };
    document.getElementById('fsWalk').onclick = function () {
      hideRes(); var sp = standPt(s), keep = s;
      endHunt(); cam.follow = true; try { highlight = { s: keep, until: T + 60 }; } catch (e) {}
      travelTo(s.floor, sp[0], sp[1], null);
      var chk = setInterval(function () {
        if (FL.id === keep.floor && Math.hypot(player.x - sp[0], player.y - sp[1]) < 6 && !player.path) {
          clearInterval(chk); toast('👋 ' + t('Bạn đã tới chỗ của ', 'You reached ') + (short(keep.name) || keep.name) + '!');
          player.dir = [keep.x - player.x, keep.y - player.y];
        }
      }, 400);
      setTimeout(function () { clearInterval(chk); }, 90000);
    };
  }
})();
