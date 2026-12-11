/* 2D 叠加层：左侧代码墙、左侧 Merry Christmas、可选头像祝福、麋鹿雪橇 */
(function () {
  const T = U.T;
  const CODE_SRC = `export function makeTree(root, cfg, height, preview) {
  const c = cfg.tree, H = c.height, R = c.radius, r = random(cfg.seed), p = [], traits = [], births = [], tips = [], dust = [];
  const density = c.needleDensity * (preview ? cfg.preview.needleDensity : 1);
  function grain(v, birth, anchor, material, light) {
    p.push(v.x, v.y, v.z); births.push(birth, anchor); traits.push(material, light, r(), r());
  }
  for (let i = 0; i < Math.ceil(3900 * density); i++) {
    const h = r(), a = r() * TAU, width = .081 * (1 - h) + .01;
    grain(V(Math.cos(a) * width, h * H, Math.sin(a) * width), h * .89, h * H, .03, .2 + .5 * r());
  }
  function fan(a, b, thickness, birth, anchor, frost) {
    const axis = b.clone().sub(a), length = axis.length(), dir = axis.clone().normalize(), side = V(-dir.z, 0, dir.x).normalize();
    const n = Math.max(8, Math.round(length * 78 * density));
    for (let k = 0; k < n; k++) {
      const u = (k + r()) / n, angle = k * 2.39996 + r() * .48, spread = thickness * (.52 + .6 * r()) * (1 - .52 * u);
      const at = a.clone().addScaledVector(axis, u); at.y += .024 * Math.sin(Math.PI * u);
      const needle = dir.clone().multiplyScalar(spread * (.66 + .46 * r())).addScaledVector(side, spread * Math.sin(angle));
      needle.y += spread * (.31 + .72 * Math.cos(angle));
      const snowy = frost && Math.cos(angle) > .83 && u > .18;
      for (let j = 0; j < 3; j++) {
        const s = (j + r()) / 3, pt = at.clone().addScaledVector(needle, s);
        grain(pt, birth + .083 * u + .018 * s, anchor, snowy ? 7.76 + .12 * r() : .17 + .42 * r(), .24 + .48 * s + .28 * r());
      }
    }
  }
  for (let l = 0; l < c.layers; l++) {
    const level = l / (c.layers - 1), h = .36 * level + .49, phase = l * 2.39996 + r() * .55;
    const count = Math.max(6, Math.floor(5 + len * 5.0));
    for (let k = 0; k < count; k++) for (const sign of [-1, 1]) {
      const u = (k + .5 + r() * .25) / count, start = at(u), s = (.14 + .31 * len) * (1 - .56 * u) * (.79 + .39 * r());
      const end = start.clone().addScaledVector(f, s * (.47 + .27 * u)).addScaledVector(cross, s * sign * (.84 - .38 * u));
      end.y -= s * (.15 + .28 * r());
      fan(start, end, .05 + .03 * r(), .3 + .5 * level, h * H, true);
    }
  }
  const stations = Math.max(6, Math.floor(5 * len + 5.0));
  for (let k = 0; k < stations; k++) for (const sign of [-1, 1]) {
    const u = (k + .5 + r() * .25) / stations, start = at(u);
    starts.push(start); ribbon.push(u, sign);
  }
  return { p, traits, births, tips, dust };
}
import { V, TAU, geom, random } from './common.js';
export function ribbonPath(u, turns) {
  const y = .35 + u * (H * .95), rad = radiusAt(y) * 1.02 + .16;
  return V(Math.cos(u * turns * TAU) * rad, y, Math.sin(u * turns * TAU) * rad);
}
export function galaxy(rings, arms) {
  for (const ring of rings) spin(ring, uTime * (.10 + .32 / (1 + ring.r * .3)));
  return arms.map(a => logSpiral(a, 2.7));
}`;

  function mixHex(a, b, t) {
    const A = U.hex(a), B = U.hex(b);
    return [U.lerp(A[0], B[0], t), U.lerp(A[1], B[1], t), U.lerp(A[2], B[2], t)];
  }
  const rgb = (c, a) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

  class Overlay {
    constructor(canvas) {
      this.canvas = canvas;
      this.g = canvas.getContext('2d');
      this.avatar = null;
      this._wrapKey = '';
    }
    setSize(w, h) {
      w = Math.round(w); h = Math.round(h);
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
      this.W = w; this.H = h; this.s = h / 1080;
    }
    setAvatar(img) { this.avatar = img; }

    draw(t, cfg) {
      const g = this.g;
      g.clearRect(0, 0, this.W, this.H);
      const ca = U.colorAt(cfg.color, t);
      const pa = U.PALETTES[ca.a], pb = U.PALETTES[ca.b];
      this.accent = mixHex(pa.ribbon, pb.ribbon, ca.mix);
      this.light = mixHex(pa.light, pb.light, ca.mix);
      if (cfg.code) this.drawCode(t);
      if (cfg.sleigh) this.drawSleigh(t);
      this.drawGreeting(t, cfg);
    }

    // ---------- 左侧代码墙（连续缓慢滚动，等宽单色，按宽度折行） ----------
    wrapped(fs, maxW) {
      const key = `${fs}|${maxW}`;
      if (key === this._wrapKey) return this._wrap;
      const g = this.g;
      g.font = `${fs}px Consolas, "Cascadia Mono", "JetBrains Mono", monospace`;
      const out = [];
      CODE_SRC.split('\n').forEach((line, li) => {
        const indent = line.match(/^\s*/)[0];
        let rest = line;
        let first = true;
        while (rest.length) {
          let n = rest.length;
          while (n > 1 && g.measureText((first ? '' : indent + '  ') + rest.slice(0, n)).width > maxW) n--;
          if (n < rest.length) { const sp = rest.lastIndexOf(' ', n); if (sp > n * 0.5) n = sp + 1; }
          out.push({ num: first ? String(li + 1) : '', text: (first ? '' : indent + '  ') + rest.slice(0, n) });
          rest = rest.slice(n); first = false;
        }
      });
      this._wrapKey = key; this._wrap = out;
      return out;
    }
    drawCode(t) {
      const g = this.g, s = this.s, Hh = this.H, W = this.W;
      const fs = 19 * s, lh = 27.5 * s;
      const x0 = 34 * s;
      const lines = this.wrapped(fs, W * 0.235);
      const total = lines.length * lh;
      const scroll = (t * 26 * s + 140 * s) % total;
      g.save();
      g.font = `${fs}px Consolas, "Cascadia Mono", "JetBrains Mono", monospace`;
      g.textBaseline = 'alphabetic';
      const appear = U.smooth(0, 1.0, t);
      const first = Math.floor(scroll / lh) - 1;
      const nVis = Math.ceil(Hh / lh) + 3;
      for (let k = 0; k < nVis; k++) {
        const idx = first + k;
        const ln = lines[((idx % lines.length) + lines.length) % lines.length];
        const y = idx * lh - scroll + lh;
        const fade = U.smooth(-lh, lh * 2.5, y) * U.smooth(Hh + lh, Hh - lh * 3, y);
        if (fade <= 0.01) continue;
        const a = 0.30 * fade * appear;
        if (ln.num) { g.fillStyle = `rgba(150,170,200,${a * 0.55})`; g.textAlign = 'right'; g.fillText(ln.num, x0 + 26 * s, y); }
        g.textAlign = 'left';
        g.fillStyle = `rgba(196,210,230,${a})`;
        g.fillText(ln.text, x0 + 40 * s, y);
      }
      g.restore();
    }

    // ---------- 麋鹿雪橇 ----------
    sleighPath(p) {
      return [U.lerp(-0.14, 1.12, p) * this.W, (0.11 - 0.05 * Math.sin(p * Math.PI) - 0.03 * p) * this.H];
    }
    drawSleigh(t) {
      if (t < U.SLEIGH_START) return;
      const lt = (t - U.SLEIGH_START) % U.SLEIGH_PERIOD;
      if (lt > U.SLEIGH_DUR + 2) return;
      const g = this.g, s = this.s;
      const p = lt / U.SLEIGH_DUR;
      const cycleN = Math.floor((t - U.SLEIGH_START) / U.SLEIGH_PERIOD);
      g.save();
      for (let k = 0; k < 60; k++) {
        const age = (k / 60) * 1.8;
        const pp = (lt - age) / U.SLEIGH_DUR;
        if (pp < 0 || pp > 1.02) continue;
        const [x, y] = this.sleighPath(pp);
        const px = x - 20 * s + (U.hash(k, cycleN, 1) - 0.5) * 20 * s;
        const py = y + 12 * s + (U.hash(k, cycleN, 2) - 0.5) * 12 * s + age * age * 18 * s;
        const a = (1 - age / 1.8) * 0.5;
        g.fillStyle = `rgba(255,232,190,${a})`;
        g.beginPath(); g.arc(px, py, (0.8 + U.hash(k, 3, cycleN) * 1.2) * s, 0, 7); g.fill();
      }
      g.restore();
      if (p > 1.05) return;
      const [x, y] = this.sleighPath(U.clamp(p, 0, 1.05));
      const [x2, y2] = this.sleighPath(U.clamp(p + 0.01, 0, 1.06));
      const ang = Math.atan2(y2 - y, x2 - x);
      const sc = 0.85 * s;
      g.save();
      g.translate(x, y); g.rotate(ang); g.scale(sc, sc);
      g.shadowColor = 'rgba(255,215,150,0.6)'; g.shadowBlur = 8 * s;
      g.fillStyle = 'rgba(255,236,200,0.92)'; g.strokeStyle = 'rgba(255,236,200,0.92)'; g.lineCap = 'round'; g.lineJoin = 'round';
      const ph = t * 8;
      g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(20, -7); g.quadraticCurveTo(80, 2 + Math.sin(ph) * 2, 150, -4); g.stroke();
      for (let i = 0; i < 4; i++) this.reindeer(g, 58 + i * 34, -8 + Math.sin(ph * 0.5 + i * 0.9) * 2.5, ph + i * 1.3, i === 3);
      g.beginPath();
      g.moveTo(-22, -16); g.quadraticCurveTo(-26, 2, -16, 3); g.lineTo(12, 3); g.quadraticCurveTo(22, 2, 21, -9);
      g.lineTo(13, -7); g.lineTo(-13, -9); g.lineTo(-15, -16); g.closePath(); g.fill();
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(-26, 9); g.lineTo(18, 9); g.quadraticCurveTo(29, 9, 27, 0); g.stroke();
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-14, 3); g.lineTo(-14, 9); g.moveTo(8, 3); g.lineTo(8, 9); g.stroke();
      g.beginPath(); g.arc(-20, -18, 7, 0, 7); g.fill();
      g.beginPath(); g.arc(-7, -16, 7, 0, 7); g.fill();
      g.beginPath(); g.arc(-4, -27, 4, 0, 7); g.fill();
      g.beginPath(); g.moveTo(-8.5, -29); g.lineTo(0.5, -29); g.lineTo(-10, -37); g.closePath(); g.fill();
      g.beginPath(); g.arc(-10.5, -37.5, 2, 0, 7); g.fill();
      g.restore();
    }
    reindeer(g, x, y, ph, lead) {
      g.save(); g.translate(x, y);
      g.beginPath(); g.ellipse(0, 0, 14, 6, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(8, -4); g.lineTo(12, -13); g.lineTo(16, -14); g.lineTo(14, -2); g.closePath(); g.fill();
      g.beginPath(); g.ellipse(18, -15, 5, 3, 0.25, 0, 7); g.fill();
      g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(16, -17); g.lineTo(13, -25); g.moveTo(14.5, -21.5); g.lineTo(10, -23);
      g.moveTo(18, -17.5); g.lineTo(20, -26); g.moveTo(19, -22); g.lineTo(24, -24); g.stroke();
      g.lineWidth = 2.1;
      const leg = (lx, off) => { const a = Math.sin(ph + off) * 0.75; g.beginPath(); g.moveTo(lx, 3); g.lineTo(lx + Math.sin(a) * 11, 3 + Math.cos(a) * 11); g.stroke(); };
      leg(9, 0); leg(6, 0.6); leg(-8, Math.PI); leg(-11, Math.PI + 0.6);
      g.lineWidth = 1.4; g.beginPath(); g.moveTo(-14, -2); g.lineTo(-18, -5); g.stroke();
      if (lead) { g.shadowColor = 'rgba(255,80,80,0.8)'; g.shadowBlur = 6; g.fillStyle = '#ff5a5a'; g.beginPath(); g.arc(23.5, -14, 2, 0, 7); g.fill(); }
      g.restore();
    }

    // ---------- 左侧祝福 ----------
    drawGreeting(t, cfg) {
      const g = this.g, W = this.W, Hh = this.H, s = this.s;
      const t0 = T.text0;
      if (t < t0) return;
      const cx = W * 0.225;
      const A = this.accent, L = this.light;
      const show = !!cfg.greet;
      const lift = show ? -0.035 : 0;

      // Merry Christmas：模糊淡入
      const ap = U.clamp((t - t0) / 1.8, 0, 1);
      const ae = U.easeOutCubic(ap);
      const fs = 106 * s;
      const mcY = Hh * (0.445 + lift);
      g.save();
      g.font = `${fs}px GreatVibes, "Segoe Script", cursive`;
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.globalAlpha = ae * 0.94;
      if (ap < 1) g.filter = `blur(${((1 - ae) * 14 * s).toFixed(2)}px)`;
      g.shadowColor = 'rgba(255,240,215,0.35)'; g.shadowBlur = 16 * s;
      const grad = g.createLinearGradient(0, mcY - fs * 0.8, 0, mcY);
      grad.addColorStop(0, '#fffaf0'); grad.addColorStop(1, '#f1e4c6');
      g.fillStyle = grad;
      g.translate(cx, mcY); g.scale(0.96 + 0.04 * ae, 0.96 + 0.04 * ae);
      g.fillText('Merry Christmas', 0, 0);
      g.restore();

      // 副标题 —— 圣诞快乐 · 2026 ——
      const sa = U.smooth(t0 + 0.7, t0 + 1.9, t);
      if (sa > 0 && cfg.sub) {
        g.save();
        g.globalAlpha = sa;
        const sy = Hh * (0.497 + lift);
        g.font = `${25 * s}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.letterSpacing = `${7 * s}px`;
        g.fillStyle = 'rgba(232,236,244,0.82)';
        g.fillText(cfg.sub, cx, sy);
        const sw = g.measureText(cfg.sub).width;
        const lw = 70 * s;
        g.fillStyle = 'rgba(232,236,244,0.4)';
        g.fillRect(cx - sw / 2 - 18 * s - lw, sy - 0.6 * s, lw, 1.2 * s);
        g.fillRect(cx + sw / 2 + 18 * s, sy - 0.6 * s, lw, 1.2 * s);
        g.restore();
      }
      if (!show) return;

      // 头像 + 名字
      const avp = U.clamp((t - (t0 + 1.6)) / 0.8, 0, 1);
      if (avp > 0) {
        const ee = U.easeOutCubic(avp);
        const ay = Hh * (0.575 + lift) + (1 - ee) * 12 * s;
        const d = 84 * s;
        g.save();
        g.globalAlpha = ee;
        g.font = `600 ${38 * s}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        const name = cfg.name || '';
        const nw = name ? g.measureText(name).width : 0;
        const gap = name ? 20 * s : 0;
        const ax = cx - (d + gap + nw) / 2 + d / 2;
        g.save(); g.translate(ax, ay);
        g.strokeStyle = rgb(A, 0.9); g.lineWidth = 2.5 * s;
        g.shadowColor = rgb(A, 0.5); g.shadowBlur = 12 * s;
        g.beginPath(); g.arc(0, 0, d / 2 + 3 * s, 0, 7); g.stroke();
        g.shadowBlur = 0;
        g.beginPath(); g.arc(0, 0, d / 2, 0, 7); g.clip();
        if (this.avatar) {
          const iw = this.avatar.naturalWidth || this.avatar.width, ih = this.avatar.naturalHeight || this.avatar.height;
          const m = Math.min(iw, ih);
          g.drawImage(this.avatar, (iw - m) / 2, (ih - m) / 2, m, m, -d / 2, -d / 2, d, d);
        } else {
          const dg = g.createLinearGradient(-d / 2, -d / 2, d / 2, d / 2);
          dg.addColorStop(0, rgb(L, 1)); dg.addColorStop(1, rgb(A.map(v => v * 0.55), 1));
          g.fillStyle = dg; g.fillRect(-d / 2, -d / 2, d, d);
          g.fillStyle = 'rgba(255,255,255,0.95)'; g.font = `600 ${d * 0.42}px "PingFang SC", "Microsoft YaHei", sans-serif`;
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText((name || '圣').slice(0, 1), 0, d * 0.03);
        }
        g.restore();
        if (name) {
          g.textAlign = 'left'; g.textBaseline = 'middle';
          g.fillStyle = '#f6f8fc';
          g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 8 * s;
          g.fillText(name, ax + d / 2 + gap, ay + 2 * s);
        }
        g.restore();
      }

      // 祝福语：逐字淡入
      const msg = cfg.msg || '';
      const mt0 = t0 + 2.3;
      if (msg && t > mt0) {
        const chars = Array.from(msg);
        g.save();
        g.font = `${30 * s}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(238,242,250,0.92)';
        g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 8 * s;
        const lines = this.wrapChars(chars, W * 0.27);
        let idx = 0;
        lines.forEach((ln, li) => {
          const lw = g.measureText(ln.join('')).width;
          let x = cx - lw / 2;
          const y = Hh * (0.66 + lift) + li * 44 * s;
          for (const ch of ln) {
            const k = U.clamp(((t - mt0) - idx * 0.07) / 0.35, 0, 1);
            g.globalAlpha = k;
            g.fillText(ch, x, y);
            x += g.measureText(ch).width;
            idx++;
          }
        });
        g.restore();
      }
    }
    wrapChars(chars, maxW) {
      const g = this.g; const lines = [[]]; let w = 0;
      for (const ch of chars) {
        const cw = g.measureText(ch).width;
        if (w + cw > maxW && lines[lines.length - 1].length) { lines.push([]); w = 0; }
        lines[lines.length - 1].push(ch); w += cw;
      }
      return lines;
    }
  }
  window.Overlay = Overlay;
})();
