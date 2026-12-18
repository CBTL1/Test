// PLC HMI page: the dummy PLC (plc.js) scanned every 20 ms against a robot link, and the WinCC-style screen.
// Robot links: the 3D twin through the virtual robot controller (vrc.js), or ROBOGUIDE through the local gateway
// (fanuc-program/plcview/io_gateway.py), both exchanging the same 16 + 16 byte PROFINET images. Version 0.1.0.
// Values shown on the screen are set with textContent only.
import { Plc, setClock } from './plc.js';
import { VirtualController } from './vrc.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (a) => [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));

class TwinLink {
  constructor(twin) { this.vrc = new VirtualController(twin); this.inImg = new Uint8Array(16); this.info = '3D twin, virtual controller'; }
  exchange(out) { this.vrc.exchange(out, this.inImg); return true; }
}

class GatewayLink {
  constructor(url) {
    this.url = url.replace(/\/+$/, '');
    this.inImg = new Uint8Array(16); this.lastOk = 0; this.pending = false; this.info = 'connecting';
  }
  exchange(out) {
    if (!this.pending) {
      this.pending = true;
      fetch(`${this.url}/io`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ out: hex(out) }) })
        .then((r) => r.json())
        .then((j) => {
          if (j.ok && typeof j.in === 'string' && j.in.length === 32) {
            this.inImg.set(unhex(j.in)); this.lastOk = performance.now();
            this.info = j.uiSim === false ? 'ROBOGUIDE: UI not simulated, start PNS0001 on the pendant' : 'ROBOGUIDE, KAREL PLCBRIDG';
          } else this.info = `gateway: ${String(j.error || 'no robot')}`;
        })
        .catch(() => { this.info = 'no gateway at this address'; })
        .finally(() => { this.pending = false; });
    }
    return performance.now() - this.lastOk < 1000;
  }
}

const plc = new Plc();
window.plc = plc; // for inspection from the console
$('message').textContent = 'Loading the 3D twin';
while (!window.twin) await sleep(50);
await window.twin.ready;
// Served by io_gateway.py itself? Then the gateway is this page's own origin.
fetch('status', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
  if (j && j.gateway) { $('gwUrl').value = location.origin; $('linkSel').value = 'gateway'; $('linkSel').dispatchEvent(new Event('change')); }
}).catch(() => {});
let twinLink = new TwinLink(window.twin);
let link = twinLink;
const out = new Uint8Array(16);
// With the 3D twin the PLC runs on simulated time: when the browser stops drawing the 3D view (tab in the
// background, window covered) the twin stops, and so do the PLC scan and its timers, instead of timing out.
// With ROBOGUIDE the robot keeps moving, so the PLC keeps real time.
let simT = 0, lastT = performance.now(), lastFrame = -1, lastFrameT = performance.now();
setClock(() => simT);
setInterval(() => {
  const t = performance.now(), dt = (t - lastT) / 1000;
  lastT = t;
  if (link === twinLink) {
    if (window.twin.frame !== lastFrame) { lastFrame = window.twin.frame; lastFrameT = t; }
    if (t - lastFrameT > 300) return;              // the 3D view is not being drawn: pause the simulation
    simT += Math.min(dt, 0.25);
  } else simT += dt;
  const ok = link.exchange(out);   // send the last outputs, take the newest inputs
  plc.scan(link.inImg, out, ok);
}, 20);

