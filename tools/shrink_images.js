// 把原始动作图（tools/sheets/<图名>.png，32 帧单行 6400×200，不进包）压成进包的版本。
// AIX 包上限 2 MiB（官方 skills/aiui-optimize）；原图 118 张就有 16.6 MB，官方 aix optimize 只能压到 12 MB。
//   assets/<图名>.png        雪碧图：隔帧取 16 帧、每帧缩到 CELL px、SHEET_COLORS 色索引 PNG（透明处按黑底压平：小人只摆在黑底的页面上）
//   assets/moves/<图名>.png  动作示意图（图览用）：取一帧、裁掉空边，转 FIGURE_COLORS 色索引 PNG（带透明，摆在深绿卡片上）
// 用法：node tools/shrink_images.js      改了 FRAMES 或 CELL 以后，再跑 tools/gen_moves.py 更新页面里的动画 CSS
// 只用 Node 标准库（fs / zlib），不引图像依赖。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { MOVES } from '../data/moves.js';

const FRAMES = 16;          // 进包的雪碧图每张几帧（原始 32 帧里隔 32/FRAMES 取一帧，时长不变、每帧停得久一点）
const CELL = 160;           // 进包的雪碧图每帧几像素（跟练页的小人显示 190）
const SHEET_COLORS = 64;    // 雪碧图每种颜色数（不含透明）
const FIGURE_COLORS = 96;   // 示意图每种颜色数（不含透明）
const FIGURE_BG = [13, 33, 16];   // 示意图透明处填的颜色：取图览卡片的底色 #0D2110，缩小显示时边缘不出色边

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'tools', 'sheets');
const outDir = path.join(root, 'assets');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const ALPHA_MIN = 12;       // 透明度低于它当作全透明

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const head = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(head), 0);
  return Buffer.concat([len, head, crc]);
}

// ---- 读 PNG：只认 8 位 RGBA、不隔行（原始雪碧图都是这一种）----
function decodeRgbaPng(buf, file) {
  if (!buf.subarray(0, 8).equals(PNG_SIG)) throw new Error(`不是 PNG: ${file}`);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (buf[24] !== 8 || buf[25] !== 6 || buf[28] !== 0) throw new Error(`仅支持 8-bit 非隔行 RGBA PNG: ${file}`);
  const idats = [];
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8);
    if (type === 'IDAT') idats.push(buf.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idats));
  const stride = w * 4, px = Buffer.alloc(h * stride);
  const paeth = (a, b, c) => {
    const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? px[dst + x - 4] : 0;
      const b = y > 0 ? px[dst - stride + x] : 0;
      const c = x >= 4 && y > 0 ? px[dst - stride + x - 4] : 0;
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? ((a + b) >> 1) : paeth(a, b, c);
      px[dst + x] = (raw[src + x] + pred) & 0xFF;
    }
  }
  return { w, h, px };
}

// ---- 量色：中位切分（median cut）把不透明像素的 RGB 归成 maxColors 种；0 号留给透明 ----
function buildPalette(px, maxColors) {
  const hist = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < ALPHA_MIN) continue;
    const key = ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3);
    const bin = hist.get(key);
    if (bin) { bin[0] += px[i]; bin[1] += px[i + 1]; bin[2] += px[i + 2]; bin[3]++; }
    else hist.set(key, [px[i], px[i + 1], px[i + 2], 1]);
  }
  const cols = [...hist.values()].map(([r, g, b, n]) => [r / n, g / n, b / n, n]);
  let boxes = cols.length ? [cols] : [];
  while (boxes.length < maxColors) {
    let best = -1, bestScore = -1, bestAxis = 0;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (box.length < 2) continue;
      let total = 0;
      for (const c of box) total += c[3];
      for (let d = 0; d < 3; d++) {
        let lo = 255, hi = 0;
        for (const c of box) { if (c[d] < lo) lo = c[d]; if (c[d] > hi) hi = c[d]; }
        const score = (hi - lo) * Math.sqrt(total);
        if (score > bestScore && hi - lo > 2) { bestScore = score; best = i; bestAxis = d; }
      }
    }
    if (best < 0) break;
    const box = boxes[best].sort((a, b) => a[bestAxis] - b[bestAxis]);
    const half = box.reduce((s, c) => s + c[3], 0) / 2;
    let acc = 0, split = 1;
    for (let i = 0; i < box.length - 1; i++) { acc += box[i][3]; if (acc >= half) { split = i + 1; break; } }
    boxes.splice(best, 1, box.slice(0, split), box.slice(split));
  }
  return boxes.map((box) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (const c of box) { r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; n += c[3]; }
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  });
}

