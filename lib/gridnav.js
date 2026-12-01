// 动作库导航：5 部位 × 3 难度 × N 动作的网格，用前后两个方向遍历。
// 到动作边界 → 切难度；到难度边界 → 切部位；整个网格到头 → 不动。
export function createGridNav(parts, levels, countOf, start) {
  const s = { pi: parts.indexOf(start.part), li: levels.indexOf(start.level), idx: 0 };
  return {
    state: s,
    part: () => parts[s.pi], level: () => levels[s.li], index: () => s.idx,
    step(d) {
      const n = countOf(parts[s.pi], levels[s.li]);
      if (s.idx + d >= 0 && s.idx + d < n) { s.idx += d; return true; }
      if (s.li + d >= 0 && s.li + d < levels.length) { s.li += d; }
      else if (s.pi + d >= 0 && s.pi + d < parts.length) { s.pi += d; s.li = d > 0 ? 0 : levels.length - 1; }
      else return false;
      s.idx = d > 0 ? 0 : countOf(parts[s.pi], levels[s.li]) - 1;
      return true;
    },
  };
}

if (typeof module !== 'undefined') module.exports = { createGridNav };
