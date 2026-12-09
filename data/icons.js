// 图标名 -> 字符。由 tools/gen_fonts.py 从 assets/fonts/rokidgym-icons.ttf 生成，别手改。
// 页面里用 <text class="ic">{{icon}}</text> 显示；class ic 写了 font-family: 'Rokidgym Icons'。
export const ICONS = {
  'play': '\uE3D0',
  'pause': '\uE39E',
  'folders': '\uE260',
  'clock': '\uE19A',
  'list-bullets': '\uE2F2',
  'barbell': '\uE0B6',
  'microphone': '\uE326',
  'pencil-simple': '\uE3B4',
  'timer': '\uE492',
  'check': '\uE182',
  'x': '\uE4F6',
  'arrow-left': '\uE058',
  'arrow-right': '\uE06C',
  'skip-forward': '\uE5A6',
};

// 没登记的图标名给空串，页面上就不显示图标（不会崩）
export const iconOf = (name) => ICONS[name] || '';
