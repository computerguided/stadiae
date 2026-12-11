// The "actor": drives the Stadiæ page like a person would (an animated cursor, real mouse and key events) and
// records it with the CDP screencast. Every frame is stored with the time Chrome produced it, so the video can be
// rebuilt at the true pace and the narration laid on it at the moments the steps really started.
const fs = require('fs');
const path = require('path');
const { launch, sleep } = require('./cdp.js');

const OVERLAY_JS = `
(function () {
  if (window.__ov) return;
  const css = document.createElement('style');
  css.textContent = \`
    #ov-cursor{position:fixed;left:0;top:0;width:34px;height:34px;z-index:2147483000;pointer-events:none;
      transform:translate(900px,600px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));will-change:transform}
    #ov-ripple{position:fixed;z-index:2147482999;pointer-events:none;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;
      border:3px solid rgba(43,42,143,.85);opacity:0}
    #ov-ripple.go{animation:ovr .5s ease-out}
    @keyframes ovr{0%{opacity:.95;transform:scale(.4)}100%{opacity:0;transform:scale(3.4)}}
    #ov-key{position:fixed;z-index:2147483001;pointer-events:none;background:#111;color:#fff;font:600 19px/1 Inter,sans-serif;padding:7px 12px;border-radius:7px;border:2px solid #fff;opacity:0;transition:opacity .2s}
    #ov-key.on{opacity:1}
    #ov-hl{position:fixed;z-index:2147482990;pointer-events:none;border:4px solid #e8590c;border-radius:12px;
      box-shadow:0 0 0 6px rgba(232,89,12,.22);opacity:0;transition:opacity .35s, left .45s, top .45s, width .45s, height .45s}
    #ov-hl.on{opacity:1;animation:ovp 1.6s ease-in-out infinite}
    @keyframes ovp{0%,100%{box-shadow:0 0 0 4px rgba(232,89,12,.18)}50%{box-shadow:0 0 0 12px rgba(232,89,12,.30)}}
    #ov-tag{position:fixed;z-index:2147482991;pointer-events:none;background:#e8590c;color:#fff;font:600 21px/1.25 Inter,sans-serif;
      padding:8px 15px;border-radius:9px;box-shadow:0 4px 14px rgba(0,0,0,.35);opacity:0;transition:opacity .35s;max-width:620px}
    #ov-tag.on{opacity:1}
    #ov-card{position:fixed;inset:0;z-index:2147483100;display:flex;flex-direction:column;align-items:center;justify-content:center;
      background:radial-gradient(120% 120% at 30% 20%,#34339f 0%,#1b1a5e 55%,#10103c 100%);color:#fff;font-family:Inter,sans-serif;
      opacity:0;pointer-events:none;transition:opacity .8s}
    #ov-card.on{opacity:1}
    #ov-card h1{font-size:112px;font-weight:700;margin:0 0 18px;letter-spacing:-1px}
    #ov-card p{font-size:36px;font-weight:400;margin:0;opacity:.86;text-align:center;max-width:1300px;line-height:1.35}
    #ov-card .small{font-size:28px;margin-top:46px;opacity:.65;letter-spacing:.5px}
    #ov-card img{width:150px;height:150px;margin-bottom:34px}
  \`;
  document.head.appendChild(css);
  const cur = document.createElement('div'); cur.id = 'ov-cursor';
  cur.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M3 2l15 9.2-6.4 1.6 3.7 7-2.7 1.4-3.7-7L4.6 19z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  const rip = document.createElement('div'); rip.id = 'ov-ripple';
  const hl = document.createElement('div'); hl.id = 'ov-hl';
  const tag = document.createElement('div'); tag.id = 'ov-tag';
  const card = document.createElement('div'); card.id = 'ov-card';
  const key = document.createElement('div'); key.id = 'ov-key';
  document.body.append(hl, tag, rip, key, cur, card);
  window.__ov = { cur, rip, hl, tag, card, key };
})();`;


