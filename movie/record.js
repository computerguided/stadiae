// Records the tutorial: drives stadiae.html through the steps of narration.json, one function per step, and stores
// the screencast frames and a timeline (when each narration step really started) in build/.
//   node --experimental-websocket record.js            record
//   node --experimental-websocket record.js --dry      same run without recording, with a screenshot at the end of each step
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { Actor, sleep } = require('./actor.js');

const HERE = __dirname;
const BUILD = path.join(HERE, 'build');
const APP = 'file://' + path.join(HERE, '..', 'stadiae.html');
const DRY = process.argv.includes('--dry');
const FAST = process.argv.includes('--fast');
const PRESENT = process.argv.includes('--present');      // no video: screenshots and an event log for stadiae_explainer.html
const FIT = process.argv.includes('--fit');              // show the diagrams as large as the canvas allows (the film of 7 December did)
const ONLY = (process.argv.find(x => x.startsWith('--only=')) || '').slice(7);

const durOf = id => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(HERE, 'voice', id + '.mp3')]).toString());

// rectangles of the fixed parts of the window (the page is 1920 x 1080)
const R = {
  top: { x: 0, y: 0, w: 1920, h: 96 },
  canvas: '#canvas-panel',
  lists: '.device-grid',
  comps: 'box:list-comps',
  handlers: 'box:list-handlers',
  functions: 'box:list-fns',
  interfaces: 'box:list-ifaces',
  messages: 'box:list-msgs',
  detail: 'union:#lists-grid|#trans-action-row',
  states: 'box:list-states',
  vars: 'box:list-vars',
  trans: '.trans-panel',
  action: '#action-panel',
};

const WIND = fs.readFileSync(path.join(HERE, '..', 'examples', 'WIND.json'), 'utf8');

const TITLE = `<img src="data:image/svg+xml;base64,${fs.readFileSync(path.join(HERE, '..', 'icons', 'stadiae-app.svg')).toString('base64')}"><h1>Stadiæ</h1><p>A state diagram editor for functional components</p><div class="small">Tutorial</div>`;
const OUTRO = `<img src="data:image/svg+xml;base64,${fs.readFileSync(path.join(HERE, '..', 'icons', 'stadiae-app.svg')).toString('base64')}"><h1>Stadiæ</h1><p>One file. In your browser.</p><div class="small" style="font-size:44px;opacity:.95;letter-spacing:1px">www.stadiae.com</div>`;


