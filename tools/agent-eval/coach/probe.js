import { IDS } from '../../ids.js';
import { CASES as MAIN, LOOP, EXTRA, CTX, matches } from '../../scenarios.js';
import { instructions, toolSpecs, checkCall } from '../../rules/tools.js';
import { pickCall } from '../../platform/model.js';

const CASES=MAIN.concat(LOOP,EXTRA).filter(c=>IDS.includes(c.id));
export default {
  data: { status: '现场口语 · 单击开始', line1: '', line2: '', line3: '', rows: [], pos: '', btnText: '开始' },
  onLoad() { this.out = []; this.from = 0; },
  async start() {
    if (this.running) return;
    this.running = true;
    this.out = [];
    this.from = 0;
    let pass = 0, errors = 0;
    for (const c of CASES) {
      const ctx = CTX[c.at];
      const start = Date.now();
      const r = await pickCall(instructions(ctx), c.say, toolSpecs(ctx)).result;
      const ms = Date.now() - start;
      const ok = !r.err && matches(checkCall(r.call,ctx), r.text,c.want);
      if (ok) pass++;
      if (r.err) errors++;
      const row = [c.id, ms, r.call || r.text, r.err];
      console.log('FIELD ' + JSON.stringify(row));
      const info = r.call ? r.call.name + ' ' + JSON.stringify(r.call.args) : r.err || r.text;
      this.out.push({ id:c.id, a:c.id + (ok?' + ':' × ') + ms + ' ' + c.say, b:info, row });
      this.setData({ status: this.out.length+'/'+CASES.length+'  通过 '+pass+'  异常 '+errors, line1:c.say, line2:info, btnText:'运行中' });
      if (this.out.length === 3 && errors === 3) break;
    }
    console.log('FIELDALL ' + JSON.stringify(this.out.map(x=>x.row)));
    this.running = false;
    this.setData({ line1:'前后滑查看明细',line2:'',btnText:'重跑' });
    this.list();
  },
  list() { this.setData({rows:this.out.slice(this.from,this.from+4),pos:String(this.from+1)}); },
  turn(dir) {
    if (this.running) return;
    this.from = Math.max(0,Math.min(this.out.length-1,this.from+dir*4));
    this.list();
  },
  tapStart() { this.start(); },
  tapNext() { this.turn(1); },
  tapPrev() { this.turn(-1); },
  onKeyUp(e) {
    if (e.code === 'Enter') this.start();
    else this.turn(e.code === 'ArrowUp'?1:-1);
    e.preventDefault();
  },
};