// px 是 RGBA；透明像素排在 0 号，其余按最近色归号
function encodeIndexedPng(w, h, px, palette, transparentRgb) {
  const pal = [[...transparentRgb], ...palette];
  const trns = Buffer.from([0]);                                    // 只有 0 号透明，其余不透明（解码器对半透明调色板的支持不一致，不用它）
  const cache = new Map(), idx = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (px[o + 3] < ALPHA_MIN) continue;
    const r = px[o], g = px[o + 1], b = px[o + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let near = cache.get(key);
    if (near === undefined) {
      let bestD = Infinity; near = 1;
      for (let p = 1; p < pal.length; p++) {
        const dr = r - pal[p][0], dg = g - pal[p][1], db = b - pal[p][2], d = dr * dr + dg * dg + db * db;
        if (d < bestD) { bestD = d; near = p; }
      }
      cache.set(key, near);
    }
    idx[i] = near;
  }
  // 每行前面一个过滤字节：四种过滤各压一遍，取最小的
  let best = null;
  for (const type of [0, 1, 2, 4]) {
    const raw = Buffer.alloc(h * (w + 1));
    for (let y = 0; y < h; y++) {
      const rowStart = y * (w + 1);
      raw[rowStart] = type;
      for (let x = 0; x < w; x++) {
        const i = y * w + x, v = idx[i];
        const left = x ? idx[i - 1] : 0, up = y ? idx[i - w] : 0, corner = x && y ? idx[i - w - 1] : 0;
        raw[rowStart + 1 + x] = (v - (type === 0 ? 0 : type === 1 ? left : type === 2 ? up : paethByte(left, up, corner))) & 0xFF;
      }
    }
    const data = deflateSync(raw, { level: 9 });
    if (!best || data.length < best.length) best = data;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 3;
  const plte = Buffer.alloc(pal.length * 3);
  pal.forEach(([r, g, b], i) => { plte[i * 3] = r; plte[i * 3 + 1] = g; plte[i * 3 + 2] = b; });
  return Buffer.concat([PNG_SIG, chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('tRNS', trns), chunk('IDAT', best), chunk('IEND', Buffer.alloc(0))]);
}
const paethByte = (a, b, c) => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

// ---- 雪碧图：隔帧取 FRAMES 帧，每帧双线性缩到 CELL 像素；半透明的边按黑底压平（小人只在黑底页面上显示）----
function shrinkSheet(img) {
  const srcFrames = Math.floor(img.w / img.h), step = srcFrames / FRAMES;
  const size = img.h, out = Buffer.alloc(FRAMES * CELL * CELL * 4);
  for (let f = 0; f < FRAMES; f++) {
    const offsetX = Math.floor(f * step) * size;
    for (let y = 0; y < CELL; y++) {
      const sy = (y + 0.5) * size / CELL - 0.5, y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(size - 1, y0 + 1), wy = Math.max(0, sy - y0);
      for (let x = 0; x < CELL; x++) {
        const sx = (x + 0.5) * size / CELL - 0.5, x0 = Math.max(0, Math.floor(sx)), x1 = Math.min(size - 1, x0 + 1), wx = Math.max(0, sx - x0);
        const i00 = (y0 * img.w + offsetX + x0) * 4, i10 = (y0 * img.w + offsetX + x1) * 4, i01 = (y1 * img.w + offsetX + x0) * 4, i11 = (y1 * img.w + offsetX + x1) * 4;
        const w00 = (1 - wx) * (1 - wy), w10 = wx * (1 - wy), w01 = (1 - wx) * wy, w11 = wx * wy;
        const a = img.px[i00 + 3] * w00 + img.px[i10 + 3] * w10 + img.px[i01 + 3] * w01 + img.px[i11 + 3] * w11;
        const o = (y * FRAMES * CELL + f * CELL + x) * 4;
        if (a < ALPHA_MIN) continue;                                // 全透明，留 0
        for (let c = 0; c < 3; c++) {
          const premul = img.px[i00 + c] * img.px[i00 + 3] * w00 + img.px[i10 + c] * img.px[i10 + 3] * w10 + img.px[i01 + c] * img.px[i01 + 3] * w01 + img.px[i11 + c] * img.px[i11 + 3] * w11;
          out[o + c] = Math.min(255, Math.round(premul / 255));    // 按 255 除：颜色已经是「乘过透明度」的，摆在黑底上和原来的半透明一样
        }
        out[o + 3] = 255;
      }
    }
  }
  return { w: FRAMES * CELL, h: CELL, px: out };
}

// ---- 示意图：取哪一帧。和第一帧剪影差得最多的四分之一帧（第 8 / 16 / 24 帧）是动作做到位的那一下；左右轮换的取第 8 帧；基本不动的取第 0 帧 ----
const solid = (img, frame, x, y) => img.px[(y * img.w + frame * img.h + x) * 4 + 3] > ALPHA_MIN;
function silhouetteDiff(img, f1, f2) {
  let diff = 0;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.h; x++) if (solid(img, f1, x, y) !== solid(img, f2, x, y)) diff++;
  return diff;
}
function pickFrame(img) {
  const d8 = silhouetteDiff(img, 0, 8), d16 = silhouetteDiff(img, 0, 16);
  if (Math.max(d8, d16) < 250) return 0;
  return d16 >= d8 * 0.8 ? 16 : 8;
}
// 取一帧，裁掉透明空边（留 2 像素），半透明边按图览卡片底色 FIGURE_BG 混合（避免缩小出现灰边）
function cropFigure(img, frame) {
  const s = img.h, stride = img.w * 4, offsetX = frame * s;
  let left = s, top = s, right = -1, bottom = -1;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    if (img.px[y * stride + (offsetX + x) * 4 + 3] > 30) {
      if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
    }
  }
  if (right < left) { left = 0; top = 0; right = s - 1; bottom = s - 1; }
  else { left = Math.max(0, left - 2); top = Math.max(0, top - 2); right = Math.min(s - 1, right + 2); bottom = Math.min(s - 1, bottom + 2); }
  const w = right - left + 1, h = bottom - top + 1, out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (top + y) * stride + (offsetX + left + x) * 4, di = (y * w + x) * 4;
      const a = img.px[si + 3];
      if (a < ALPHA_MIN) continue;
      for (let c = 0; c < 3; c++) out[di + c] = Math.round((img.px[si + c] * a + FIGURE_BG[c] * (255 - a)) / 255);
      out[di + 3] = 255;
    }
  }
  return { w, h, px: out };
}

