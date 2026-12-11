// Minimal Chrome DevTools Protocol driver (Node 20, no dependencies; needs --experimental-websocket).
const { spawn } = require('child_process');
const http = require('http');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const get = url => new Promise((res, rej) => http.get(url, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej));

async function launch({ width = 1920, height = 1080 } = {}) {
  const port = 9400 + Math.floor(Math.random() * 500);
  const dir = '/tmp/claude-1000/s/845501395829/scratchpad/chrome-' + port;
  const chrome = spawn('google-chrome', ['--headless=new', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--window-size=' + width + ',' + height, '--remote-debugging-port=' + port, '--user-data-dir=' + dir,
    '--no-first-run', '--disable-infobars', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
  let tabs;
  for (let i = 0; i < 60; i++) { try { tabs = await get('http://127.0.0.1:' + port + '/json'); break; } catch (e) { await sleep(250); } }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  let id = 0; const pend = {}; const handlers = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend[m.id]) { m.error ? pend[m.id].rej(new Error(JSON.stringify(m.error))) : pend[m.id].res(m.result); delete pend[m.id]; }
    else if (m.method) handlers.forEach(h => h(m));
  };
  await new Promise(r => { ws.onopen = r; });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend[i] = { res, rej }; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
    return r.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('DOM.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  return { send, ev, on: h => handlers.push(h), sleep, close: () => { try { ws.close(); } catch (e) {} chrome.kill(); } };
}
module.exports = { launch, sleep };
