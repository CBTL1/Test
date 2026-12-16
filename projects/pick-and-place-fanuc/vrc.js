// Virtual robot controller: the R-30iB Plus as the PLC sees it over PROFINET, on the 16 + 16 byte images
// (fanuc-program/README.md "PROFINET map"). No DOM: runs in the browser with the 3D twin as case runner, and in
// node (fanuc-program/plcview/fake_karel.mjs) with a timed runner. Version 0.1.0.
//
// Remote operation (UOP): CMDENBL needs ENBL, *IMSTP, *HOLD and *SFSPD; *HOLD off holds the robot; CSTOPI ends the
// program; FAULT_RESET clears a fault; PNSTROBE latches the PNS number (only 1 = PNS0001 exists) and answers with
// SNO + SNACK; PROD_START (falling edge) starts the selected program. PNS0001 then runs CASEWAIT, the case and
// CASEEND exactly like the TP programs.
//
// runner: { startCase(case, param, done(result)) -> bool, abort(), setHeld(bool), step, holding(), atHome() }

export const point = (img, n) => (img[(n - 1) >> 3] >> ((n - 1) & 7)) & 1;
export function setPoint(img, n, on) {
  const i = (n - 1) >> 3, m = 1 << ((n - 1) & 7);
  img[i] = on ? img[i] | m : img[i] & ~m;
}
export const word = (img, lo) => img[lo] | (img[lo + 1] << 8);          // FANUC groups: low byte first
export function setWord(img, lo, v) { img[lo] = v & 0xff; img[lo + 1] = (v >> 8) & 0xff; }

// robot inputs (PLC -> robot)
export const UI = { IMSTP: 1, HOLD: 2, SFSPD: 3, CSTOPI: 4, FAULT_RESET: 5, START: 6, HOME: 7, ENBL: 8, PNS1: 9, PNSTROBE: 17, PROD_START: 18 };
export const DI = (n) => 24 + n;
export const GI1 = 4, GI2 = 6;
// robot outputs (robot -> PLC)
export const UO = { CMDENBL: 1, SYSRDY: 2, PROGRUN: 3, PAUSED: 4, HELD: 5, FAULT: 6, ATPERCH: 7, TPENBL: 8, BATALM: 9, BUSY: 10, SNO1: 11, SNACK: 19 };
export const DO = (n) => 24 + n;
export const GO1 = 4, GO2 = 6, GO3 = 8;

export class VirtualController {
  constructor(runner) {
    this.runner = runner;
    this.prog = 'stopped';      // stopped | wait | accepted | run | end | ack
    this.fault = false;
    this.selected = 0;
    this.snack = false;
    this.caseNo = 0;
    this.param = 0;
    this.result = 0;
    this.last = new Uint8Array(16);
  }

  /** One exchange: read the PLC's image `inp`, write the robot's image `out` (both 16 bytes). */
  exchange(inp, out) {
    const ui = (n) => point(inp, n) === 1;
    const rise = (n) => ui(n) && !point(this.last, n);
    const fall = (n) => !ui(n) && point(this.last, n);
    const r = this.runner;

    if (rise(UI.FAULT_RESET)) this.fault = false;
    if (rise(UI.CSTOPI) && this.prog !== 'stopped') { r.abort(); this.prog = 'stopped'; }
    const servo = ui(UI.IMSTP);
    const cmdenbl = ui(UI.ENBL) && servo && ui(UI.HOLD) && ui(UI.SFSPD) && !this.fault;
    const held = !ui(UI.HOLD) || !servo;
    r.setHeld(held && this.prog !== 'stopped');

    // PNS: select on PNSTROBE, acknowledge while it is on, start on the falling edge of PROD_START
    if (rise(UI.PNSTROBE) && cmdenbl) {
      let n = 0;
      for (let k = 0; k < 8; k++) n |= point(inp, UI.PNS1 + k) << k;
      this.selected = n === 1 && this.prog === 'stopped' ? 1 : 0;
    }
    this.snack = ui(UI.PNSTROBE) && this.selected === 1;
    if (fall(UI.PROD_START) && cmdenbl && this.selected === 1 && this.prog === 'stopped') this.prog = 'wait';

    // PNS0001: CASEWAIT, the case, CASEEND
    out.fill(0);
    const di = (n) => point(inp, DI(n)) === 1;
    switch (this.prog) {
      case 'wait':
        setPoint(out, DO(1), true);
        if (di(1)) {
          this.caseNo = word(inp, GI1); this.param = word(inp, GI2); this.result = 0;
          this.prog = 'accepted';
        }
        break;
      case 'accepted':
        if (!di(1)) {
          const ok = r.startCase(this.caseNo, this.param, (res) => { this.result = res; this.prog = 'end'; });
          if (!ok) { this.result = 2; this.prog = 'end'; } else if (this.prog === 'accepted') this.prog = 'run';
        }
        break;
      case 'end':
        if (di(2)) this.prog = 'ack';
        break;
      case 'ack':
        if (!di(2)) this.prog = 'wait';
        break;
      default:
    }
    const inCase = ['accepted', 'run', 'end'].includes(this.prog);
    if (inCase) setWord(out, GO1, this.caseNo);
    setPoint(out, DO(2), this.prog === 'accepted' || this.prog === 'run');
    setPoint(out, DO(3), this.prog === 'end');
    if (this.prog === 'end') setWord(out, GO2, this.result);
    if (this.prog === 'run' || this.prog === 'end') setWord(out, GO3, r.step);
    setPoint(out, DO(4), r.atHome());
    setPoint(out, DO(5), r.holding());

    const running = this.prog !== 'stopped';
    setPoint(out, UO.CMDENBL, cmdenbl);
    setPoint(out, UO.SYSRDY, servo);
    setPoint(out, UO.PROGRUN, running && !held);
    setPoint(out, UO.PAUSED, running && held);
    setPoint(out, UO.HELD, !ui(UI.HOLD));
    setPoint(out, UO.FAULT, this.fault);
    setPoint(out, UO.ATPERCH, r.atHome());
    setPoint(out, UO.BUSY, this.prog === 'run');
    for (let k = 0; k < 8; k++) setPoint(out, UO.SNO1 + k, (this.selected >> k) & 1);
    setPoint(out, UO.SNACK, this.snack);
    this.last.set(inp);
  }

  /** Test hook: raise a robot fault (UO6) like a servo or collision alarm. */
  raiseFault() { this.fault = true; this.runner.abort(); this.prog = 'stopped'; }
}
