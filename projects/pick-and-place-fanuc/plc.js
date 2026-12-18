// Dummy PLC for the FANUC cell, in the browser: the behaviour of fanuc-program/plc/*.scl on the 16 + 16 byte
// PROFINET images. Version 0.1.0. No DOM. Call scan(inImage, outImage) every 20 ms; command() for the HMI;
// snapshot() for the screen.
//   RobotCM  = FB_RobotFanuc: fixed UOP inputs, fault reset (+ CSTOPI for a program left in a case), program start
//              over PNS (PNS1, PNSTROBE, SNO/SNACK, PROD_START), case handshake with 2 s / 30 s timeouts, events.
//   Plc      = unit state machine (Stopped, Resetting, Idle, Execute, Held, Stopping, Aborting, Aborted, Clearing),
//              EM01 Resetting (case 1, part locations) and Execute (job planning, part tracking, auto cycle).
import { point, setPoint, word, setWord, UI, DI, GI1, GI2, UO, DO, GO1, GO2, GO3 } from './vrc.js';

// The PLC's clock: real time by default; the HMI page gives it the twin's clock, so timers stop when the 3D view does.
let clock = () => performance.now() / 1000;
export function setClock(fn) { clock = fn; }
const now = () => clock();
const stamp = () => {
  const d = new Date(), p = (x) => String(x).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
export const CASE_NAMES = { 1: 'initialise', 10: 'pick rack slot', 20: 'place on stand', 30: 'pick from stand', 40: 'place rack slot', 90: 'home' };
export const PARTS = ['Red', 'Yellow', 'Green'];
const LOC = ['Unknown', 'Rack', 'Stand', 'Gripper'];
export const EVENTS = {
  '010001': ['A', 'Robot case failed: part not gripped or gripper did not open'],
  '010002': ['A', 'Part in the gripper at reset: remove it, then reset'],
  '010003': ['W', 'Part locations unknown: put all parts in their slots and confirm'],
  '010004': ['A', 'Robot initialisation failed (gripper)'],
  '010005': ['A', 'Robot rejected the case (unknown case or bad parameter)'],
  '010006': ['A', 'Robot error during a job'],
  '010101': ['A', 'Robot fault'],
  '010102': ['A', 'Robot not ready for remote commands'],
  '010103': ['A', 'Robot program did not start'],
  '010104': ['A', 'Robot did not accept the case'],
  '010105': ['A', 'Robot case timed out'],
  '010106': ['A', 'Robot program stopped during a case'],
  '010107': ['A', 'Connection to the robot lost'],
  '010108': ['W', 'Case requested while the robot was not ready'],
  '010109': ['M', 'Robot held'],
};

class Events {
  constructor() { this.items = []; this.audit = []; }
  set(id, active) {
    const cur = this.items.find((e) => e.id === id && !e.out);
    if (active && !cur) {
      const [cls, text] = EVENTS[id];
      this.items.unshift({ id, cls, text, in: stamp(), ack: cls === 'M' ? stamp() : null, out: null });
      this.items.length = Math.min(this.items.length, 200);
    } else if (!active && cur) cur.out = stamp();
  }
  ackAll() { for (const e of this.items) if (!e.ack) e.ack = stamp(); }
  log(user, action) { this.audit.unshift({ t: stamp(), user, action }); this.audit.length = Math.min(this.audit.length, 200); }
}

export class RobotCM {
  constructor(ev) {
    this.ev = ev;
    this.enable = this.execute = this.hold = this.reset = false;
    this.case = this.param = 0;
    this.ready = this.busy = this.done = this.error = false;
    this.result = this.step = 0;
    this.event = '';
    this.startStep = 0; this.caseStep = 0;
    this.tStart = 0; this.tPulse = 0; this.tCase = 0; this.tReset = 0;
    this.resetReq = false; this.abortOnReset = false;
    this.lastExec = false; this.lastReset = false; this.tNoCmd = 0;
  }

  fail(id) { if (!this.error) { this.error = true; this.event = id; } }

  /** i: robot -> PLC image, o: PLC -> robot image (written), linkOk: network diagnosis */
  scan(i, o, linkOk) {
    const uo = (n) => point(i, n) === 1, d = (n) => point(i, DO(n)) === 1;
    const rise = this.execute && !this.lastExec; this.lastExec = this.execute;
    const rst = this.reset && !this.lastReset; this.lastReset = this.reset;
    const t = now();
    // fixed UOP inputs (active-low signals TRUE = run)
    setPoint(o, UI.IMSTP, true); setPoint(o, UI.HOLD, !this.hold); setPoint(o, UI.SFSPD, true);
    setPoint(o, UI.START, false); setPoint(o, UI.HOME, false); setPoint(o, UI.ENBL, true);
    // reset: FAULT_RESET pulse, CSTOPI if the program is stuck inside a case
    if (rst) {
      this.resetReq = true; this.tReset = t;
      this.abortOnReset = uo(UO.PROGRUN) && !d(1);
      this.error = false; this.event = '';
    }
    setPoint(o, UI.FAULT_RESET, this.resetReq);
    setPoint(o, UI.CSTOPI, this.resetReq && this.abortOnReset);
    if (this.resetReq && t - this.tReset > 0.5) { this.resetReq = false; this.abortOnReset = false; }
    // errors, first one wins until reset
    if (!this.error) {
      if (!linkOk) this.fail('010107');
      else if (uo(UO.FAULT)) this.fail('010101');
      else if (this.enable && !uo(UO.CMDENBL) && !uo(UO.TPENBL) && !this.resetReq) {
        if (!this.tNoCmd) this.tNoCmd = t;            // 1 s delay: a fresh link or a reset needs a moment
        if (t - this.tNoCmd > 1) this.fail('010102');
      } else this.tNoCmd = 0;
    }
    // program start over PNS (PNS0001)
    switch (this.startStep) {
      case 0:
        setPoint(o, UI.PNSTROBE, false); setPoint(o, UI.PROD_START, false);
        if (this.enable && !this.error && uo(UO.CMDENBL)) {
          if (uo(UO.PROGRUN) || uo(UO.PAUSED)) this.startStep = 50;
          else { this.startStep = 10; this.tStart = t; }
        }
        break;
      case 10:
        for (let k = 0; k < 8; k++) setPoint(o, UI.PNS1 + k, (1 >> k) & 1);
        this.startStep = 20;
        break;
      case 20:
        setPoint(o, UI.PNSTROBE, true);
        if (uo(UO.SNACK) && uo(UO.SNO1) && ![1, 2, 3, 4, 5, 6, 7].some((k) => uo(UO.SNO1 + k))) { this.startStep = 30; this.tPulse = t; }
        break;
      case 30:
        setPoint(o, UI.PNSTROBE, false); setPoint(o, UI.PROD_START, true);
        if (t - this.tPulse > 0.5) { setPoint(o, UI.PROD_START, false); this.startStep = 40; }
        break;
      case 40:
        if (uo(UO.PROGRUN)) this.startStep = 50;
        break;
      case 50:
        if (!uo(UO.PROGRUN) && !uo(UO.PAUSED)) {
          if (this.caseStep > 0 && this.caseStep < 40) this.fail('010106');
          this.startStep = 0;
        }
        break;
      default:
    }
    if (this.startStep > 0 && this.startStep < 50 && t - this.tStart > 10) this.fail('010103');
    if ((this.error || !this.enable) && this.startStep < 50) this.startStep = 0;

    // case handshake
    this.step = word(i, GO3);
    switch (this.caseStep) {
      case 0:
        this.busy = this.done = false;
        setPoint(o, DI(1), false); setPoint(o, DI(2), false);
        if (rise) {
          if (this.ready) {
            setWord(o, GI1, this.case); setWord(o, GI2, this.param);
            this.result = 0; this.busy = true; setPoint(o, DI(1), true);
            this.caseStep = 10; this.tCase = t;
          } else if (!this.error) this.ev.set('010108', true);
        }
        break;
      case 10:
        if (d(2) && word(i, GO1) === this.case) { setPoint(o, DI(1), false); this.caseStep = 20; this.tCase = t; }
        else if (t - this.tCase > 2) this.fail('010104');
        break;
      case 20:
        if (d(3)) { this.result = word(i, GO2); setPoint(o, DI(2), true); this.caseStep = 30; }
        else if (t - this.tCase > 30) this.fail('010105');
        break;
      case 30:
        if (!d(3)) { setPoint(o, DI(2), false); this.busy = false; this.done = true; this.caseStep = 40; }
        break;
      case 40:
        if (!this.execute) { this.done = false; this.caseStep = 0; }
        break;
      default:
    }
    if (this.error && this.caseStep > 0 && this.caseStep < 40) {
      setPoint(o, DI(1), false); setPoint(o, DI(2), false); this.busy = false; this.caseStep = 0;
    }
    if (this.ready) this.ev.set('010108', false);
    for (const id of ['010101', '010102', '010103', '010104', '010105', '010106', '010107']) this.ev.set(id, this.error && this.event === id);
    this.ready = this.startStep === 50 && d(1) && !this.error && this.caseStep === 0;
  }
}

export class Plc {
  constructor(user = 'OPERATOR') {
    this.user = user;
    this.ev = new Events();
    this.cm = new RobotCM(this.ev);
    this.state = 'Stopped';
    this.loc = [0, 0, 0];
    this.auto = false; this.cmd = 0; this.confirm = false;
    this.job = []; this.jobIdx = 0; this.jobTitle = ''; this.jobT0 = 0; this.lastJob = '';
    this.seq = 0; this.rst = 0; this.autoT = 0; this.onStand = 0;
    this.message = 'Press Start to reset the cell';
    this.inImg = new Uint8Array(16); this.outImg = new Uint8Array(16);
    this.linkOk = false;
  }

  command(c) {
    const n = c.cmd;
    this.ev.log(this.user, n + (c.n ? ` ${c.n}` : '') + (c.on !== undefined ? ` ${c.on ? 'on' : 'off'}` : ''));
    if (n === 'start') {
      if (this.state === 'Stopped') { this.state = 'Resetting'; this.rst = 0; this.cm.reset = true; }   // clears a latched CM error first
      else if (this.state === 'Idle') { this.state = 'Execute'; this.seq = 0; }
      else if (this.state === 'Held') this.state = 'Execute';
    } else if (n === 'stop' && this.state !== 'Aborted') { this.state = 'Stopping'; this.auto = false; this.cmd = 0; }
    else if (n === 'hold' && this.state === 'Execute') this.state = 'Held';
    else if (n === 'clear' && this.state === 'Aborted') this.state = 'Clearing';
    else if (n === 'ack') this.ev.ackAll();
    else if (n === 'confirm_parts') this.confirm = true;
    else if (n === 'place' && this.state === 'Execute' && this.seq === 0) { this.cmd = c.n; this.auto = false; }
    else if (n === 'return' && this.state === 'Execute' && this.seq === 0) { this.cmd = 4; this.auto = false; }
    else if (n === 'auto') this.auto = !!c.on;
    else if (n === 'robot_reset') this.cm.reset = true;
  }

  /** inImg: robot -> PLC (16 bytes), outImg: PLC -> robot (written), linkOk: link alive */
  scan(inImg, outImg, linkOk) {
    this.inImg.set(inImg); this.linkOk = linkOk;
    const cm = this.cm;
    cm.enable = ['Resetting', 'Idle', 'Execute', 'Held', 'Stopping'].includes(this.state);
    cm.hold = this.state === 'Held';
    cm.scan(inImg, outImg, linkOk);
    cm.reset = false;                 // a reset request is a one-scan pulse; unit() may set the next one
    this.unit();
    this.ev.set('010109', point(inImg, UO.HELD) === 1 && cm.startStep === 50);   // only while the program runs
    this.outImg.set(outImg);
  }

  alarm(id) {
    this.ev.set(id, true);
    if (!['Aborting', 'Aborted', 'Clearing', 'Stopped'].includes(this.state)) { this.state = 'Aborting'; this.auto = false; }
    this.message = EVENTS[id][1];
  }

  unit() {
    const cm = this.cm, st = this.state;
    if (cm.error && !cm.lastReset && ['Resetting', 'Execute', 'Held'].includes(st)) this.alarm(st === 'Resetting' ? cm.event : '010006');
    if (this.state === 'Resetting') this.resetting();
    else if (this.state === 'Execute') this.execute();
    else if (this.state === 'Held') this.message = 'Held: press Start to continue';
    else if (this.state === 'Stopping') { cm.execute = false; if (cm.caseStep === 0) { this.state = 'Stopped'; this.message = 'Stopped. Press Start to reset the cell'; } }
    else if (this.state === 'Aborting') { cm.execute = false; this.seq = 0; this.job = []; this.state = 'Aborted'; }
    else if (this.state === 'Aborted') {
      const unack = this.ev.items.some((e) => e.cls === 'A' && !e.ack);
      this.message = unack ? 'Aborted: remove the cause and acknowledge the alarms, then Clear' : 'Aborted: press Clear';
    } else if (this.state === 'Clearing') {
      if (this.ev.items.some((e) => e.cls === 'A' && !e.ack)) { this.state = 'Aborted'; return; }
      cm.reset = true;
      for (const id of ['010001', '010002', '010004', '010005', '010006']) this.ev.set(id, false);
      this.state = 'Stopped'; this.message = 'Cleared. Press Start to reset the cell';
    }
  }

  resetting() {
    const cm = this.cm;
    if (this.rst === 0) { cm.reset = true; cm.execute = false; this.rst = 10; this.message = 'Resetting: starting the robot program'; }
    else if (this.rst === 10 && cm.ready) { cm.case = 1; cm.param = 0; cm.execute = true; this.rst = 20; this.message = 'Resetting: robot initialises'; }
    else if (this.rst === 20 && cm.done) {
      cm.execute = false;
      if (cm.result === 1) this.rst = 30; else this.alarm(cm.result === 3 ? '010002' : '010004');
    } else if (this.rst === 30) {
      if (this.confirm) { this.confirm = false; this.loc = [1, 1, 1]; }
      const known = this.loc.every((x) => x === 1 || x === 2);
      this.ev.set('010003', !known);
      if (known) { this.state = 'Idle'; this.message = 'Ready. Press Start to run'; }
      else this.message = 'Put all parts in their slots and confirm';
    }
  }

  plan(cmd) {
    this.onStand = this.loc.indexOf(2) + 1;
    const job = [];
    if ((cmd >= 1 && cmd <= 3 && cmd !== this.onStand) || (cmd === 4 && this.onStand)) {
      if (this.onStand) job.push([30, 0], [40, this.onStand]);
      if (cmd <= 3) job.push([10, cmd], [20, 0]);
      job.push([90, 0]);
    }
    if (job.length) {
      this.job = job; this.jobIdx = 0; this.seq = 10; this.jobT0 = now();
      this.jobTitle = cmd <= 3 ? `${PARTS[cmd - 1]} to stand` : `${PARTS[this.onStand - 1]} to rack`;
    }
  }

  execute() {
    const cm = this.cm;
    if (this.seq === 0) {
      cm.execute = false;
      let cmd = this.cmd; this.cmd = 0;
      if (!cmd && this.auto) {
        if (!this.autoT) this.autoT = now();
        if (now() - this.autoT >= 1) { this.autoT = 0; cmd = (this.loc.indexOf(2) + 1) % 3 + 1; }
      }
      if (cmd) this.plan(cmd);
      this.message = this.auto ? 'Running: auto cycle' : 'Running: choose a cylinder';
    } else if (this.seq === 10 && cm.ready) {
      [cm.case, cm.param] = this.job[this.jobIdx]; cm.execute = true; this.seq = 20;
    } else if (this.seq === 20 && cm.done) {
      cm.execute = false;
      if (cm.result === 1) {
        const [c, p] = this.job[this.jobIdx], held = this.loc.indexOf(3) + 1;
        if (c === 10) this.loc[p - 1] = 3;
        else if (c === 20 && held) this.loc[held - 1] = 2;
        else if (c === 30 && this.onStand) this.loc[this.onStand - 1] = 3;
        else if (c === 40 && held) this.loc[held - 1] = 1;
        this.seq = 30;
      } else this.alarm(cm.result === 4 || cm.result === 5 ? '010005' : '010001');
    } else if (this.seq === 30 && !cm.done) {
      this.jobIdx += 1;
      if (this.jobIdx >= this.job.length) { this.lastJob = `${this.jobTitle}, ${(now() - this.jobT0).toFixed(1)} s`; this.seq = 0; this.job = []; }
      else this.seq = 10;
    }
  }

  snapshot() {
    const i = this.inImg, o = this.outImg, cm = this.cm, ev = this.ev.items;
    const light = ['Aborting', 'Aborted'].includes(this.state) ? 'red'
      : ['Held', 'Resetting', 'Stopping', 'Clearing'].includes(this.state) || ev.some((e) => !e.out && e.cls === 'W') ? 'yellow'
        : this.state === 'Execute' ? 'green' : 'off';
    const uo = (n) => point(i, n) === 1;
    return {
      time: stamp(), user: this.user, state: this.state, mode: 'Production', function: this.auto ? 'Auto cycle' : 'Single jobs',
      message: this.message, auto: this.auto, light,
      parts: this.loc.map((x, k) => ({ name: PARTS[k], loc: LOC[x] })),
      job: { title: this.job.length ? this.jobTitle : '', idx: this.jobIdx, steps: this.job.map(([c, p]) => ({ case: c, name: CASE_NAMES[c] + (p ? ` ${p}` : '') })) },
      lastJob: this.lastJob,
      cm: { ready: cm.ready, busy: cm.busy, error: cm.error, event: cm.event, case: cm.busy ? cm.case : 0, caseName: cm.busy ? CASE_NAMES[cm.case] : '', step: cm.step, startStep: cm.startStep },
      io: {
        connected: this.linkOk, progrun: uo(UO.PROGRUN), cmdenbl: uo(UO.CMDENBL), fault: uo(UO.FAULT), held: uo(UO.HELD), snack: uo(UO.SNACK),
        do: [1, 2, 3, 4, 5].map((n) => point(i, DO(n)) === 1), go1: word(i, GO1), go2: word(i, GO2), go3: word(i, GO3),
        di1: point(o, DI(1)) === 1, di2: point(o, DI(2)) === 1, gi1: word(o, GI1), gi2: word(o, GI2),
        enbl: point(o, UI.ENBL) === 1, pnstrobe: point(o, UI.PNSTROBE) === 1, prodStart: point(o, UI.PROD_START) === 1,
        hex: { toRobot: [...o].map((b) => b.toString(16).padStart(2, '0')).join(' '), fromRobot: [...i].map((b) => b.toString(16).padStart(2, '0')).join(' ') },
      },
      events: ev.slice(0, 60), active: ev.filter((e) => !e.out).length, unack: ev.filter((e) => !e.ack).length, audit: this.ev.audit.slice(0, 60),
    };
  }
}