// ---- commands ----
const send = (cmd, extra = {}) => { plc.command({ cmd, ...extra }); render(); };
const PCOL = { Red: '#d32f2f', Yellow: '#f2b705', Green: '#2e9e4f' };
['Red', 'Yellow', 'Green'].forEach((n, k) => {
  const b = document.createElement('button'); b.type = 'button'; b.id = `p${k}`;
  const can = document.createElement('span'); can.className = 'can'; can.style.background = PCOL[n];
  const t = document.createElement('b'); t.textContent = n;
  const s = document.createElement('small'); s.textContent = '–';
  b.append(can, t, s); b.addEventListener('click', () => send('place', { n: k + 1 }));
  $('parts2').append(b);
});
$('ret').onclick = () => send('return');
$('auto').onclick = () => send('auto', { on: !plc.auto });
$('rReset').onclick = () => send('robot_reset');
$('confirm').onclick = () => send('confirm_parts');
$('ackHdr').onclick = $('ackAll').onclick = () => send('ack');
$('bStart').onclick = () => send('start');
$('bStop').onclick = () => send('stop');
$('bHold').onclick = () => send('hold');
$('bClear').onclick = () => send('clear');
$('bSafety').onclick = () => send('safety_reset');
$('tMiss').onclick = () => { window.twin.failNextGrip(); plc.ev.log(plc.user, 'test: miss next grip'); };
$('tFault').onclick = () => { twinLink.vrc.raiseFault(); plc.ev.log(plc.user, 'test: robot fault'); };
$('linkSel').onchange = () => {
  const gw = $('linkSel').value === 'gateway';
  link = gw ? new GatewayLink($('gwUrl').value.trim() || 'http://127.0.0.1:8091') : twinLink;
  if (!gw) { twinLink = new TwinLink(window.twin); link = twinLink; }
  plc.ev.log(plc.user, `robot link: ${gw ? link.url : '3D twin'}`);
  render();
};
document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('on', x === b));
  for (const v of ['cell', 'events', 'audit']) $(`v-${v}`).classList.toggle('hide', v !== b.dataset.v);
}));

