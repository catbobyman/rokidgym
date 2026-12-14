// 从 32 帧单行动作雪碧图（assets/<sprite>.png）裁出单张动作示意图到 assets/moves/<sprite>.png。
// 用法：node tools/gen_move_figures.js
// 只用 Node 标准库（fs / zlib），不引图像依赖。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { MOVES } from '../data/moves.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'assets');
const outDir = path.join(srcDir, 'moves');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
const ALPHA_MIN = 30;
const PAD = 2;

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

function encodeRgbaPng(w, h, px) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const stride = w * 4, raw = Buffer.alloc(h * (stride + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    px.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([PNG_SIG, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function silhouetteDiff(img, f1, f2) {
  const s = img.h, stride = img.w * 4;
  let diff = 0;
  for (let y = 0; y < s; y++) {
    const row = y * stride;
    for (let x = 0; x < s; x++) {
      if ((img.px[row + (f1 * s + x) * 4 + 3] > ALPHA_MIN) !== (img.px[row + (f2 * s + x) * 4 + 3] > ALPHA_MIN)) diff++;
    }
  }
  return diff;
}

// 对称往复动作第 16 帧在幅值顶点，左右交替动作第 16 帧回到中立、第 8 帧在一侧顶点，静态保持取第 0 帧。
function pickFrame(img) {
  const frames = Math.floor(img.w / img.h);
  if (frames < 17) return 0;
  const d8 = silhouetteDiff(img, 0, 8), d16 = silhouetteDiff(img, 0, 16);
  if (Math.max(d8, d16) < 250) return 0;
  return d16 >= d8 * 0.8 ? 16 : 8;
}

function cropFrame(img, frame) {
  const side = img.h, stride = img.w * 4, offsetX = frame * side;
  let left = side, top = side, right = -1, bottom = -1;
  for (let y = 0; y < side; y++) {
    const row = y * stride;
    for (let x = 0; x < side; x++) {
      if (img.px[row + (offsetX + x) * 4 + 3] > ALPHA_MIN) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < left || bottom < top) { left = 0; top = 0; right = side - 1; bottom = side - 1; }
  else {
    left = Math.max(0, left - PAD); top = Math.max(0, top - PAD);
    right = Math.min(side - 1, right + PAD); bottom = Math.min(side - 1, bottom + PAD);
  }
  const cropW = right - left + 1, cropH = bottom - top + 1;
  const out = Buffer.alloc(cropW * cropH * 4);
  for (let y = 0; y < cropH; y++) {
    const srcStart = (top + y) * stride + (offsetX + left) * 4;
    img.px.copy(out, y * cropW * 4, srcStart, srcStart + cropW * 4);
  }
  return encodeRgbaPng(cropW, cropH, out);
}

fs.mkdirSync(outDir, { recursive: true });
const sprites = [...new Set(Object.values(MOVES).filter((m) => m.hasSprite && m.sprite).map((m) => m.sprite))];
const counts = { 0: 0, 8: 0, 16: 0 };
let totalBytes = 0;
for (const sprite of sprites) {
  const file = path.join(srcDir, `${sprite}.png`);
  const img = decodeRgbaPng(fs.readFileSync(file), file);
  const frame = pickFrame(img);
  counts[frame] = (counts[frame] || 0) + 1;
  const png = cropFrame(img, frame);
  fs.writeFileSync(path.join(outDir, `${sprite}.png`), png);
  totalBytes += png.length;
}
console.log(`assets/moves: ${sprites.length} 张, ${(totalBytes / 1024).toFixed(1)} KiB (帧分布: ${JSON.stringify(counts)})`);