// in-page locator shared by rect() and pick()
const FIND_JS = `(function(){
  const GROUP = { start: 'states', history: 'states', any: 'states', state: 'states', cp: 'cps', var: 'vars', const: 'consts', lfn: 'lfns' };
  function reveal(id) {
    const add = x => NavState.expanded.add(x);
    let m;
    if ((m = id.match(/^(comp:[^\\/]+)\\/([a-z]+):?/))) { add(m[1]); add(m[1] + '/' + GROUP[m[2]]); }
    else if ((m = id.match(/^comp:[^\\/]+\\/(states|cps|vars|consts|lfns)$/))) add(id.split('/')[0]);
    else if ((m = id.match(/^msg:([^:]+):/))) add('iface:' + m[1]);
    else if ((m = id.match(/^fn:([^:]+):/))) add('handler:' + m[1]);
    buildNavTree();
  }
  function el(spec) {
    if (spec.startsWith('nav:')) { const id = spec.slice(4); reveal(id); return document.querySelector('#nav-tree .nav-row[data-id="' + id + '"]'); }
    if (spec.startsWith('insp:')) { const t = spec.slice(5); return [...document.querySelectorAll('#inspector .insp-row')].find(l => l.textContent.includes(t)); }
    if (spec.startsWith('tr:')) { const t = spec.slice(3); return [...document.querySelectorAll('#trans-tbody tr')].find(l => l.textContent.replace(/\\s+/g, ' ').includes(t)); }
    if (spec.startsWith('menu:')) return document.querySelector('.menu[data-menu="' + spec.slice(5) + '"]');
    if (spec.startsWith('item:')) return document.querySelector('.item[data-action="' + spec.slice(5) + '"]');
    if (spec.startsWith('text:')) { const t = spec.slice(5); return [...document.querySelectorAll('button,.item,label,th,.title,h1,h2,h3,span,div')].filter(l => l.children.length === 0 && l.textContent.trim() === t)[0]; }
    return document.querySelector(spec);
  }
  window.__find = function(spec) {
    if (spec.startsWith('navgroup:')) {
      const id = spec.slice(9); reveal(id);
      const rows = [...document.querySelectorAll('#nav-tree .nav-row')]; const i = rows.findIndex(r => r.dataset.id === id);
      if (i < 0) return null; let j = i + 1; while (j < rows.length && !rows[j].classList.contains('nav-group')) j++;
      const rs = rows.slice(i, j).map(r => r.getBoundingClientRect());
      const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top)), rr = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
      return [l, t, rr - l, b - t];
    }
    if (spec.startsWith('inspsec:')) {
      const t = spec.slice(8); const e = [...document.querySelectorAll('#inspector .insp-section')].find(x => x.querySelector('.insp-section-title').textContent.trim().toLowerCase() === t.toLowerCase());
      if (!e) return null; // a section below the fold is brought into view first (the inspector scrolls, never the page)
      const sc = document.getElementById('insp-scroll'); if (sc) sc.scrollTop += e.getBoundingClientRect().top - sc.getBoundingClientRect().top - 6;
      const r = e.getBoundingClientRect(), bottom = Math.min(r.bottom, window.innerHeight - 8); return [r.left, r.top, r.width, bottom - r.top];
    }
    if (spec.startsWith('union:')) {
      const els = spec.slice(6).split('|').map(q => document.querySelector(q)).filter(Boolean);
      if (!els.length) return null; const rs = els.map(x => x.getBoundingClientRect());
      const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top)), rr = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
      return [l, t, rr - l, b - t];
    }
    const e = el(spec); if (!e) return null;
    if (spec.startsWith('nav:')) { const tr = document.getElementById('nav-tree'), rr = e.getBoundingClientRect(), tb = tr.getBoundingClientRect();
      if (rr.bottom > tb.bottom) tr.scrollTop += rr.bottom - tb.bottom + 4; else if (rr.top < tb.top) tr.scrollTop -= tb.top - rr.top + 4; }
    const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height];
  };
  window.__isSelected = function(spec) { const e = el(spec); return e ? e.classList.contains('selected') : null; };
})()`;

