/* 公共工具：随机数、缓动、调色板、时间轴、烟花与流星的确定性排程 */
(function () {
  const U = {};

  U.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.hash = function (a, b, c) {
    let h = (a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 2147483647;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return ((h >>> 0) % 1000003) / 1000003;
  };
  U.clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smooth = (a, b, x) => { const t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  U.easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  U.easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  U.easeInOutSine = t => -(Math.cos(Math.PI * t) - 1) / 2;
  U.easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  U.hex = h => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  // 主题色：针叶深色 / 针叶亮色 / 彩带光色
  U.PALETTES = {
    green:    { name: '经典绿',   dot: '#3fcf86', base: '#1c7d50', light: '#86dcae', ribbon: '#ffc76a' },
    ice:      { name: '冰蓝',     dot: '#8fd3ff', base: '#2a7fae', light: '#9fdcf5', ribbon: '#8fd6ff' },
    sakura:   { name: '樱花粉',   dot: '#f4a6c8', base: '#b8577f', light: '#f3b4cf', ribbon: '#ff9fca' },
    champagne:{ name: '香槟金',   dot: '#f6cf6a', base: '#9c7a3a', light: '#e9cf94', ribbon: '#ffd27a' },
    mint:     { name: '薄荷绿',   dot: '#7ee6c4', base: '#22957a', light: '#93e6c8', ribbon: '#86f0cd' },
    lavender: { name: '薰衣草紫', dot: '#b9a2f5', base: '#6a55b8', light: '#c3b2f2', ribbon: '#b9a0ff' },
    berry:    { name: '莓红',     dot: '#f2707c', base: '#a8394a', light: '#ec9ea7', ribbon: '#ff7f8c' },
  };
  // 随机模式循环顺序（参考视频：绿→冰蓝→薄荷→紫→粉→红→金→绿…）
  U.CYCLE = ['green', 'ice', 'mint', 'lavender', 'sakura', 'berry', 'champagne'];
  U.CYCLE_START = 14.5;
  U.CYCLE_HOLD = 0.85;
  U.CYCLE_FADE = 0.55;

  U.colorAt = function (mode, t) {
    if (mode !== 'random') return { a: mode, b: mode, mix: 0, idx: -1 };
    if (t < U.CYCLE_START) return { a: 'green', b: 'green', mix: 0, idx: -1 };
    const per = U.CYCLE_HOLD + U.CYCLE_FADE;
    const k = (t - U.CYCLE_START) / per;
    const i = Math.floor(k);
    const f = (k - i) * per;
    return { a: U.CYCLE[i % U.CYCLE.length], b: U.CYCLE[(i + 1) % U.CYCLE.length], mix: U.smooth(U.CYCLE_HOLD, per, f), idx: i };
  };

  // ===== 主时间轴（秒），按参考视频节奏 =====
  U.T = {
    portal0: 0.0, portal1: 2.6,          // 地面细光环扩散
    starForm0: 0.1, starForm1: 2.1,      // 粒子流汇聚成星
    starMove0: 2.8, starMove1: 6.9,      // 星星升到树顶并缩小
    ring0: 1.3, ring1: 3.6,              // 地面星环展开
    tree0: 3.5, tree1: 7.6,              // 树从雾中自下而上凝结
    ribbon0: 2.5, ribbon1: 7.9,          // 金色彩带：外圈扫过后收紧缠绕
    orn0: 8.3, orn1: 10.6,               // 挂饰从四周飞上树
    bulbs0: 9.6, bulbs1: 11.0,           // 灯串
    text0: 10.9,                          // 左侧文字
    fw0: 7.6,                             // 烟花
    meteor0: 3.2,
    pan0: 7.0, pan1: 12.5,               // 镜头平移，树移到中间偏右
  };

  // ===== 烟花 =====
  U.FW_SLOTS = 3;
  U.FW_PERIOD = 4.5;
  U.FW_LIFE = 2.6;
  const FW_RANDOM = ['#ffffff', '#fff4dc', '#ffe0a0', '#ffd0e4', '#cfe8ff', '#e2d6ff', '#ffffff', '#ffe9c0'];
  U.fireworkSlot = function (slot, t, colorMode) {
    const off = U.T.fw0 + slot * (U.FW_PERIOD / U.FW_SLOTS) + slot * 0.21;
    if (t < off) return null;
    const n = Math.floor((t - off) / U.FW_PERIOD);
    const lt = (t - off) - n * U.FW_PERIOD;
    if (lt > U.FW_LIFE + 1.2) return null;
    return U.fireworkParams(slot, n, lt, colorMode);
  };
  U.fireworkParams = function (slot, n, lt, colorMode) {
    const r = k => U.hash(slot * 7 + 3, n * 13 + 1, k);
    const left = (slot + n) % 2 === 0;
    const cx = left ? -12.5 + r(1) * 6.5 : 9.5 + r(1) * 6.5;
    const cy = 11.2 + r(2) * 3.6;
    const cz = -13 - r(3) * 4;
    const tr = r(6);
    const type = tr < 0.4 ? 0 : tr < 0.6 ? 1 : tr < 0.8 ? 2 : 3; // 0 蒲公英 1 圆环 2 雪花 3 金柳
    let c1, c2;
    if (colorMode === 'random') {
      c1 = FW_RANDOM[Math.floor(r(4) * FW_RANDOM.length)];
      c2 = FW_RANDOM[Math.floor(r(5) * FW_RANDOM.length)];
    } else {
      const p = U.PALETTES[colorMode];
      const pick = [p.ribbon, p.light, '#ffffff', '#fff1d6'];
      c1 = pick[Math.floor(r(4) * pick.length)];
      c2 = pick[Math.floor(r(5) * pick.length)];
    }
    if (type === 3) { c1 = '#ffd58a'; c2 = '#fff0c8'; }
    return { lt, center: [cx, cy, cz], c1, c2, type, tilt: (r(8) - 0.5) * 0.9, size: 0.85 + r(9) * 0.35 };
  };

  // ===== 流星（屏幕空间，x 为宽高比空间） =====
  U.METEOR_SLOTS = 2;
  U.METEOR_PERIODS = [6.7, 9.3];
  U.METEOR_DUR = 1.5;
  U.meteorSlot = function (slot, t) {
    const off = U.T.meteor0 + slot * 3.1;
    if (t < off) return null;
    const P = U.METEOR_PERIODS[slot];
    const n = Math.floor((t - off) / P);
    const lt = (t - off) - n * P;
    if (lt > U.METEOR_DUR + 0.6) return null;
    const r = k => U.hash(slot * 11 + 5, n * 17 + 3, k);
    const dir = r(1) < 0.5 ? -1 : 1;
    const ang = 0.38 + r(4) * 0.3;
    return {
      x0: dir < 0 ? 0.55 + r(2) * 0.4 : 0.05 + r(2) * 0.4, y0: 0.80 + r(3) * 0.16,
      dx: Math.cos(ang) * dir, dy: -Math.sin(ang), len: 0.30 + r(5) * 0.14, prog: lt / U.METEOR_DUR,
    };
  };

  // ===== 雪橇 =====
  U.SLEIGH_START = 1.5;
  U.SLEIGH_PERIOD = 17;
  U.SLEIGH_DUR = 9.5;

  window.U = U;
})();
