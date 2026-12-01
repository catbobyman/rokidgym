<script def>
{
  "navigationBarTitleText": "动作库"
}
</script>

<script setup>
import { PARTS, LEVELS } from '../../lib/data.js';
import { MOVES } from '../../lib/moves.js';
import { createGridNav } from '../../lib/gridnav.js';

// 动作库：按 部位 × 难度 筛选，每格 3 个动作。
// 镜腿操作：向前滑 = 下一个动作；向后滑 = 上一个；到底再向前 = 切下一个难度；
// 到底再向后 = 切上一个难度；单击 = 选中加入方案（返回编排页）。
export default {
  data: {
    part: '全身', level: '入门', cells: [], idx: 0, hint: '',
    pageText: '', pageCls: '',
  },

  onLoad(query) {
    this.picked = query.picked ? query.picked.split(',') : [];
    this.nav = createGridNav(PARTS, LEVELS, (part, level) => this.moves(part, level).length,
      { part: query.part || '全身', level: query.level || '入门' });
    this.refresh();
  },

  moves(part, level) {
    return Object.entries(MOVES).filter(([, m]) => m.part === (part || this.nav.part()) && m.level === (level || this.nav.level()));
  },

  refresh() {
    const cells = this.moves().map(([slug, m], i) => ({
      slug, name: m.name, cue: m.cue, cls: i === this.nav.index() ? 'cell focused' : 'cell',
      picked: this.picked.includes(slug) ? ' ✓' : '',
    }));
    this.setData({ cells, pageText: `${PARTS.indexOf(this.nav.part()) + 1}/${PARTS.length} ${this.nav.part()} · ${this.nav.level()}`,
      pageCls: this.nav.level() === '入门' ? 'page lv1' : this.nav.level() === '中等' ? 'page lv2' : 'page lv3' });
  },

  step(d) { this.nav.step(d); this.refresh(); },

  pick() {
    const slug = this.moves()[this.nav.index()][0];
    const i = this.picked.indexOf(slug);
    if (i >= 0) this.picked.splice(i, 1); else this.picked.push(slug);
    this.refresh();
  },

  onKeyUp(event) {
    const c = event.code;
    if (c === 'ArrowUp' || c === 'ArrowRight') { this.step(1); event.preventDefault(); }
    else if (c === 'ArrowDown' || c === 'ArrowLeft') { this.step(-1); event.preventDefault(); }
    else if (c === 'Enter') { this.pick(); event.preventDefault(); }
    else if (c === 'Backspace') {
      event.preventDefault();
      const pages = getCurrentPages();
      const prev = pages[pages.length - 2];
      if (prev && prev.setPicked) prev.setPicked(this.picked);
      wx.navigateBack();
    }
  },
};
</script>

<page>
  <view class="container">
    <text class="page {{pageCls}}">{{pageText}}</text>
    <view class="cells">
      <view ink:for="{{cells}}" ink:key="slug" class="{{item.cls}}">
        <text class="name">{{item.name}}{{item.picked}}</text>
      </view>
    </view>
    <text class="hint">滑动选动作 · 到边再滑切难度/部位 · 单击加入 · 双击完成</text>
  </view>
</page>

<style>
.container { display: flex; flex-direction: column; height: 100vh; padding: 10px 18px; box-sizing: border-box; background: #000; }
.page { color: #40FF5E; font-size: 12px; line-height: 16px; margin: 2px 0 10px; }
.page.lv1 { opacity: 1; } .page.lv2 { opacity: 0.8; } .page.lv3 { opacity: 0.6; }
.cells { flex: 1; display: flex; flex-direction: column; gap: 8px; justify-content: center; }
.cell { padding: 10px 12px; border: 1px solid #40FF5E; border-radius: 8px; opacity: 0.4; }
.cell.focused { opacity: 1; }
.name { color: #40FF5E; font-size: 15px; line-height: 20px; }
.hint { color: #40FF5E; opacity: 0.5; font-size: 10px; line-height: 14px; text-align: center; margin-top: 6px; }
</style>