class Actor {
  constructor(b, outDir) {
    this.b = b; this.out = outDir; this.frames = []; this.t0 = null; this.pos = [960, 560]; this.pending = [];
    this.marks = []; this.events = []; this.snapN = 0; this.snapOn = false;
  }
  static async start(url, outDir, opts = {}) {
    const b = await launch();
    fs.mkdirSync(outDir, { recursive: true });
    const a = new Actor(b, outDir);
    a.errs = [];
    b.on(m => {
      if (m.method === 'Runtime.exceptionThrown') a.errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 400));
      if (m.method === 'Page.screencastFrame') a._frame(m.params);
    });
    await b.send('Page.navigate', { url });
    await sleep(opts.wait || 5000);
    await b.ev(OVERLAY_JS);
    await b.ev(FIND_JS);
    return a;
  }
  _frame(p) {
    this.b.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
    if (!this.recording) return;
    const ts = p.metadata.timestamp;               // seconds, Chrome's clock
    const i = this.frames.length;
    const file = path.join(this.out, 'f' + String(i).padStart(6, '0') + '.jpg');
    this.frames.push({ ts, file });
    this.pending.push(fs.promises.writeFile(file, Buffer.from(p.data, 'base64')));
  }
  async record() {
    this.recording = true;
    await this.b.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    await sleep(300);
    this.t0 = Date.now() / 1000;
    // force a repaint so there is a first frame
    await this.b.ev('document.body.style.outline="0"');
  }
  async stop() {
    await sleep(500);
    await this.b.send('Page.stopScreencast');
    this.recording = false;
    await Promise.all(this.pending);
  }
  now() { return Date.now() / 1000 - this.t0; }
  mark(id) { this.marks.push({ id, t: this.now() }); return this.now(); }
  sleep(ms) { return sleep(ms); }

  // ---- locating things -------------------------------------------------------------------------------------------
  // 'css selector', or 'nav:ID' for a row of the navigator tree (ancestors are opened first), 'navgroup:ID' for a tree group
  // with everything under it, 'insp:text' for a row of the inspector, 'inspsec:Title' for an inspector section,
  // 'tr:text' for a row of the transitions table, or 'menu:file' / 'item:export-spec' for the menu bar,
  // or {x,y,w,h} for a fixed rectangle.
  async rect(spec) {
    if (typeof spec === 'object') return [spec.x, spec.y, spec.w, spec.h];
    const r = await this.b.ev(`__find(${JSON.stringify(spec)})`);
    if (!r) throw new Error('not found: ' + JSON.stringify(spec));
    return r;
  }
  async center(spec, fx = 0.5, fy = 0.5) { const [x, y, w, h] = await this.rect(spec); return [x + w * fx, y + h * fy]; }


  // ---- the event log for the HTML presentation ---------------------------------------------------------------------
  // The presentation page draws the cursor, clicks, highlights and key caps itself, over clean screenshots of the
  // window. So in this mode the overlay is hidden in the page, a sampler stores a screenshot whenever the window
  // changed, and the overlay actions are logged with their time instead.
  log(o) { if (this.snapOn) this.events.push(Object.assign({ t: +this.now().toFixed(3) }, o)); }
  async startSampler(dir) {
    this.snapOn = true; this.snapDir = dir; fs.mkdirSync(dir, { recursive: true });
    await this.b.ev(`(function(){const s=document.createElement('style');
      s.textContent='#ov-cursor,#ov-hl,#ov-tag,#ov-ripple,#ov-key{visibility:hidden!important}#ov-card{transition:none!important}*{caret-color:transparent!important}';
      document.head.appendChild(s);})()`);
    this.sampling = true; this.prev = null; this.zoomRect = null; this.zn = 0;
    this.log({ k: 'cursor', x: this.pos[0], y: this.pos[1], ms: 0 });
    this.samplerP = (async () => {
      while (this.sampling) {
        const t = this.now(), z = this.zoomRect;
        // zoomed: only the part that the player shows large, taken at 3 times the resolution (the diagrams are vector pictures)
        const r = await this.b.send('Page.captureScreenshot', z
          ? { format: 'webp', quality: 82, clip: { x: z[0], y: z[1], width: z[2], height: z[3], scale: 3 } }
          : { format: 'webp', quality: 80 });
        const buf = Buffer.from(r.data, 'base64');
        const key = z ? 'prevZ' : 'prev';
        if (z !== this.zoomRect && z) { await sleep(30); continue; }                 // the zoom changed while the shot was taken
        if (!this[key] || !buf.equals(this[key])) {
          this[key] = buf;
          const name = (z ? 'z' + String(++this.zn).padStart(4, '0') : 's' + String(++this.snapN).padStart(4, '0')) + '.webp';
          fs.writeFileSync(path.join(this.snapDir, name), buf);
          this.events.push(Object.assign({ t: +t.toFixed(3), k: 'snap', img: name }, z ? { r: z } : {}));
        }
        await sleep(30);
      }
    })();
  }
  async stopSampler() { this.sampling = false; await this.samplerP; }
  // zoom the player's view onto a part of the window (the real window is not changed; the player does it)
  async zoom(spec, label) {
    if (!this.snapOn) return;
    const r = (await this.rect(spec)).map(Math.round);
    this.zoomRect = r; this.prevZ = null;
    this.log({ k: 'zoom', r, label: label || '' });
  }
  zoomOff() { if (!this.snapOn) return; this.zoomRect = null; this.prev = null; this.log({ k: 'zoom', r: null }); }

  // ---- the cursor ------------------------------------------------------------------------------------------------
  async moveTo(x, y, ms = 700) {
    const [px, py] = this.pos;
    const d = Math.hypot(x - px, y - py);
    ms = Math.max(250, Math.min(ms, 250 + d * 0.9));
    this.log({ k: 'cursor', x, y, ms });
    await this.b.ev(`(function(){const c=__ov.cur;c.style.transition='transform ${ms}ms cubic-bezier(.45,.05,.25,1)';c.style.transform='translate(${x - 4}px,${y - 3}px)';})()`);
    // move the real pointer along as well, so hover effects (menus, tooltips) happen where the cursor is
    const steps = Math.max(2, Math.round(ms / 90));
    for (let i = 1; i <= steps; i++) {
      const k = i / steps, e = k * k * (3 - 2 * k);
      await this.b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px + (x - px) * e, y: py + (y - py) * e, buttons: 0 });
      await sleep(ms / steps);
    }
    this.pos = [x, y];
  }
  async click(spec, opts = {}) {
    const [x, y] = await this.center(spec, opts.fx, opts.fy);
    await this.moveTo(x, y, opts.ms);
    await sleep(opts.pause ?? 160);
    await this.b.ev(`(function(){const r=__ov.rip;r.style.left='${x}px';r.style.top='${y}px';r.classList.remove('go');void r.offsetWidth;r.classList.add('go');})()`);
    if (opts.ctrl) { await this.b.ev(`(function(){const k=__ov.key;k.textContent='Ctrl + click';k.style.left='${x + 22}px';k.style.top='${y + 26}px';k.classList.add('on');})()`); this.log({ k: 'key', text: 'Ctrl + click', x: x + 22, y: y + 26, on: true }); await sleep(450); }
    this.log({ k: 'click', x, y, ctrl: !!opts.ctrl });
    const ev = { x, y, button: 'left', clickCount: 1, modifiers: opts.ctrl ? 2 : 0 };
    await this.b.send('Input.dispatchMouseEvent', Object.assign({ type: 'mousePressed', buttons: 1 }, ev));
    await sleep(70);
    await this.b.send('Input.dispatchMouseEvent', Object.assign({ type: 'mouseReleased', buttons: 0 }, ev));
    if (opts.ctrl) { await sleep(250); await this.b.ev(`__ov.key.classList.remove('on')`); this.log({ k: 'key', on: false }); }
    await sleep(opts.after ?? 350);
  }
  // click a row only if it is not selected yet (selection toggles)
  async pick(spec, opts = {}) {
    const sel = await this.b.ev(`__isSelected(${JSON.stringify(spec)})`);
    if (sel === true) { await this.moveTo(...(await this.center(spec)), opts.ms); return; }
    await this.click(spec, opts);
  }
  // hover a row of the tree (its buttons show on hover), then click one of them
  async navBtn(id, title, opts = {}) {
    await this.moveTo(...(await this.center('nav:' + id, 0.45)), opts.ms);
    await this.sleep(200);
    await this.click(`#nav-tree .nav-row[data-id="${id}"] .row-btn[title="${title}"]`, opts);
  }
  // click on empty canvas, then make sure nothing is selected (the click does it in most views)
  async clearSelection() {
    await this.click({ x: 560, y: 190, w: 2, h: 2 }, { after: 250, pause: 60 });
    const left = await this.b.ev(`(function(){const n=[...Object.values(Selection)].filter(v=>v instanceof Set).reduce((s,v)=>s+v.size,0)+(Selection.start?1:0)+(Selection.history?1:0)+(Selection.any?1:0);if(n){Selection.clearAll();refresh();}return n;})()`);
    if (left) this.fixups = (this.fixups || 0) + 1;
  }
  async dblclick(spec, opts = {}) {
    const [x, y] = await this.center(spec);
    await this.moveTo(x, y, opts.ms);
    for (const n of [1, 2]) {
      const ev = { x, y, button: 'left', clickCount: n };
      await this.b.send('Input.dispatchMouseEvent', Object.assign({ type: 'mousePressed', buttons: 1 }, ev));
      await this.b.send('Input.dispatchMouseEvent', Object.assign({ type: 'mouseReleased', buttons: 0 }, ev));
      await sleep(60);
    }
    await sleep(opts.after ?? 400);
  }
  async type(text, cps = 14) {
    for (const ch of text) {
      if (ch === '\n') { await this.key('Enter', 13); }
      else await this.b.send('Input.dispatchKeyEvent', { type: 'char', text: ch });
      await sleep(1000 / cps + Math.random() * 25);
    }
    await sleep(250);
  }
  // select everything in a text field (triple click) and delete it
  async clear(spec) {
    const [x, y] = await this.center(spec);
    await this.moveTo(x, y);
    for (const n of [1, 2, 3]) {
      const ev = { x, y, button: 'left', clickCount: n };
      await this.b.send('Input.dispatchMouseEvent', Object.assign({ type: 'mousePressed', buttons: 1 }, ev));
      await this.b.send('Input.dispatchMouseEvent', Object.assign({ type: 'mouseReleased', buttons: 0 }, ev));
    }
    await sleep(150);
    await this.key('Backspace', 8);
    await sleep(150);
  }
  async key(key, vk, mods = 0) {
    await this.b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, windowsVirtualKeyCode: vk, modifiers: mods });
    await this.b.send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: vk, modifiers: mods });
  }

  // ---- keyboard shortcuts on the diagram --------------------------------------------------------------------------
  // where an element of the diagram is on screen: a pixel of its colour in the hidden click-mask, scaled to the picture
  async diagPoint(key) {
    for (let i = 0; i < 30 && !(await this.b.ev(`maskState.ready`)); i++) await sleep(100);   // the new picture is still being drawn
    const p = await this.b.ev(`(function(){const m=maskState,w=m.canvas.width,h=m.canvas.height;let hex=null;
      for(const [k,v] of m.idToRef) if(v.key===${JSON.stringify(key)}) hex=k;
      if(!hex) return null;
      const d=m.ctx.getImageData(0,0,w,h).data,r=parseInt(hex.slice(0,2),16),g=parseInt(hex.slice(2,4),16),b=parseInt(hex.slice(4,6),16),pts=[];
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(d[i]===r&&d[i+1]===g&&d[i+2]===b)pts.push([x,y]);}
      if(!pts.length) return null;const q=pts[Math.floor(pts.length/2)];
      const bb=document.querySelector('#canvas-panel img').getBoundingClientRect();
      return [bb.left+q[0]*bb.width/w, bb.top+q[1]*bb.height/h];})()`);
    if (!p) throw new Error('no such element in the diagram: ' + key);
    return p;
  }
  async diagClick(key, opts = {}) { const [x, y] = await this.diagPoint(key); await this.click({ x, y, w: 2, h: 2 }, opts); }
  // press an arrow key, with a small key cap next to the cursor
  async arrow(dir, label) {
    const vk = { Left: 37, Up: 38, Right: 39, Down: 40 }[dir];
    const [x, y] = this.pos;
    await this.b.ev(`(function(){const k=__ov.key;k.textContent=${JSON.stringify(label || dir + ' arrow')};k.style.left='${x + 26}px';k.style.top='${y + 30}px';k.classList.add('on');})()`);
    this.log({ k: 'key', text: label || dir + ' arrow', x: x + 26, y: y + 30, on: true });
    await sleep(600);
    await this.key('Arrow' + dir, vk);
    await sleep(900);
    await this.b.ev(`__ov.key.classList.remove('on')`);
    this.log({ k: 'key', on: false });
  }
  // ---- overlays --------------------------------------------------------------------------------------------------
  async highlight(spec, label, where = 'below') {
    const [x, y, w, h] = await this.rect(spec);
    const pad = 6;
    const tg = await this.b.ev(`(function(){const h=__ov.hl,t=__ov.tag;h.style.left='${x - pad}px';h.style.top='${y - pad}px';h.style.width='${w + 2 * pad}px';h.style.height='${h + 2 * pad}px';h.classList.add('on');
      ${label ? `t.textContent=${JSON.stringify(label)};t.classList.add('on');const tw=t.offsetWidth,th=t.offsetHeight;
        let tx=Math.max(14,Math.min(innerWidth-tw-14,${x}));let ty=${where === 'above' ? `${y} - th - 18` : `${y + h} + 18`};
        ${where === 'left' ? `tx=Math.max(14,${x}-tw-22);ty=${y}+(${h}-th)/2;` : ''}${where === 'right' ? `tx=${x + w}+22;ty=${y}+(${h}-th)/2;` : ''}
        t.style.left=tx+'px';t.style.top=ty+'px';return [tx,ty,tw,th];` : `t.classList.remove('on');return null;`}})()`);
    this.log({ k: 'hl', on: true, r: [x - pad, y - pad, w + 2 * pad, h + 2 * pad], label: label || '', tag: tg });
  }
  async highlightOff() { await this.b.ev(`__ov.hl.classList.remove('on');__ov.tag.classList.remove('on')`); this.log({ k: 'hl', on: false }); }
  async card(html, on = true) {
    this.log({ k: 'card', on });
    await this.b.ev(`(function(){const c=__ov.card;${on ? `c.innerHTML=${JSON.stringify(html || '')};c.classList.add('on');` : `c.classList.remove('on');`}})()`);
  }
  async shot(name) {
    fs.writeFileSync(path.join(this.out, '..', name + '.png'), Buffer.from((await this.b.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  }
  close() { this.b.close(); }
}
module.exports = { Actor, sleep };