const ICON = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(HERE, '..', 'icons', 'stadiae-app.svg')).toString('base64');
const ONEFILE = `<img src="${ICON}"><h1>One file</h1><p>It runs in your browser.<br>Nothing to install. Nothing leaves your machine.</p>`;
const FCM = `<h1>FCM</h1><p>The Functional Components Method</p><div class="small" style="font-size:34px;opacity:.9">github.com/computerguided/FCM</div>`;
// the run-to-completion picture: handlers turn the asynchronous world into messages, everything inside is one queue
const QUEUE = (() => {
  const box = (x, y, w, h, t, s) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#ffffff" fill-opacity=".12" stroke="#fff" stroke-width="3"/>
    <text x="${x + w / 2}" y="${y + h / 2 + (s ? -2 : 11)}" font-size="34" font-weight="700" text-anchor="middle">${t}</text>${s ? `<text x="${x + w / 2}" y="${y + h / 2 + 36}" font-size="22" text-anchor="middle" fill-opacity=".8">${s}</text>` : ''}`;
  const lab = (x, y, t) => `<text x="${x}" y="${y}" font-size="24" text-anchor="middle" fill="#ffd8a8">${t}</text>`;
  let slots = ''; for (let i = 0; i < 5; i++) slots += `<rect x="${790 + i * 60}" y="205" width="50" height="70" rx="8" fill="${i === 0 ? '#e8590c' : '#fff'}" fill-opacity="${i === 0 ? 1 : .18}" stroke="#fff" stroke-width="2.5"/>`;
  return `<div style="font:700 56px Inter,sans-serif;margin-bottom:30px">One queue, one message at a time</div>
  <svg width="1560" height="520" viewBox="0 0 1560 520" font-family="Inter,sans-serif" fill="#fff">
    <defs><marker id="ah" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,1 L15,8 L0,15z" fill="#fff"/></marker></defs>
    <rect x="370" y="30" width="1190" height="470" rx="20" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="12 9"/>
    <text x="394" y="68" font-size="26" fill-opacity=".75">Device</text>
    ${box(0, 170, 300, 140, 'Environment', 'interrupts, radio, buttons')}
    ${box(420, 170, 220, 140, 'Handler')}
    ${box(1230, 170, 300, 140, 'Component', 'state machine')}
    ${slots}<text x="935" y="332" font-size="26" text-anchor="middle">message queue</text>
    <g stroke="#fff" stroke-width="4" fill="none" marker-end="url(#ah)">
      <path d="M304,240 H416"/><path d="M644,240 H776"/><path d="M1096,240 H1226"/>
      <path d="M1380,314 C1380,450 530,450 530,316"/>
      <path d="M1380,166 C1380,90 935,90 935,200"/>
    </g>
    ${lab(335, 222, 'events')}${lab(710, 222, 'messages')}${lab(1161, 222, 'one by one')}
    ${lab(1160, 96, 'messages')}${lab(955, 482, 'function calls: they return at once')}
  </svg>`;
})();

// ---------------------------------------------------------------------------------------------------------------
// the steps. Each gets the actor and a helper `until(t)` that waits until t seconds after the step started.
// ---------------------------------------------------------------------------------------------------------------
const clearSel = a => a.clearSelection();
// the player's camera on the diagram, with room for it to grow (present mode only; the window itself is not changed)
const zoomD = async (a, label, mw = 540, mh = 310) => {
  if (!a.snapOn) return;
  const [x, y, w, h] = await a.rect('#canvas-panel img'), [px, py, pw, ph] = await a.rect('#canvas-panel');
  const W = Math.min(pw - 20, Math.max(w + 110, mw)), H = Math.min(ph - 20, Math.max(h + 110, mh));
  const X = Math.max(px + 10, Math.min(px + pw - W - 10, x + w / 2 - W / 2)), Y = Math.max(py + 10, Math.min(py + ph - H - 10, y + h / 2 - H / 2));
  await a.zoom({ x: X, y: Y, w: W, h: H }, label);
};
const check = async (a, what, js) => { const v = await a.b.ev(js); if (!v) throw new Error('check failed: ' + what); };

async function addDialog(a, btn, text, extra = null) {
  await a.click(btn);
  await a.type(text, 16);
  if (extra) await extra();
  await a.click('#ok', { after: 450 });
}

const STEPS = {
  // ---- 1 introduction ----------------------------------------------------------------------------------------
  async c01_00(a, until) {
    await until(4.2);
  },
  async c01_01(a, until) {
    await a.card('', false);                                   // title card away: the finished example shows
    await a.sleep(900);
    await a.click('#btn-device', { after: 300 });              // (already there; shows the button)
    await until(3.2);
    await a.highlight(R.canvas, 'The device: components, handlers, interfaces', 'right');
    await until(7.2);
    await a.highlight(R.lists, 'Shared vocabulary: components, handlers, interfaces, messages', 'below');
    await until(10.2);
    await a.highlightOff();
  },
  async c01_02(a, until) {
    await a.card(ONEFILE, true);
    await until(6.3);
  },

  // ---- 2 the method behind Stadiae -----------------------------------------------------------------------------
  async c02_00(a, until) {
    await a.card(FCM, true);
    await until(14.3);
  },
  async c02_01(a, until) {
    await a.card('', false);
    await a.sleep(900);
    await a.highlight(R.canvas, 'Device level: what the device is made of', 'right');
    await until(4.4);
    await a.highlightOff();
    await a.pick('row:list-comps:Server Connector', { after: 400 });
    await a.click('#btn-enter-component', { after: 900 });
    await a.highlight(R.canvas, 'Component level: how a part behaves', 'right');
    await until(9.9);
    await a.highlightOff();
  },
  async c02_02(a, until) {
    await a.click('#btn-device', { after: 700 });
    await a.highlight(R.comps, 'Functional components', 'below');
    await until(6.6);
    await a.highlight(R.canvas, 'No direct calls. No shared variables.', 'right');
    await until(11.8);
    await a.highlight(R.canvas, 'Only messages connect them', 'right');
    await until(16.0);
    await a.highlightOff();
  },
  async c02_03(a, until) {
    await a.pick('row:list-ifaces:Connection', { after: 400 });
    await a.highlight(R.interfaces, 'Interface: a named group of messages', 'below');
    await until(5.6);
    await a.highlight(R.messages, 'Messages, with typed parameters', 'below');
    await until(11.1);
    await a.highlightOff();
  },
  async c02_04(a, until) {
    await a.highlight(R.handlers, 'Handlers: the edge of the device', 'below');
    await until(10.2);
    await a.pick('row:list-handlers:Wireless Transceiver', { after: 400 });
    await a.highlight(R.functions, 'Functions a component can call', 'below');
    await until(21.7);
    await a.highlightOff();
  },
  async c02_05(a, until) {
    await a.card(QUEUE, true);
    await until(15.0);
  },
  async c02_06(a, until) {
    await a.card('', false);
    await a.sleep(800);
    await a.clearSelection();
    await a.pick('row:list-comps:Server Connector', { after: 400 });
    await a.click('#btn-enter-component', { after: 900 });
    await a.highlight(R.canvas, 'A state machine', 'right');
    await until(7.6);
    await a.highlight(R.trans, 'Transition: message, action, next state', 'above');
    await until(13.0);
    await a.highlight(R.states, 'Start dot, history, any state', 'above');
    await until(19.8);
    await a.highlightOff();
  },
  async c02_07(a, until) {
    await a.click('#btn-device', { after: 700 });
    await a.highlight(R.lists, 'First-class concepts, not drawings', 'below');
    await until(8.2);
    await a.highlightOff();
    await a.card(FCM, true);
    await until(14.7);
  },

  // ---- 3 the window ------------------------------------------------------------------------------------------
  async c03_00(a, until) {
    await a.card('', false);
    await a.sleep(700);
    await a.click('menu:file', { after: 450 });
    await a.click('item:new', { after: 700 });
    await a.click('text:OK', { after: 900 });                      // the default name "Component Name" is kept
  },

  // ---- (the window, continued) ------------------------------------------------------------------------------------------
  async c03_01(a, until) {
    await a.highlight(R.top, 'Menus and toolbar', 'below');
    await until(5.4);
    await a.highlightOff();
  },
  async c03_02(a, until) {
    await a.highlight(R.canvas, 'Canvas: the diagram, live', 'right');
    await until(6.0);
    await a.highlightOff();
  },
  async c03_03(a, until) {
    await a.highlight(R.lists, 'Five lists', 'below');
    await until(3.0);
    for (const [k, lab, t] of [['comps', 'Components', 3.0], ['handlers', 'Handlers', 4.3], ['functions', 'Functions', 5.3], ['interfaces', 'Interfaces', 6.5], ['messages', 'Messages', 7.7]]) {
      await until(t);
      await a.highlight(R[k], lab, 'below');
    }
    await until(9.6);
    await a.highlightOff();
  },
  async c03_04(a, until) {
    await a.highlight(R.detail, 'The selected component', 'left');
    await until(3.2);
    await a.highlight(R.states, 'States', 'above');
    await until(4.8);
    await a.highlight(R.vars, 'Variables', 'above');
    await until(5.9);
    await a.highlight(R.trans, 'Transitions', 'above');
    await until(7.4);
    await a.highlightOff();
  },

  // ---- 4 the device ------------------------------------------------------------------------------------------
  async c04_00(a, until) {
    await a.click('#btn-device', { after: 600 });
  },
  async c04_01(a, until) {
    await a.pick('row:list-comps:Component Name');
    await a.click('#btn-edit-comp');
    await a.type('Brewer', 12);
    await a.clear('#cm-dn');
    await a.click('#ok', { after: 600 });
  },
  async c04_02(a, until) {
    await addDialog(a, '#btn-add-iface', 'User');
    await addDialog(a, '#btn-add-msg', 'Start');
    await addDialog(a, '#btn-add-msg', 'Cancel');
  },
  async c04_03(a, until) {
    await a.pick('row:list-msgs:User:Start');
    await a.click('#btn-add-param');
    await a.type('cups', 12);
    await a.click('#param-type');
    await a.type('Integer', 12);
    await a.click('#ok', { after: 600 });
    await a.highlight('#params-list', 'Parameters of Start', 'left');
    await until(5.0);
    await a.highlightOff();
  },
  async c04_04(a, until) {
    await addDialog(a, '#btn-add-handler', 'Heater');
    await a.pick('row:list-handlers:Heater');
    await addDialog(a, '#btn-add-fn', 'heatOn');
    await addDialog(a, '#btn-add-fn', 'heatOff');
  },
  async c04_05(a, until) {
    await clearSel(a);
    await a.pick('row:list-comps:Brewer');
    await a.pick('row:list-ifaces:User');
    await a.click('#btn-add-conn', { after: 700 });
    await check(a, 'Brewer-User', `Model.connections.some(c=>c.component==='Brewer'&&c.interface==='User')`);
  },
  async c04_06(a, until) {
    await clearSel(a);
    await a.pick('row:list-ifaces:Timer');
    await a.highlight(R.interfaces, 'Built in: no wiring needed', 'below');
    await until(3.0);
    await a.highlight(R.messages, 'One message: Timeout', 'below');
    await until(6.0);
    await a.highlightOff();
  },
  async c04_07(a, until) {
    await clearSel(a);
    await a.pick('row:list-comps:Brewer');
    await a.pick('row:list-handlers:Heater', { ctrl: true });
    await a.click('#btn-add-conn', { after: 800 });
    await check(a, 'Brewer-Heater', `Model.handlerCalls.some(c=>c.component==='Brewer'&&c.handler==='Heater')`);
    await clearSel(a);
  },

  // ---- 5 the behaviour ---------------------------------------------------------------------------------------
  async c05_00(a, until) {
    await a.pick('row:list-comps:Brewer');
    await a.click('#btn-enter-component', { after: 800 });
  },
  async c05_01(a, until) {
    await addDialog(a, '#btn-add-state', 'Idle');
    await addDialog(a, '#btn-add-state', 'Brewing');
  },
  async c05_02(a, until) {
    await clearSel(a);
    await a.pick('row:list-states:START');
    await a.pick('row:list-states:Idle', { ctrl: true });
    await a.click('#btn-add-trans', { after: 800 });
    await check(a, 'START->Idle', `Component.transitions.some(t=>t.source==='START'&&t.target==='Idle')`);
  },
  async c05_03(a, until) {
    await clearSel(a);
    await a.pick('row:list-states:Idle');
    await a.pick('row:list-states:Brewing', { ctrl: true });
    await a.pick('row:list-ifaces:User');
    await a.pick('row:list-msgs:User:Start');
    await a.click('#btn-add-trans', { after: 900 });
    await check(a, 'Idle->Brewing', `Component.transitions.some(t=>t.source==='Idle'&&t.target==='Brewing')`);
  },
  async c05_04(a, until) {
    await clearSel(a);
    await a.pick('row:list-states:Brewing');
    await a.pick('row:list-states:Idle', { ctrl: true });
    await a.pick('row:list-ifaces:User');
    await a.pick('row:list-msgs:User:Cancel');
    await a.pick('row:list-ifaces:Timer', { ctrl: true });
    await a.pick('row:list-msgs:Timer:Timeout', { ctrl: true });
    await a.click('#btn-add-trans', { after: 900 });
    await check(a, 'Brewing->Idle', `Component.transitions.some(t=>t.source==='Brewing'&&t.target==='Idle'&&t.messages.length===2)`);
  },
  async c05_05(a, until) {
    await clearSel(a);
    await a.click('tr:Start');
    await a.click('#action-textarea');
    await a.type('Switch the heater on and start the brew timer.', 22);
    await a.sleep(600);
    await a.highlight(R.action, 'The action of the selected transition', 'left');
    await until(7.4);
    await a.highlightOff();
  },

  // ---- 6 the layout ------------------------------------------------------------------------------------------
  async c06_00(a, until) {
    await clearSel(a);
    await zoomD(a, 'Zoomed in');
    await a.highlight('#canvas-panel img', 'All arrows point down: stacked states, crowded labels', 'right');
    await until(13.1);
    await a.highlightOff();
  },
  async c06_01(a, until) {
    await a.diagClick('trans:Brewing|Idle', { after: 500 });
    await until(2.2);
    await a.arrow('Left', 'Left arrow');
    await check(a, 'Brewing->Idle points left', `Component.transitions.some(t=>t.source==='Brewing'&&t.target==='Idle'&&t.connector==='Left')`);
    await a.moveTo(1000, 760, 500);
  },
  async c06_02(a, until) {
    await clearSel(a);
    await a.diagClick('trans:Idle|Brewing', { after: 500 });
    await until(3.0);
    await a.arrow('Right', 'Right arrow');
    await check(a, 'Idle->Brewing points right', `Component.transitions.some(t=>t.source==='Idle'&&t.target==='Brewing'&&t.connector==='Right')`);
    await a.moveTo(1000, 760, 500);
    await a.highlight('#canvas-panel img', null);
    await until(8.2);
    await a.highlightOff();
  },
  async c06_03(a, until) {
    await a.zoomOff();
    await clearSel(a);
    await a.click('#btn-device', { after: 900 });
    await zoomD(a, 'Zoomed in');
    await a.highlight('#canvas-panel img', 'The User connection arcs over the top', 'right');
    await until(4.2);
    await a.highlightOff();
    await a.diagClick('conn:Brewer|User', { after: 500 });
    await until(6.2);
    await a.arrow('Left', 'Left arrow');
    await check(a, 'Brewer-User points left', `Model.connections.some(c=>c.component==='Brewer'&&c.interface==='User'&&c.connector==='Left')`);
    await a.moveTo(1000, 760, 500);
    await a.highlight('#canvas-panel img', 'Reads from left to right', 'right');
    await until(11.6);
    await a.highlightOff();
  },
  async c06_04(a, until) {
    await a.zoomOff();
    await a.key('Enter', 13);                                      // the connection is still selected: its properties
    await a.sleep(800);
    await a.highlight('#conn-type', 'Direction', 'right');
    await until(5.0);
    await a.b.ev(`(function(){const s=document.getElementById('conn-type');s.value='Down';s.dispatchEvent(new Event('change'));})()`);
    await a.highlight('#conn-len', 'Length, for Up and Down', 'right');
    await until(11.5);
    await a.highlightOff();
    await a.click('#cancel', { after: 500 });
    await check(a, 'layout kept', `Model.connections.some(c=>c.component==='Brewer'&&c.interface==='User'&&c.connector==='Left')`);
    await clearSel(a);
    await a.highlight('#canvas-panel img', 'In the direction of the data flow', 'right');
    await until(16.3);
    await a.highlightOff();
  },

  // ---- 7 the output ------------------------------------------------------------------------------------------
  async c07_00(a, until) {
    await a.click('menu:file', { after: 500 });
    await a.highlight('item:export-spec', null);
    await a.click('item:export-spec', { after: 300 });
    await a.highlightOff();
    await a.sleep(2500);                                       // the preview renders every diagram
  },
  async c07_01(a, until) {
    await a.b.ev(`(function(){const w=document.getElementById('spec-iframe').contentWindow;window.__sw=w;})()`);
    for (let i = 0; i < 4; i++) {
      await a.b.ev(`__sw.scrollBy({top: 520, behavior: 'smooth'})`);
      await until(1.4 + i * 2.7);
      await a.sleep(200);
    }
    await a.b.ev(`__sw.scrollTo({top: 0, behavior: 'smooth'})`);
    await until(11.2);
  },
  async c07_02(a, until) {
    await a.highlight('#spec-dl-html', 'Web page', 'above');
    await until(2.2);
    await a.highlight('#spec-dl-docx', 'Word document', 'above');
    await until(4.2);
    await a.highlightOff();
    await a.key('Escape', 27);
    await a.sleep(500);
    await a.click('menu:file', { after: 400 });
    await a.highlight({ x: 0, y: 0, w: 0, h: 0 }, null);
    await a.highlightOff();
    await until(6.0);
    await a.highlight('item:export-png', null);
    await a.moveTo(...(await a.center('item:export-puml')), 500);
  },
  async c07_03(a, until) {
    await a.highlightOff();
    await a.moveTo(...(await a.center('item:save')), 500);
    await a.highlight('item:save', 'Save: plain JSON', 'right');
    await until(8.8);
    await a.highlightOff();
    await a.key('Escape', 27);
    await a.click({ x: 1300, y: 600, w: 2, h: 2 }, { after: 200 });   // closes the menu
  },

  // ---- 8 Claude -----------------------------------------------------------------------------------------------
  async c08_00(a, until) {
    await a.click('#bridge-status', { after: 800 });
    await until(7.4);
  },
  async c08_01(a, until) {
    await a.key('Escape', 27);
    await a.sleep(300);
    await a.card(OUTRO, true);
    await until(6.0);
  },
};

// the audio of a step starts this long after the step does (the cursor has to be on its way first)
const LEAD = 0.25, GAP = 0.45, CHAPTER_GAP = 1.1;

(async () => {
  fs.mkdirSync(BUILD, { recursive: true });
  const narr = JSON.parse(fs.readFileSync(path.join(HERE, 'narration.json'), 'utf8'));
  const ids = [];
  narr.chapters.forEach(c => c.steps.forEach((s, i) => ids.push({ id: 'c' + String(c.id).padStart(2, '0') + '_' + String(i).padStart(2, '0'), text: s, chapter: c, last: i === c.steps.length - 1 })));
  for (const s of ids) if (!STEPS[s.id]) throw new Error('no function for ' + s.id);

  const a = await Actor.start(APP, path.join(BUILD, 'frames'));
  // give the five lists more room, as a user would: drag the splitter under them down (the message list shares its box with the parameters)
  { const [x, y] = await a.center('#resize-handle-device'); await a.b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
    await a.b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 8; i++) await a.b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y + i * 14, button: 'left', buttons: 1 });
    await a.b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: y + 112, button: 'left', buttons: 0, clickCount: 1 }); a.pos = [x, y + 112]; }
  // the diagrams are small in a big canvas: show them as large as the canvas allows (a viewing aid for the film; the click mapping uses the picture's size on screen)
  if (FIT) await a.b.ev(`(function(){const p=document.getElementById('canvas-panel');
    const fit=img=>{const nw=img.naturalWidth,nh=img.naturalHeight;if(!nw)return;const r=p.getBoundingClientRect();
      const s=Math.min(2.6,(r.width-60)/nw,(r.height-130)/nh);if(s>1.05){img.style.width=(nw*s)+'px';img.style.maxWidth='none';img.style.height='auto';}};
    new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.tagName==='IMG'){if(n.complete)fit(n);else n.addEventListener('load',()=>fit(n));}}).observe(p,{childList:true,subtree:true});
    const i=p.querySelector('img');if(i)fit(i);})()`);
  await a.b.ev(`applyLoadedModel(${WIND}, 'WIND.json')`);
  await a.b.ev(`(function(){const c=__ov.card;c.style.transition='none';c.innerHTML=${JSON.stringify(TITLE)};c.classList.add('on');void c.offsetWidth;c.style.transition='';})()`);
  await a.sleep(1500);
  if (PRESENT) { a.t0 = Date.now() / 1000; await a.startSampler(path.join(BUILD, 'present', 'img')); }
  else if (!DRY) await a.record(); else a.t0 = Date.now() / 1000;

  const timeline = [];
  const t00 = a.now();
  for (const s of ids) {
    if (ONLY && !s.id.startsWith(ONLY)) { /* still run earlier steps in dry mode only */ }
    const dur = durOf(s.id);
    const start = a.now();
    timeline.push({ id: s.id, start: start + LEAD, dur, text: s.text });
    const until = async t => { if (FAST) return; const w = start + t - a.now(); if (w > 0) await a.sleep(w * 1000); };
    const t0 = Date.now();
    try { await STEPS[s.id](a, until); }
    catch (e) { console.error('step', s.id, 'failed:', e.message); await a.shot('fail_' + s.id); a.close(); process.exit(1); }
    const took = a.now() - start;
    if (!FAST) await until(LEAD + dur + 0.2);
    const over = took - (LEAD + dur);
    console.log(s.id, 'actions', took.toFixed(1) + 's', 'speech', dur.toFixed(1) + 's', over > 0 ? '(actions longer by ' + over.toFixed(1) + 's)' : '');
    if (DRY) await a.shot('step_' + s.id);
    if (!FAST) await a.sleep((s.last ? CHAPTER_GAP : GAP) * 1000);
  }
  const EVALF = (process.argv.find(x => x.startsWith('--eval=')) || '').slice(7);
  if (EVALF) await require(path.resolve(EVALF))(a);
  await a.sleep(3000);
  timeline.push({ end: a.now() });
  if (PRESENT) {
    await a.stopSampler();
    fs.writeFileSync(path.join(BUILD, 'present', 'events.json'), JSON.stringify({ steps: timeline, events: a.events }));
  } else {
  if (!DRY) await a.stop();
  fs.writeFileSync(path.join(BUILD, 'timeline.json'), JSON.stringify({ steps: timeline, frames: a.frames.map(f => ({ ts: f.ts, file: path.basename(f.file) })), t0: a.t0 }));
  }
  console.log('total', a.now().toFixed(1) + 's', 'frames', a.frames.length, 'page errors', a.errs.length ? a.errs : 'none', 'selection fixups', a.fixups || 0);
  a.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