// ---- 跑 ----
fs.mkdirSync(path.join(outDir, 'moves'), { recursive: true });
const sprites = [...new Set(Object.values(MOVES).filter((m) => m.hasSprite && m.sprite).flatMap((m) => [m.sprite, m.spriteR]).filter(Boolean))];
const figureSet = new Set(Object.values(MOVES).filter((m) => m.hasSprite && m.sprite).map((m) => m.sprite));
let sheetBytes = 0, figureBytes = 0;
for (const sprite of sprites) {
  const file = path.join(srcDir, `${sprite}.png`);
  const img = decodeRgbaPng(fs.readFileSync(file), file);
  const sheet = shrinkSheet(img);
  const sheetPng = encodeIndexedPng(sheet.w, sheet.h, sheet.px, buildPalette(sheet.px, SHEET_COLORS), [0, 0, 0]);
  fs.writeFileSync(path.join(outDir, `${sprite}.png`), sheetPng);
  sheetBytes += sheetPng.length;
  if (figureSet.has(sprite)) {
    const fig = cropFigure(img, pickFrame(img));
    const figPng = encodeIndexedPng(fig.w, fig.h, fig.px, buildPalette(fig.px, FIGURE_COLORS), FIGURE_BG);
    fs.writeFileSync(path.join(outDir, 'moves', `${sprite}.png`), figPng);
    figureBytes += figPng.length;
  }
}
console.log(`assets: ${sprites.length} 张雪碧图(${FRAMES}帧 ${CELL}px) ${(sheetBytes / 1048576).toFixed(3)} MiB + ${figureSet.size} 张示意图 ${(figureBytes / 1024).toFixed(1)} KiB`);
