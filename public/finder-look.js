/* 🧑 Seat finder: nicer, more detailed characters and more choices in the character creator (free: there is no shop here).
 * Loaded with finder.js / finder-search.js on tim-cho.html / finder.html only; the game (/game) keeps its own look.
 * Wraps the game's own drawing functions (drawHair, drawFace, drawTop) by name, so every character on the map, the minimap
 * portraits and the search results use it. New look keys (all optional, old saved looks still draw):
 *   eyeC (eye colour) · lash · lip · marks (freckles / mole) · ear (earrings) · badge (staff lanyard) · hairHi (hair shine)
 *   new hairstyles: quiff, manbun, sidebang, wavy. */
(function () {
  'use strict';
  var VI = document.documentElement.lang === 'vi';
  var t = function (vi, en) { return VI ? vi : en; };
  var EYEC = ['#3b2417', '#141414', '#3f6fb5', '#3f8f5a', '#9a6b2c', '#7b8794'];
  var LIPS = { pink: 'rgba(214,74,104,.6)', red: 'rgba(200,30,45,.75)', coral: 'rgba(240,110,90,.7)', nude: 'rgba(190,120,100,.55)' };
  var BADGE = { blue: '#2f6db5', red: '#c0392b', green: '#2e8b57', orange: '#e67e22' };
  var O = {
    lash: [['auto', t('Tự động', 'Auto')], ['yes', t('Cong dài', 'Long')], ['no', t('Không', 'None')]],
    lip: [['auto', t('Tự động', 'Auto')], ['none', t('Không', 'None')], ['pink', t('Hồng', 'Pink')], ['red', t('Đỏ', 'Red')], ['coral', t('Cam đào', 'Coral')], ['nude', 'Nude']],
    marks: [['none', t('Không', 'None')], ['freckles', t('Tàn nhang', 'Freckles')], ['mole', t('Nốt ruồi', 'Beauty mark')]],
    hairHi: [['yes', t('Có', 'Yes')], ['no', t('Không', 'No')]],
    ear: [['auto', t('Tự động', 'Auto')], ['none', t('Không', 'None')], ['stud', t('Nụ vàng', 'Gold stud')], ['hoop', t('Vòng', 'Hoop')], ['pearl', t('Ngọc trai', 'Pearl')]],
    badge: [['none', t('Không', 'None')], ['blue', t('Dây xanh', 'Blue lanyard')], ['red', t('Dây đỏ', 'Red lanyard')], ['green', t('Dây xanh lá', 'Green lanyard')], ['orange', t('Dây cam', 'Orange lanyard')]]
  };
  var FEM_HAIR = ['long', 'pony', 'bun', 'bob', 'twin', 'curlylong', 'sidebang', 'wavy'];

  document.addEventListener('DOMContentLoaded', function () {
    if (typeof drawChar !== 'function' || typeof LOOK_DEFAULT === 'undefined') return;
    Object.assign(LOOK_DEFAULT, { eyeC: 0, lash: 'auto', lip: 'auto', marks: 'none', ear: 'auto', badge: 'none', hairHi: 'yes' });
    draw(); creator(); people();
  });

  /* ---------------- drawing ---------------- */
  var fem = function (L) { return L.fem != null ? L.fem : FEM_HAIR.indexOf(L.hair) >= 0; };
  function draw() {
    var hair0 = drawHair, top0 = drawTop, face0 = drawFace;
    // head: soft light from the top-left, shadow under the chin, a thin outline; then the hair, with a shine
    window.drawHair = function (c, L, hy, side, fx, back, hc) {
      c.save(); c.beginPath(); c.arc(0, hy, 4.7, 0, 7); c.clip();
      c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.arc(-1.6, hy - 1.8, 3.2, 0, 7); c.fill();
      c.fillStyle = 'rgba(120,60,30,.10)'; c.beginPath(); c.arc(side ? -fx * 0.8 : 0, hy + 5.2, 4.6, 0, 7); c.fill();
      c.restore();
      c.strokeStyle = 'rgba(70,40,25,.35)'; c.lineWidth = 0.3; c.beginPath(); c.arc(0, hy, 4.7, 0, 7); c.stroke();
      var st = L.hair, base = { quiff: 'short', manbun: 'undercut', sidebang: 'long', wavy: 'bob' }[st];
      hair0.call(this, c, base ? Object.assign({}, L, { hair: base }) : L, hy, side, fx, back, hc);
      c.fillStyle = hc;
      if (st === 'quiff' && !back) { c.save(); c.translate(side ? fx * 1.2 : 0.4, hy - 4.4); c.rotate(side ? -fx * 0.25 : -0.12); c.beginPath(); c.ellipse(0, 0, 3.4, 1.9, 0, 0, 7); c.fill(); c.restore(); }
      if (st === 'manbun') { c.beginPath(); c.arc(side ? -fx * 1.6 : 0, hy - 5.4, 1.9, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(-1.2 + (side ? -fx * 1.6 : 0), hy - 4.1, 2.4, 0.5); }
      if (st === 'sidebang' && !back) { c.beginPath(); c.moveTo(-5, hy - 1); c.quadraticCurveTo(-1, hy - 6.4, 4.8, hy - 2.6); c.quadraticCurveTo(1.6, hy - 1.6, -2.6, hy + 1.4); c.closePath(); c.fill(); }
      if (st === 'wavy') { for (var yy = hy + 0.5; yy <= hy + 5.5; yy += 1.6) { var w = ((yy * 10) | 0) % 2 ? 0.35 : -0.35;
        c.beginPath(); if (back || !side) { c.arc(-4.9 + w, yy, 1.25, 0, 7); c.arc(4.9 - w, yy, 1.25, 0, 7); } else c.arc(-fx * 4.6 + w, yy, 1.3, 0, 7); c.fill(); } }
      if (L.hairHi !== 'no' && ['buzz', 'spiky'].indexOf(st) < 0) {   // hair shine (none on spiky hair: it showed as a grey loop, owner 12/2026 "như này mà")
        c.strokeStyle = 'rgba(255,255,255,.26)'; c.lineWidth = 0.55; c.lineCap = 'round';
        c.beginPath(); c.arc(back ? 0 : -0.6, hy - 1.2, 3.9, Math.PI * 1.18, Math.PI * 1.5); c.stroke(); c.lineCap = 'butt';
      }
    };
    // body: light on one side, shade on the other, a soft outline; staff lanyard with a card
    window.drawTop = function (c, top, sh, L, side, fx, back) {
      top0.apply(this, arguments);
      var fw = L && L.fem ? 3.75 : 4.1, h = top === 'dress' ? 7.6 : 7.2;
      c.save(); rr(c, -fw, -10.6, fw * 2, h, 2.2); c.clip();
      c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(-fw, -10.6, fw * 0.8, h);
      c.fillStyle = 'rgba(0,0,0,.10)'; c.fillRect(fw * 0.45, -10.6, fw * 0.6, h);
      c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(-fw, -4.6, fw * 2, 1.2);
      c.restore();
      var b = L && BADGE[L.badge];
      if (b && !back) {
        if (side) { c.strokeStyle = b; c.lineWidth = 0.35; c.beginPath(); c.moveTo(fx * 0.4, -10.6); c.lineTo(fx * 2.2, -7.2); c.stroke();
          c.fillStyle = '#fff'; c.fillRect(fx * 2.2 - 0.6, -7.2, 1.2, 1.7); c.fillStyle = b; c.fillRect(fx * 2.2 - 0.6, -7.2, 1.2, 0.45); }
        else { c.strokeStyle = b; c.lineWidth = 0.4; c.beginPath(); c.moveTo(-1.9, -10.6); c.lineTo(0, -7.3); c.lineTo(1.9, -10.6); c.stroke();
          c.fillStyle = '#fff'; rr(c, -1.05, -7.4, 2.1, 2.7, 0.3); c.fill(); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.15; c.stroke();
          c.fillStyle = b; c.fillRect(-1.05, -7.4, 2.1, 0.6); c.fillStyle = '#c9d6e3'; c.fillRect(-0.7, -6.5, 0.8, 0.9);
          c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0.25, -6.4, 0.55, 0.15); c.fillRect(0.25, -6.0, 0.55, 0.15); }
      } else if (b && back) { c.strokeStyle = b; c.lineWidth = 0.4; c.beginPath(); c.arc(0, -10.9, 1.9, 0.1, Math.PI - 0.1); c.stroke(); }
    };
    window.drawFace = face;
    // a drawing slip must never stop the map: fall back to the game's own drawing for that character
    var safe = function (mine, orig) { return function () { var c = arguments[0]; c.save(); try { mine.apply(this, arguments); c.restore(); } catch (e) { c.restore(); orig.apply(this, arguments); } }; };
    window.drawHair = safe(window.drawHair, hair0); window.drawTop = safe(window.drawTop, top0); window.drawFace = safe(face, face0);
  }
  // the face, redrawn with eye colour, a highlight, a nose, lashes / lips / earrings / freckles by choice
  function face(c, L, hy, side, fx, hc, t2) {
    var ink = '#2a1d17', blink = Math.sin(t2 * 0.9 + L.skin * 3) > 0.985, ic = EYEC[L.eyeC] || EYEC[0], f = fem(L);
    var lash = L.lash === 'yes' || (L.lash !== 'no' && f), lip = L.lip === 'auto' ? (f ? 'pink' : 'none') : L.lip, ear = L.ear === 'auto' ? (f ? 'stud' : 'none') : L.ear;
    var eye = function (ex, ey, kind, s) {
      if (blink && kind !== 'sleepy') { c.strokeStyle = ink; c.lineWidth = 0.35; c.beginPath(); c.moveTo(ex - 0.6, ey); c.lineTo(ex + 0.6, ey); c.stroke(); return; }
      switch (kind) {
        case 'big': c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, 1.05, 1.1, 0, 0, 7); c.fill();
          c.fillStyle = ic; c.beginPath(); c.arc(ex + 0.05 * s, ey + 0.12, 0.72, 0, 7); c.fill();
          c.fillStyle = ink; c.beginPath(); c.arc(ex + 0.05 * s, ey + 0.12, 0.36, 0, 7); c.fill();
          c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + 0.3, ey - 0.25, 0.24, 0, 7); c.arc(ex - 0.2, ey + 0.4, 0.1, 0, 7); c.fill(); break;
        case 'smile': c.strokeStyle = ink; c.lineWidth = 0.42; c.beginPath(); c.arc(ex, ey + 0.4, 0.7, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); break;
        case 'sharp': c.fillStyle = '#fff'; c.beginPath(); c.moveTo(ex - 0.85, ey - 0.05); c.lineTo(ex + 0.85, ey - 0.45); c.lineTo(ex + 0.55, ey + 0.45); c.lineTo(ex - 0.6, ey + 0.35); c.closePath(); c.fill();
          c.fillStyle = ic; c.beginPath(); c.arc(ex + 0.1, ey, 0.42, 0, 7); c.fill(); c.fillStyle = ink; c.beginPath(); c.arc(ex + 0.1, ey, 0.2, 0, 7); c.fill();
          c.strokeStyle = ink; c.lineWidth = 0.32; c.beginPath(); c.moveTo(ex - 0.85, ey - 0.05); c.lineTo(ex + 0.85, ey - 0.45); c.stroke(); break;
        case 'sleepy': c.strokeStyle = ink; c.lineWidth = 0.4; c.beginPath(); c.moveTo(ex - 0.7, ey + 0.1); c.lineTo(ex + 0.7, ey + 0.1); c.stroke();
          c.fillStyle = ic; c.beginPath(); c.arc(ex, ey + 0.1, 0.5, 0, Math.PI); c.fill(); break;
        default: c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, 0.78, 0.82, 0, 0, 7); c.fill();
          c.fillStyle = ic; c.beginPath(); c.arc(ex + 0.05 * s, ey + 0.08, 0.56, 0, 7); c.fill();
          c.fillStyle = ink; c.beginPath(); c.arc(ex + 0.05 * s, ey + 0.08, 0.28, 0, 7); c.fill();
          c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + 0.22, ey - 0.18, 0.17, 0, 7); c.fill();
      }
      if (lash && kind !== 'smile' && kind !== 'sleepy') { c.strokeStyle = '#1e1410'; c.lineWidth = 0.28; c.beginPath();
        c.moveTo(ex - 0.8 * s, ey - 0.45); c.quadraticCurveTo(ex, ey - 1.05, ex + 0.85 * s, ey - 0.5); c.lineTo(ex + 1.2 * s, ey - 0.85); c.stroke(); }
    };
    var brow = function (bx, by, d) { if (L.brows === 'none') return; c.strokeStyle = shade(HAIRC[L.hairC] || '#222', -10); c.lineWidth = L.brows === 'thick' ? 0.62 : 0.32; c.lineCap = 'round'; c.beginPath();
      if (L.brows === 'angry') { c.lineWidth = 0.5; c.moveTo(bx - 0.7 * d, by - 0.4); c.lineTo(bx + 0.7 * d, by + 0.3); } else { c.moveTo(bx - 0.75, by + 0.15); c.quadraticCurveTo(bx, by - 0.3, bx + 0.75, by + 0.1); }
      c.stroke(); c.lineCap = 'butt'; };
    var cheek = 'rgba(230,110,100,.36)';
    if (side) {
      var ex = fx * 2.6, ey = hy + 0.4;
      eye(ex, ey, L.eyes === 'wink' ? 'round' : L.eyes, fx); brow(ex, ey - 1.3, -fx);
      c.strokeStyle = 'rgba(120,60,40,.45)'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(fx * 4.5, hy + 0.6); c.quadraticCurveTo(fx * 5.2, hy + 1.3, fx * 4.4, hy + 1.6); c.stroke();
      mouth(c, L.mouth, fx * 2.5, hy + 2.4, 0.6);
      if (lip !== 'none' && LIPS[lip]) { c.fillStyle = LIPS[lip]; c.beginPath(); c.ellipse(fx * 2.5, hy + 2.55, 0.5, 0.25, 0, 0, 7); c.fill(); }
      if (L.beard === 'mustache') { c.fillStyle = hc; c.fillRect(fx * 2.2 - 0.8, hy + 1.5, 1.8, 0.5); }
      if (L.beard === 'goatee') { c.fillStyle = hc; c.beginPath(); c.moveTo(fx * 2.2, hy + 3.2); c.lineTo(fx * 3.2, hy + 3.2); c.lineTo(fx * 2.6, hy + 4.6); c.fill(); }
      if (L.beard === 'full') { c.fillStyle = hc; c.beginPath(); c.arc(0, hy + 0.8, 4.7, Math.PI * 0.05, Math.PI * 0.75); c.lineTo(0, hy + 2); c.fill(); }
      if (L.blush) { c.fillStyle = cheek; c.beginPath(); c.arc(fx * 1.6, hy + 1.6, 0.8, 0, 7); c.fill(); }
      if (L.marks === 'freckles') freck(fx * 1.6, hy + 1.2, 1);
      // ear on the side of the head, with the earring
      c.fillStyle = SKIN[L.skin] || SKIN[1]; c.beginPath(); c.ellipse(-fx * 0.4, hy + 0.6, 0.85, 1.15, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(120,60,40,.35)'; c.lineWidth = 0.22; c.stroke();
      ring(-fx * 0.4, hy + 1.8);
      return;
    }
    var e1 = L.eyes === 'wink' ? 'round' : L.eyes, e2 = L.eyes === 'wink' ? 'smile' : L.eyes;
    eye(-1.65, hy + 0.5, e1, -1); eye(1.65, hy + 0.5, e2, 1);
    brow(-1.65, hy - 0.9, 1); brow(1.65, hy - 0.9, -1);
    c.fillStyle = 'rgba(120,60,40,.28)'; c.beginPath(); c.ellipse(0.15, hy + 1.6, 0.42, 0.22, 0, 0, 7); c.fill();   // nose
    if (L.beard === 'full') { c.fillStyle = hc; c.beginPath(); c.arc(0, hy + 0.5, 4.75, Math.PI * 0.08, Math.PI * 0.92); c.quadraticCurveTo(0, hy + 3.3, 4.7, hy + 1.2); c.fill(); }
    if (L.beard === 'mustache') { c.fillStyle = hc; c.beginPath(); c.ellipse(-0.8, hy + 1.95, 0.9, 0.35, 0.2, 0, 7); c.ellipse(0.8, hy + 1.95, 0.9, 0.35, -0.2, 0, 7); c.fill(); }
    if (L.beard === 'goatee') { c.fillStyle = hc; c.beginPath(); c.moveTo(-0.8, hy + 3.4); c.lineTo(0.8, hy + 3.4); c.lineTo(0, hy + 4.8); c.fill(); }
    mouth(c, L.mouth, 0, hy + 2.6, 1);
    if (lip !== 'none' && LIPS[lip]) { c.fillStyle = LIPS[lip]; c.beginPath(); c.ellipse(0, hy + 2.85, 0.68, 0.3, 0, 0, 7); c.fill(); }
    if (L.blush) { c.fillStyle = cheek; c.beginPath(); c.arc(-2.7, hy + 1.8, 0.85, 0, 7); c.arc(2.7, hy + 1.8, 0.85, 0, 7); c.fill(); }
    if (L.marks === 'freckles') { freck(-2.5, hy + 1.3, 1); freck(2.5, hy + 1.3, -1); }
    if (L.marks === 'mole') { c.fillStyle = '#4a2c20'; c.beginPath(); c.arc(1.5, hy + 2.6, 0.18, 0, 7); c.fill(); }
    ring(-4.95, hy + 2.3); ring(4.95, hy + 2.3);
    function freck(x, y, d) { c.fillStyle = 'rgba(140,80,50,.55)'; [[0, 0], [0.6 * d, 0.3], [-0.5 * d, 0.35], [0.15, 0.7]].forEach(function (p) { c.beginPath(); c.arc(x + p[0], y + p[1], 0.13, 0, 7); c.fill(); }); }
    function ring(x, y) {
      if (ear === 'none') return;
      if (ear === 'hoop') { c.strokeStyle = '#e2b93b'; c.lineWidth = 0.28; c.beginPath(); c.arc(x, y + 0.55, 0.6, 0, 7); c.stroke(); }
      else { c.fillStyle = ear === 'pearl' ? '#fbf7ee' : '#ffd54f'; c.beginPath(); c.arc(x, y, ear === 'pearl' ? 0.45 : 0.38, 0, 7); c.fill();
        if (ear === 'pearl') { c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 0.12; c.stroke(); } }
    }
  }

  /* the company uniform: polo, its colours, no accessory, no earrings / lanyard */
  function uniform(L) {
    var U = typeof LOOK_DEFAULT !== 'undefined' ? LOOK_DEFAULT : { top: 'whpolo', shirt: 2, tie: 6 };
    return Object.assign(L, { top: U.top, shirt: U.shirt, tie: U.tie, acc: 'none', ear: 'none', badge: 'none' });
  }

  /* ---------------- the character creator: face, hair, colours, trousers, shoes ---------------- */
  function creator() {
    // saved looks pass through the game's cleanLook: register the new keys so they survive saving / syncing
    LOOK_KEYS.eyeC = EYEC.length;
    Object.assign(LOOK_OPTS, { lash: O.lash, lip: O.lip, marks: O.marks, hairHi: O.hairHi, ear: O.ear, badge: O.badge });
    HAIRS.push(['quiff', t('Vuốt ngược', 'Quiff')], ['manbun', t('Búi nam', 'Man bun')], ['sidebang', t('Mái lệch dài', 'Long side fringe')], ['wavy', t('Bob xoăn sóng', 'Wavy bob')]);
    var tab = function (k) { return CTABS[k] && CTABS[k][1]; };
    // everyone wears the company uniform (owner, 12/2026): only face, hair, colours, trousers and shoes are chosen
    if (CTABS.length < 4) {
      CTABS.push([t('Quần · giày', 'Trousers · shoes'), [[t('Kiểu quần / váy', 'Bottom style'), 'ch', BOTTOMS, 'bottom'], [t('Màu quần · váy', 'Trousers · skirt colour'), 'sw', PANTS, 'pants'], [t('Giày', 'Shoes'), 'sw', SHOES, 'shoes']]]);
    }
    var face = tab(1), hair = tab(2), acc = null;
    if (face) face.splice(1, 0, [t('Màu mắt', 'Eye colour'), 'sw', EYEC, 'eyeC']);
    if (face) face.push([t('Mi mắt', 'Eyelashes'), 'ch', O.lash, 'lash'], [t('Son môi', 'Lips'), 'ch', O.lip, 'lip'], [t('Điểm nhấn', 'Details'), 'ch', O.marks, 'marks']);
    if (hair) hair.push([t('Tóc bóng', 'Hair shine'), 'ch', O.hairHi, 'hairHi']);
    if (acc) acc.push([t('Khuyên tai', 'Earrings'), 'ch', O.ear, 'ear'], [t('Thẻ nhân viên', 'Staff badge'), 'ch', O.badge, 'badge']);
    // 🎲 random: every choice, the new ones too
    var rb = document.getElementById('bRand');
    if (rb) rb.onclick = function () {
      var r = Math.random, p = function (a) { return a[Math.floor(r() * a.length)]; }, cur = fullLook(draft.look);
      CTABS.forEach(function (tb) { tb[1].forEach(function (o) { var k = o[3]; if (k === 'blush') cur.blush = r() < 0.5; else cur[k] = o[1] === 'sw' ? Math.floor(r() * o[2].length) : p(o[2])[0]; }); });
      if (r() < 0.75) cur.beard = 'none';
      draft.look = uniform(cur); draft.custom = true; refreshCreator();
    };
    // opening the creator again starts from your current look, clothes included (the game resets the clothes to the uniform)
    var lc = lgCreator;
    window.lgCreator = function (s) {
      var mine = s && SEATS[s.id] && SEATS[s.id].look ? Object.assign({}, SEATS[s.id].look) : null;
      lc.apply(this, arguments);
      draft.look = uniform(fullLook(mine || draft.look)); refreshCreator();
      var sub = document.querySelector('#start .sub');
      if (sub && s) sub.innerHTML = t('Xin chào <b>', 'Hello <b>') + String(s.name).replace(/[<>&"]/g, '') + t('</b>! Mọi người mặc đồng phục WHVN; bạn chọn màu da, khuôn mặt, tóc, quần và giày.', '</b>! Everyone wears the WHVN uniform: choose your skin colour, face, hair, trousers and shoes.');
    };
    try { cTab = 0; refreshCreator(); } catch (e) {}
    var st = document.createElement('style');
    st.textContent = '#cBody{max-height:min(46vh,360px);overflow:auto;padding-right:4px}#cTabs button{white-space:nowrap}';
    document.head.appendChild(st);
  }

  /* ---------------- colleagues: a few details of their own (stable per name) ---------------- */
  function people() {
    var d0 = defaultLook;
    window.defaultLook = function (name) {
      var L = d0.apply(this, arguments), h = hash('look2' + (name || 'x')), r = function (k) { return ((h >>> k) & 255) / 255; };
      L.eyeC = r(0) < 0.7 ? 0 : r(0) < 0.9 ? 1 : 4;
      L.badge = r(8) < 0.55 ? 'blue' : 'none';
      if (r(16) < 0.08) L.marks = r(24) < 0.5 ? 'freckles' : 'mole';
      return L;
    };
    try { SEATS.forEach(function (s) { if (s.name && s.look && !s.look.badge && !(typeof player !== 'undefined' && player.seat === s)) { var L = window.defaultLook(s.name); s.look.eyeC = L.eyeC; s.look.badge = L.badge; if (L.marks) s.look.marks = L.marks; } }); } catch (e) {}
  }
})();