// ---- screen ----
const COL = { A: ['#ff0000', '#ffcccc'], W: ['#feff6a', '#ffffbf'], M: ['#00e3e6', '#ffffff'] };
const evColour = (e) => (e.out ? (e.ack ? '#ffffff' : COL[e.cls][1]) : (e.ack ? COL[e.cls][1] : COL[e.cls][0]));
function line(cols, bg, cls) {
  const d = document.createElement('div');
  if (bg) d.style.background = bg;
  if (cls) d.className = cls;
  for (const c of cols) { const s = document.createElement('span'); s.textContent = c ?? ''; d.append(s); }
  return d;
}
const lamp = (el, on, colour) => { el.style.background = on ? colour : 'var(--g3)'; };
function sig(name, on, value) {
  const r = document.createElement('div'); r.className = 'row';
  const a = document.createElement('span');
  if (value === undefined) { const l = document.createElement('i'); l.className = 'lamp'; lamp(l, on, 'var(--green)'); a.append(l); }
  a.append(document.createTextNode(name)); r.append(a);
  const b = document.createElement('span'); b.className = 'mono'; b.textContent = value === undefined ? '' : String(value); r.append(b);
  return r;
}
function render() {
  const s = plc.snapshot(), io = s.io, cm = s.cm, idle = ['Stopped', 'Aborted'].includes(s.state);
  $('st').textContent = s.state;
  $('st').style.background = s.state === 'Execute' ? 'var(--green)' : ['Aborted', 'Aborting'].includes(s.state) ? 'var(--red)' : ['Held', 'Resetting', 'Stopping', 'Clearing'].includes(s.state) ? 'var(--yellow)' : '#fafafa';
  $('func').textContent = s.function; $('clock').textContent = s.time; $('message').textContent = s.message;
  $('confirm').classList.toggle('hide', !s.events.some((e) => e.id === '010003' && !e.out));
  const w = $('evw'); while (w.children.length > 1) w.firstChild.remove();
  s.events.slice(0, 3).forEach((e) => w.insertBefore(line([e.id, e.text, e.in.slice(11)], evColour(e)), w.lastElementChild));
  $('evcount').textContent = `Active ${s.active} · Unacknowledged ${s.unack}`;
  $('ackHdr').style.background = s.unack ? 'var(--yellow)' : '';
  const jobBusy = s.job.steps.length > 0;
  s.parts.forEach((p, k) => {
    const b = $(`p${k}`); b.querySelector('small').textContent = p.loc;
    b.style.background = p.loc === 'Gripper' ? 'var(--yellow)' : p.loc === 'Stand' ? 'var(--green)' : '';
    b.disabled = s.state !== 'Execute' || jobBusy;
  });
  $('ret').disabled = s.state !== 'Execute' || jobBusy || !s.parts.some((p) => p.loc === 'Stand');
  $('auto').textContent = `Auto cycle: ${s.auto ? 'on' : 'off'}`; $('auto').style.background = s.auto ? 'var(--green)' : '';
  $('lastJob').textContent = s.lastJob || '–';
  lamp($('lCmd'), io.cmdenbl, 'var(--green)'); lamp($('lRun'), io.progrun, 'var(--green)'); lamp($('lReady'), cm.ready, 'var(--green)');
  lamp($('lBusy'), cm.busy, 'var(--yellow)'); lamp($('lPart'), io.do[4], 'var(--green)'); lamp($('lErr'), cm.error, 'var(--red)');
  $('pns').textContent = cm.startStep && cm.startStep < 50 ? `PNS start step ${cm.startStep}` : '';
  $('caseTx').textContent = cm.busy ? `${cm.case} ${cm.caseName} · step ${cm.step}` : '–';
  $('partTx').textContent = s.parts.find((p) => p.loc === 'Gripper')?.name || '–';
  $('errTx').textContent = cm.error ? cm.event : 'none';
  $('linkTx').textContent = `${io.connected ? 'up' : 'down'} · ${link.info}`;
  $('linkSel').disabled = !idle; $('gwUrl').disabled = !idle;
  const gw = link !== twinLink;
  $('tests').classList.toggle('hide', gw); $('cover').classList.toggle('hide', !gw);
  const st = $('steps2'); st.textContent = '';
  if (!jobBusy) st.append(line(['No job running'], '', 'row'));
  s.job.steps.forEach((x, k) => st.append(line([`${k + 1}  Case ${x.case} ${x.name}`, k < s.job.idx ? 'Done' : k === s.job.idx ? 'Busy' : ''], '', `row${k < s.job.idx ? ' done' : k === s.job.idx ? ' on' : ''}`)));
  $('seqTitle').textContent = s.job.title ? `Sequence · ${s.job.title}` : 'Sequence';
  $('seqBar').style.width = jobBusy ? `${(100 * s.job.idx) / s.job.steps.length}%` : '0';
  const o = $('ioOut'), n = $('ioIn'); o.textContent = ''; n.textContent = '';
  o.append(line(['PLC to robot'], '', 'sub'), sig('UI8 ENBL', io.enbl), sig('UI17 PNSTROBE', io.pnstrobe), sig('UI18 PROD_START', io.prodStart),
    sig('DI1 Case start', io.di1), sig('DI2 Done ack', io.di2), sig('GI1 Case', 0, io.gi1), sig('GI2 Param', 0, io.gi2));
  n.append(line(['Robot to PLC'], '', 'sub'), sig('UO1 CMDENBL', io.cmdenbl), sig('UO3 PROGRUN', io.progrun), sig('UO19 SNACK', io.snack));
  ['DO1 Ready', 'DO2 Case busy', 'DO3 Case done', 'DO4 At home', 'DO5 Part held'].forEach((t, k) => n.append(sig(t, io.do[k])));
  n.append(sig('GO1 Echo', 0, io.go1), sig('GO2 Result', 0, io.go2), sig('GO3 Step', 0, io.go3));
  $('hexOut').textContent = `Q ${io.hex.toRobot}`; $('hexIn').textContent = `I ${io.hex.fromRobot}`;
  $('bStart').disabled = !['Stopped', 'Idle', 'Held'].includes(s.state);
  $('bHold').disabled = s.state !== 'Execute'; $('bClear').disabled = s.state !== 'Aborted';
  lamp($('sR'), s.light === 'red', '#ff5555'); lamp($('sY'), s.light === 'yellow', '#ffff99'); lamp($('sG'), s.light === 'green', '#3ccf4e');
  const l = $('evl'); l.textContent = ''; l.append(line(['ID', 'Class', 'Text', 'Raised', 'Acknowledged', 'Cleared'], '', 'h'));
  s.events.forEach((e) => l.append(line([e.id, e.cls, e.text, e.in, e.ack, e.out], evColour(e))));
  const a = $('aud'); a.textContent = '';
  const ah = line(['Time', 'User', 'Action'], '', 'h'); ah.style.gridTemplateColumns = '11em 8em 1fr'; a.append(ah);
  s.audit.forEach((x) => { const r = line([x.t, x.user, x.action]); r.style.gridTemplateColumns = '11em 8em 1fr'; a.append(r); });
}
setInterval(render, 200);
render();
