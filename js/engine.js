/* 3D 粒子圣诞树引擎：一切画面都是时间 t 的确定性函数，预览与导出共用 */
(function () {
  const S = window.SHADERS;
  const T = U.T;
  const H = 10, R0 = 5.25, LIFT = 0.72;

  function radiusAt(y) {
    const yn = U.clamp(y / H, 0, 1);
    const base = R0 * Math.pow(1 - yn, 0.85);
    const f = (yn * 9) % 1;
    return base * (0.78 + 0.26 * Math.pow(1 - f, 1.4)) + 0.05;
  }
  // 树冠外轮廓（枝梢大致位置），用于挂饰、灯串和彩带贴表面
  const Rs = y => R0 * Math.pow(1 - U.clamp(y / H, 0, 1), 0.85) + 0.05;
  function gauss(rng) { let u = 0; while (u === 0) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); }
  const RIBBON_TURNS = 4.6;
  function ribbonPos(u, out) {
    const y = 0.35 + u * (H * 0.95 - 0.35);
    const r = Rs(y) * 1.03 + 0.14;
    const a = u * RIBBON_TURNS * Math.PI * 2 + 0.6;
    out[0] = Math.cos(a) * r; out[1] = y; out[2] = Math.sin(a) * r;
    return out;
  }
  function shuffleInterleaved(arrs, sizes, n, rng) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      for (let a = 0; a < arrs.length; a++) {
        const A = arrs[a], s = sizes[a];
        for (let k = 0; k < s; k++) { const t = A[i * s + k]; A[i * s + k] = A[j * s + k]; A[j * s + k] = t; }
      }
    }
  }
  function geo(attrs) {
    const g = new THREE.BufferGeometry();
    for (const k in attrs) g.setAttribute(k, attrs[k] instanceof THREE.BufferAttribute ? attrs[k] : new THREE.BufferAttribute(attrs[k][0], attrs[k][1]));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 300);
    return g;
  }
  function pointsMat(vert, frag, uniforms, opts) {
    return new THREE.ShaderMaterial(Object.assign({
      vertexShader: vert, fragmentShader: frag, uniforms,
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    }, opts || {}));
  }

  // ---------- 云杉：按参考视频的做法，分层主枝 → 侧枝扇面 → 每根针叶由 3 个颗粒沿针向排列 ----------
  function buildTree() {
    const rng = U.mulberry32(20261225);
    const pos = [], rnd = [], info = [];
    const grain = (x, y, z, light, snowy) => { pos.push(x, Math.max(0.32, y), z); rnd.push(rng(), rng(), rng(), rng()); info.push(light, snowy); };
    const DENS = 28;
    // 扇面：沿 a→b 的枝条两侧铺针叶
    function fan(ax, ay, az, bx, by, bz, thick, frost) {
      let dx = bx - ax, dy = by - ay, dz = bz - az;
      const len = Math.hypot(dx, dy, dz); dx /= len; dy /= len; dz /= len;
      let sx = -dz, sz = dx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
      const n = Math.max(6, Math.round(len * DENS));
      for (let k = 0; k < n; k++) {
        const u = (k + rng()) / n, angle = k * 2.39996 + rng() * 0.48;
        const spread = thick * (0.55 + 0.62 * rng()) * (1 - 0.46 * u);
        const atx = ax + (bx - ax) * u, aty = ay + (by - ay) * u + 0.06 * Math.sin(Math.PI * u), atz = az + (bz - az) * u;
        const f = spread * (0.64 + 0.48 * rng()), sd = spread * Math.sin(angle);
        const nx = dx * f + sx * sd, nz = dz * f + sz * sd;
        const ny = dy * f + spread * (0.14 + 0.46 * Math.cos(angle));
        const snowy = frost && Math.cos(angle) > 0.88 && u > 0.16 ? 1 : 0;
        for (let j = 0; j < 3; j++) {
          const s = (j + rng()) / 3;
          grain(atx + nx * s, aty + ny * s, atz + nz * s, 0.24 + 0.48 * s + 0.28 * rng(), snowy);
        }
      }
    }
    // 树冠内部浓密松针（保证饱满不漏底）
    for (let i = 0; i < 16000; i++) {
      const h = rng(), y = 0.55 + h * (H * 0.93 - 0.55);
      const r = Rs(y) * 0.72 * Math.sqrt(rng()), a = rng() * Math.PI * 2;
      grain(Math.cos(a) * r, y, Math.sin(a) * r, 0.22 + 0.35 * rng(), 0);
    }
    const LAYERS = 20;
    for (let l = 0; l < LAYERS; l++) {
      const level = l / (LAYERS - 1);
      const y0 = 0.95 + Math.pow(level, 0.92) * (H * 0.96 - 0.95);
      const R = Rs(y0);
      const nb = Math.max(6, Math.round(R * 6.4));
      const phase = l * 2.39996 + rng() * 0.55;
      for (let b = 0; b < nb; b++) {
        const a = phase + b / nb * Math.PI * 2 + (rng() - 0.5) * 0.34;
        const fx = Math.cos(a), fz = Math.sin(a), cx = -fz, cz = fx;
        // 主枝长度错落起伏且保持丰满宽度
        const len = R * (0.88 + 0.30 * rng());
        const droop = len * (0.14 + 0.10 * rng());
        const y = y0 + (rng() - 0.5) * 0.22;
        // 真实云杉枝弧：中段微垂，枝梢略微上翘舒展
        const at = u => [fx * (0.10 + len * u), y + len * (0.05 * u - droop * u * (1 - 0.40 * u)), fz * (0.10 + len * u)];
        const e = at(1);
        fan(fx * 0.10, y, fz * 0.10, e[0], e[1], e[2], 0.34 + 0.12 * rng(), true);
        const stations = Math.max(3, Math.floor(2.2 + len * 2.3));
        for (let k = 0; k < stations; k++) for (const sign of [-1, 1]) {
          const u = (k + 0.5 + rng() * 0.25) / stations, st = at(u);
          const s = (0.62 + 0.15 * len) * (1 - 0.48 * u) * (0.78 + 0.42 * rng());
          const ex = st[0] + fx * s * (0.47 + 0.27 * u) + cx * s * sign * (0.86 - 0.36 * u);
          const ez = st[2] + fz * s * (0.47 + 0.27 * u) + cz * s * sign * (0.86 - 0.36 * u);
          const ey = st[1] - s * (0.10 + 0.24 * rng());
          fan(st[0], st[1], st[2], ex, ey, ez, 0.26 + 0.09 * rng(), true);
        }
      }
    }
    // 树顶尖
    fan(0, H * 0.89, 0, 0, H * 0.99, 0, 0.15, false);
    const n = pos.length / 3;
    const P = new Float32Array(pos), Rr = new Float32Array(rnd), I = new Float32Array(info);
    shuffleInterleaved([P, Rr, I], [3, 4, 2], n, rng);
    const aP = new THREE.BufferAttribute(P, 3), aR = new THREE.BufferAttribute(Rr, 4), aI = new THREE.BufferAttribute(I, 2);
    const solid = geo({ position: aP, aRnd: aR, aInfo: aI });
    const mist = geo({ position: aP, aRnd: aR, aInfo: aI });
    mist.setDrawRange(0, Math.floor(n / 26));
    // 树芯内发光体积云：藏在树冠内部，让光从内往外透射
    const cPos = [], cRnd = [], cInfo = [];
    for (let i = 0; i < 1600; i++) {
      const yn = Math.pow(rng(), 1.15);
      const y = 0.7 + yn * (H * 0.88 - 0.7);
      const r = Rs(y) * 0.52 * Math.sqrt(rng());
      const a = rng() * Math.PI * 2;
      cPos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      cRnd.push(rng(), rng(), rng(), rng());
      cInfo.push(0.5, 0);
    }
    const core = geo({ position: [new Float32Array(cPos), 3], aRnd: [new Float32Array(cRnd), 4], aInfo: [new Float32Array(cInfo), 2] });
    return { solid, mist, core, count: n };
  }

  // ---------- 金色彩带（按弧长均匀分布的细光带 + 少量掉落金粉） ----------
  function buildRibbon() {
    const rng = U.mulberry32(77);
    const pos = [], rnd = [], uu = [], kind = [];
    const M = 1000, cum = new Float32Array(M + 1), p0 = [0, 0, 0], p1 = [0, 0, 0];
    ribbonPos(0, p0);
    for (let i = 1; i <= M; i++) {
      ribbonPos(i / M, p1);
      cum[i] = cum[i - 1] + Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
      p0[0] = p1[0]; p0[1] = p1[1]; p0[2] = p1[2];
    }
    const total = cum[M];
    const uAtDist = s => {
      let lo = 0, hi = M;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < s) lo = mid + 1; else hi = mid; }
      if (lo === 0) return 0;
      const f = (s - cum[lo - 1]) / Math.max(1e-6, cum[lo] - cum[lo - 1]);
      return (lo - 1 + f) / M;
    };
    const tmp = [0, 0, 0];
    const add = (n, k, w) => {
      for (let i = 0; i < n; i++) {
        const u = uAtDist(((i + rng()) / n) * total);
        ribbonPos(u, tmp);
        pos.push(tmp[0] + (rng() - 0.5) * w, tmp[1] + (rng() - 0.5) * w, tmp[2] + (rng() - 0.5) * w);
        rnd.push(rng(), rng(), rng(), rng()); uu.push(u); kind.push(k);
      }
    };
    add(14000, 0, 0.045); add(7500, 1, 0.07); add(2500, 2, 0.05);
    return geo({ position: [new Float32Array(pos), 3], aRnd: [new Float32Array(rnd), 4], aU: [new Float32Array(uu), 1], aKind: [new Float32Array(kind), 1] });
  }

  // ---------- 灯串（螺旋 + 树脚一圈） ----------
  function buildBulbs() {
    const rng = U.mulberry32(99);
    const pos = [], rnd = [], uu = [], col = [];
    const pal = [[1.0, 0.80, 0.48], [1.0, 0.70, 0.36], [1.0, 0.88, 0.66]];
    const N = 120, turns = 4.0;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const y = 0.7 + u * (H * 0.88 - 0.7);
      const r = Rs(y) * 1.2 + 0.12;
      const a = u * turns * Math.PI * 2 + Math.PI + 0.6;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      rnd.push(rng(), rng(), rng(), rng()); uu.push(0.15 + u * 0.85);
      col.push(...pal[Math.floor(rng() * pal.length)]);
    }
    const NB = 44;
    for (let i = 0; i < NB; i++) {
      const a = i / NB * Math.PI * 2;
      const r = Rs(0.4) * 1.0;
      pos.push(Math.cos(a) * r, 0.52 + Math.sin(a * 3) * 0.04, Math.sin(a) * r);
      rnd.push(rng(), rng(), rng(), rng()); uu.push(i / NB * 0.15);
      col.push(...pal[i % pal.length]);
    }
    return geo({ position: [new Float32Array(pos), 3], aRnd: [new Float32Array(rnd), 4], aU: [new Float32Array(uu), 1], aCol: [new Float32Array(col), 3] });
  }

  // ---------- 星星：丰满金沙立体五角星 + 开场两侧星河旋流 ----------
  function buildStar() {
    const rng = U.mulberry32(5);
    const V = [];
    for (let j = 0; j < 10; j++) {
      const a = Math.PI / 2 + j * Math.PI / 5;
      const r = j % 2 === 0 ? 1.0 : 0.44;
      V.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
    }
    const F = [0, 0, 0.38], B = [0, 0, -0.38];
    const pos = [], rnd = [], edge = [];
    const seg = (p, q, n, e, j1, j2) => {
      for (let i = 0; i < n; i++) {
        const s = rng();
        const j = i < n * 0.62 ? j1 : j2;
        pos.push(p[0] + (q[0] - p[0]) * s + (rng() - .5) * j, p[1] + (q[1] - p[1]) * s + (rng() - .5) * j, p[2] + (q[2] - p[2]) * s + (rng() - .5) * j);
        rnd.push(rng(), rng(), rng(), rng()); edge.push(i < n * 0.62 ? e : e * 0.55);
      }
    };
    for (let j = 0; j < 10; j++) {
      seg(V[j], V[(j + 1) % 10], 420, 1.0, 0.028, 0.085);
      seg(F, V[j], j % 2 === 0 ? 300 : 160, j % 2 === 0 ? 0.85 : 0.60, 0.032, 0.08);
      seg(B, V[j], j % 2 === 0 ? 150 : 80, 0.48, 0.032, 0.08);
    }
    // 20 个立体三角面填充：让星星厚重饱满，不再是空心细框
    for (let j = 0; j < 10; j++) {
      const p = V[j], q = V[(j + 1) % 10];
      for (let i = 0; i < 280; i++) {
        let a = rng(), b = rng(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
        const z = rng() < 0.62 ? F : B;
        pos.push(z[0] + (p[0] - z[0]) * a + (q[0] - z[0]) * b + (rng() - .5) * 0.025,
          z[1] + (p[1] - z[1]) * a + (q[1] - z[1]) * b + (rng() - .5) * 0.025,
          z[2] + (p[2] - z[2]) * a + (q[2] - z[2]) * b + (rng() - .5) * 0.025);
        rnd.push(rng(), rng(), rng(), rng()); edge.push(0.22 * (1 - a - b));
      }
    }
    // 绕星细碎星尘
    for (let i = 0; i < 480; i++) {
      const a = rng() * Math.PI * 2, r = 0.72 + Math.pow(rng(), 0.6) * 0.95;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, (rng() - 0.5) * 0.55);
      rnd.push(rng(), rng(), rng(), rng()); edge.push(-1.0);
    }
    // 开场两侧旋绕汇入的星河粒子流
    for (let i = 0; i < 1800; i++) {
      pos.push(0, 0, 0);
      rnd.push(rng(), rng(), rng(), rng()); edge.push(-2.0);
    }
    return geo({ position: [new Float32Array(pos), 3], aRnd: [new Float32Array(rnd), 4], aEdge: [new Float32Array(edge), 1] });
  }

  // ---------- 地面星环 ----------
  function buildGalaxy() {
    const rng = U.mulberry32(314);
    const polar = [], rnd = [], col = [];
    const tint = () => {
      const k = rng();
      if (k < 0.6) return [0.95, 0.95, 1.0];
      if (k < 0.85) return [1.0, 0.76, 0.88];
      return [0.82, 0.76, 1.0];
    };
    const push = (r, th, inten, hgt) => {
      polar.push(r, th, 0.10 + 0.32 / (1 + r * 0.3), hgt);
      rnd.push(rng(), rng(), rng(), rng());
      const c = tint(); col.push(c[0] * inten, c[1] * inten, c[2] * inten);
    };
    const rings = [[1.6, 0.08, 2400], [2.4, 0.10, 3600], [3.5, 0.13, 4600], [4.9, 0.16, 5600], [6.5, 0.2, 6200], [8.3, 0.24, 6400], [10.4, 0.3, 6200], [12.8, 0.36, 5600]];
    rings.forEach((rg, idx) => {
      let n = 0;
      while (n < rg[2]) {
        const th = rng() * Math.PI * 2;
        const dens = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(2 * th + idx * 1.9), 1.4);
        if (rng() > dens) continue;
        push(rg[0] + gauss(rng) * rg[1], th, 0.85 + rng() * 0.3, gauss(rng) * 0.015);
        n++;
      }
    });
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i < 7000; i++) {
        const r = 1.8 + Math.pow(rng(), 0.85) * 12;
        const th = arm * Math.PI + Math.log(r / 1.8) * 2.7 + gauss(rng) * 0.1;
        push(r + gauss(rng) * 0.18, th, 0.6 + rng() * 0.3, gauss(rng) * 0.02);
      }
    }
    for (let i = 0; i < 6000; i++) push(1.2 + Math.pow(rng(), 0.7) * 13, rng() * Math.PI * 2, 0.2 + rng() * 0.2, gauss(rng) * 0.04);
    const n = polar.length / 4;
    return geo({ position: [new Float32Array(n * 3), 3], aPolar: [new Float32Array(polar), 4], aRnd: [new Float32Array(rnd), 4], aCol: [new Float32Array(col), 3] });
  }

  function buildSnow() {
    const rng = U.mulberry32(8);
    const N = 900, pos = [], rnd = [];
    for (let i = 0; i < N; i++) { pos.push((rng() - 0.5) * 50, rng() * 20, -22 + rng() * 34); rnd.push(rng(), rng(), rng(), rng()); }
    return geo({ position: [new Float32Array(pos), 3], aRnd: [new Float32Array(rnd), 4] });
  }

  function buildFireworks() {
    const rng = U.mulberry32(4242);
    const pos = [], dir = [], rnd = [], meta = [];
    const SP = 650;
    for (let s = 0; s < U.FW_SLOTS; s++) {
      for (let i = 0; i < SP; i++) {
        const z = rng() * 2 - 1, a = rng() * Math.PI * 2, r = Math.sqrt(1 - z * z);
        const d = [Math.cos(a) * r, z, Math.sin(a) * r];
        const rr = [rng(), rng(), rng(), rng()];
        for (let tr = 0; tr < 3; tr++) { pos.push(0, 0, 0); dir.push(...d); rnd.push(...rr); meta.push(s, 0, tr); }
      }
    }
    return geo({ position: [new Float32Array(pos), 3], aDir: [new Float32Array(dir), 3], aRnd: [new Float32Array(rnd), 4], aMeta: [new Float32Array(meta), 3] });
  }

  function buildMeteors() {
    const rng = U.mulberry32(606);
    const pos = [], rnd = [], meta = [];
    for (let s = 0; s < U.METEOR_SLOTS; s++) {
      for (let k = 0; k < 140; k++) { pos.push(0, 0, 0); rnd.push(rng(), rng(), rng(), rng()); meta.push(s, 0, k / 139); }
      for (let k = 0; k < 70; k++) { pos.push(0, 0, 0); rnd.push(rng(), rng(), rng(), rng()); meta.push(s, 1, 0); }
      pos.push(0, 0, 0); rnd.push(0, 0, 0, 0); meta.push(s, 2, 0);
    }
    return geo({ position: [new Float32Array(pos), 3], aRnd: [new Float32Array(rnd), 4], aMeta: [new Float32Array(meta), 3] });
  }

  // ---------- 挂饰：亮片粒子球 + 粒子雪花 ----------
  function buildOrnaments() {
    const rng = U.mulberry32(1225);
    const B = { position: [], aOff: [], aCol: [], aFrom: [], aRnd: [], aBall: [] };
    const F = { position: [], aOff: [], aFrom: [], aRnd: [], aBall: [] };
    const cols = [[0.86, 0.12, 0.16], [0.86, 0.12, 0.16], [0.86, 0.12, 0.16], [0.92, 0.66, 0.24], [0.92, 0.66, 0.24], [0.80, 0.84, 0.90], [0.80, 0.84, 0.90], [0.95, 0.80, 0.55]];
    const placed = [];
    let tries = 0, nb = 0;
    while (placed.length < 82 && tries < 40000) {
      tries++;
      const u = rng();
      const y = 0.9 + (1 - Math.sqrt(1 - u)) * (H * 0.86 - 0.9);
      const a = rng() * Math.PI * 2;
      const r = Rs(y) * 1.0 + 0.04;
      const p = [Math.cos(a) * r, y - 0.15, Math.sin(a) * r];
      if (placed.some(q => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.8)) continue;
      placed.push(p);
      const out = 4 + rng() * 6;
      const from = [Math.cos(a) * out + (rng() - 0.5) * 3, (rng() - 0.35) * 6, Math.sin(a) * out + (rng() - 0.5) * 3];
      const birth = T.orn0 + rng() * (T.orn1 - T.orn0 - 1.0);
      const br = rng();
      if (rng() < 0.1) {
        // 雪花：6 条主臂 + 分叉，所在平面朝外
        const tx = -Math.sin(a), tz = Math.cos(a);
        const rad = 0.26;
        const addF = (ox, oy) => { F.position.push(...p); F.aOff.push(tx * ox, oy, tz * ox); F.aFrom.push(...from); F.aRnd.push(rng(), rng(), rng(), rng()); F.aBall.push(rad, br, birth, 0); };
        for (let arm = 0; arm < 6; arm++) {
          const an = arm * Math.PI / 3, ca = Math.cos(an), sa = Math.sin(an);
          for (let k = 0; k <= 10; k++) { const d = k / 10; addF(ca * d, sa * d); }
          for (const sd of [-1, 1]) for (let k = 1; k <= 4; k++) {
            const d = 0.55 + 0.0, b = k / 4 * 0.3, an2 = an + sd * 0.7;
            addF(ca * d + Math.cos(an2) * b, sa * d + Math.sin(an2) * b);
          }
        }
        continue;
      }
      nb++;
      const c = cols[Math.floor(rng() * cols.length)];
      const rad = (0.17 + 0.04 * rng()) * (0.9 + 0.3 * (1 - y / H));
      const N = 380;
      for (let i = 0; i < N; i++) {
        const z = 1 - 2 * (i + 0.5) / N, t = i * 2.39996, rr = Math.sqrt(1 - z * z);
        B.position.push(...p);
        B.aOff.push(Math.cos(t) * rr, z, Math.sin(t) * rr);
        const v = 0.85 + 0.3 * rng();
        B.aCol.push(c[0] * v, c[1] * v, c[2] * v);
        B.aFrom.push(...from);
        B.aRnd.push(rng(), rng(), rng(), rng());
        B.aBall.push(rad, br, birth, 0);
      }
    }
    const mk = (o, sizes) => { const a = {}; for (const k in o) a[k] = [new Float32Array(o[k]), sizes[k]]; return geo(a); };
    return {
      balls: mk(B, { position: 3, aOff: 3, aCol: 3, aFrom: 3, aRnd: 4, aBall: 4 }),
      flakes: mk(F, { position: 3, aOff: 3, aFrom: 3, aRnd: 4, aBall: 4 }),
    };
  }

  // ---------- 树下礼物盒（粒子） ----------
  function buildGifts() {
    const rng = U.mulberry32(2412);
    const pos = [], nrm = [], col = [], rnd = [], birth = [];
    const boxes = [
      { a: 1.62, r: 5.15, w: 0.90, h: 0.62, d: 0.82, c: [0.78, 0.10, 0.14], rb: [0.98, 0.80, 0.40] },
      { a: 1.24, r: 5.45, w: 0.62, h: 0.46, d: 0.62, c: [0.92, 0.88, 0.80], rb: [0.80, 0.12, 0.16] },
      { a: 1.96, r: 5.55, w: 0.68, h: 0.50, d: 0.64, c: [0.15, 0.32, 0.62], rb: [0.95, 0.85, 0.60] },
      { a: 0.92, r: 5.05, w: 0.78, h: 0.66, d: 0.72, c: [0.90, 0.68, 0.25], rb: [0.80, 0.12, 0.16] },
      { a: 2.30, r: 5.10, w: 0.82, h: 0.58, d: 0.76, c: [0.12, 0.45, 0.30], rb: [0.98, 0.82, 0.45] },
      { a: 1.44, r: 5.95, w: 0.50, h: 0.40, d: 0.50, c: [0.82, 0.18, 0.40], rb: [0.98, 0.95, 0.90] },
    ];
    boxes.forEach((bx, bi) => {
      const cxw = Math.cos(bx.a) * bx.r, czw = Math.sin(bx.a) * bx.r;
      const yaw = rng() * Math.PI;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const tb = T.orn1 + 0.1 + bi * 0.22;
      const put = (lx, ly, lz, n, c) => {
        pos.push(cxw + cy * lx - sy * lz, ly, czw + sy * lx + cy * lz);
        nrm.push(cy * n[0] - sy * n[2], n[1], sy * n[0] + cy * n[2]);
        const v = 0.85 + 0.3 * rng();
        col.push(c[0] * v, c[1] * v, c[2] * v); rnd.push(rng(), rng(), rng(), rng()); birth.push(tb);
      };
      const hw = bx.w / 2, hd = bx.d / 2, h = bx.h;
      const band = 0.06;
      const isRibbon = (u, v) => Math.abs(u) < band || Math.abs(v) < band;
      const dens = 4200;
      const face = (nfn, area, sample) => { const n = Math.round(area * dens); for (let i = 0; i < n; i++) sample(nfn); };
      // 顶面
      face([0, 1, 0], bx.w * bx.d, n => { const x = (rng() - .5) * bx.w, z = (rng() - .5) * bx.d; put(x, h, z, n, isRibbon(x, z) ? bx.rb : bx.c); });
      // 四个侧面
      face([0, 0, 1], bx.w * h, n => { const x = (rng() - .5) * bx.w, y = rng() * h; put(x, y, hd, n, Math.abs(x) < band ? bx.rb : bx.c); });
      face([0, 0, -1], bx.w * h, n => { const x = (rng() - .5) * bx.w, y = rng() * h; put(x, y, -hd, n, Math.abs(x) < band ? bx.rb : bx.c); });
      face([1, 0, 0], bx.d * h, n => { const z = (rng() - .5) * bx.d, y = rng() * h; put(hw, y, z, n, Math.abs(z) < band ? bx.rb : bx.c); });
      face([-1, 0, 0], bx.d * h, n => { const z = (rng() - .5) * bx.d, y = rng() * h; put(-hw, y, z, n, Math.abs(z) < band ? bx.rb : bx.c); });
      // 蝴蝶结：两个环 + 结
      for (const side of [-1, 1]) {
        for (let i = 0; i < 520; i++) {
          const t = rng() * Math.PI * 2, s = 0.14 + 0.03 * rng();
          const lx = side * (0.05 + s * (1 + Math.cos(t)) * 0.55), ly = h + 0.02 + s * Math.sin(t) * 0.6 + s * 0.55;
          put(lx, ly, (rng() - .5) * 0.06, [side * 0.3, 0.9, 0.3], bx.rb);
        }
      }
      for (let i = 0; i < 60; i++) put((rng() - .5) * 0.08, h + 0.04 + rng() * 0.06, (rng() - .5) * 0.08, [0, 1, 0], bx.rb);
    });
    return geo({ position: [new Float32Array(pos), 3], aNorm: [new Float32Array(nrm), 3], aCol: [new Float32Array(col), 3], aRnd: [new Float32Array(rnd), 4], aBirth: [new Float32Array(birth), 1] });
  }

  // =========================== 引擎 ===========================
  class Engine {
    constructor(canvas) {
      this.canvas = canvas;
      const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
      r.autoClear = false;
      r.setPixelRatio(1);
      this.isGL2 = r.capabilities.isWebGL2;
      this.fov = 38;
      this.camera = new THREE.PerspectiveCamera(this.fov, 16 / 9, 0.1, 400);
      this.scene = new THREE.Scene();
      this.tmpV = new THREE.Vector3();
      this._build();
      this._buildPost();
    }

    _build() {
      const sc = this.scene;
      const uPx = this.uPx = { value: 800 };
      const uTime = this.uTime = { value: 0 };
      const colU = () => ({ value: new THREE.Vector3(1, 1, 1) });

      this.bgMat = new THREE.ShaderMaterial({
        vertexShader: S.quadVert, fragmentShader: S.bgFrag, depthTest: false, depthWrite: false,
        uniforms: {
          uTime, uRes: { value: new THREE.Vector2(1920, 1080) }, uMode: { value: 0 }, uHorizon: { value: 0.4 },
          uFade: { value: 1 },
        },
      });
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bgMat);
      bg.frustumCulled = false; bg.renderOrder = -100;
      sc.add(bg);

      this.treeGroup = new THREE.Group();
      this.treeGroup.position.y = LIFT;
      sc.add(this.treeGroup);

      // 树
      this.treeU = {
        uTime, uPx, uH: { value: H }, uT0: { value: T.tree0 }, uT1: { value: T.tree1 }, uMode: { value: 0 },
        uBaseA: colU(), uBaseB: colU(), uLightA: colU(), uLightB: colU(), uMix: { value: 0 },
      };
      const tree = buildTree();
      this.treeCount = tree.count;
      const treeSolid = new THREE.Points(tree.solid, new THREE.ShaderMaterial({
        vertexShader: S.treeVert, fragmentShader: S.treeFragSolid, uniforms: this.treeU, depthWrite: true, depthTest: true, transparent: false,
      }));
      treeSolid.renderOrder = 1; treeSolid.frustumCulled = false;
      this.treeGroup.add(treeSolid);
      const treeCore = new THREE.Points(tree.core, pointsMat(S.treeVert, S.glowFrag, Object.assign({}, this.treeU, { uMode: { value: 2 } })));
      treeCore.renderOrder = 4; treeCore.frustumCulled = false;
      this.treeGroup.add(treeCore);
      const mist = new THREE.Points(tree.mist, pointsMat(S.treeVert, S.glowFrag, Object.assign({}, this.treeU, { uMode: { value: 1 } })));
      mist.renderOrder = 10; mist.frustumCulled = false;
      this.treeGroup.add(mist);

      // 挂饰（粒子球 + 粒子雪花）
      const orn = buildOrnaments();
      const balls = new THREE.Points(orn.balls, new THREE.ShaderMaterial({
        vertexShader: S.ballVert, fragmentShader: S.treeFragSolid, uniforms: { uTime, uPx }, depthWrite: true, depthTest: true, transparent: false,
      }));
      balls.renderOrder = 2; balls.frustumCulled = false;
      this.treeGroup.add(balls);
      const flakes = new THREE.Points(orn.flakes, pointsMat(S.flakeVert, S.glowFrag, { uTime, uPx }));
      flakes.renderOrder = 12; flakes.frustumCulled = false;
      this.treeGroup.add(flakes);

      // 礼物盒
      const gifts = new THREE.Points(buildGifts(), new THREE.ShaderMaterial({
        vertexShader: S.giftVert, fragmentShader: S.treeFragSolid, uniforms: { uTime, uPx }, depthWrite: true, depthTest: true, transparent: false,
      }));
      gifts.renderOrder = 3; gifts.frustumCulled = false;
      sc.add(gifts);

      // 彩带
      this.ribbonU = { uTime, uPx, uHead: { value: 0 }, uMix: { value: 0 }, uH: { value: H }, uDur: { value: T.ribbon1 - T.ribbon0 }, uColA: colU(), uColB: colU() };
      const ribbon = new THREE.Points(buildRibbon(), pointsMat(S.ribbonVert, S.glowFrag, this.ribbonU));
      ribbon.renderOrder = 11; ribbon.frustumCulled = false;
      this.treeGroup.add(ribbon);

      // 灯串
      const bulbs = new THREE.Points(buildBulbs(), pointsMat(S.bulbVert, S.glowFrag, { uTime, uPx, uT0: { value: T.bulbs0 }, uT1: { value: T.bulbs1 } }));
      bulbs.renderOrder = 12; bulbs.frustumCulled = false;
      this.treeGroup.add(bulbs);

      // 地面光池 + 开场光环
      this.poolU = { uCol: colU(), uA: { value: 0 }, uTime, uPortalR: { value: 0 }, uPortalA: { value: 0 } };
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.ShaderMaterial({
        vertexShader: S.poolVert, fragmentShader: S.poolFrag, uniforms: this.poolU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      pool.rotation.x = -Math.PI / 2; pool.position.y = 0.01; pool.renderOrder = 0;
      sc.add(pool);

      // 星环
      this.galaxyU = { uTime, uPx, uR0: { value: T.ring0 }, uR1: { value: T.ring1 }, uTint: colU() };
      const galaxy = new THREE.Points(buildGalaxy(), pointsMat(S.galaxyVert, S.glowFrag, this.galaxyU));
      galaxy.renderOrder = 9; galaxy.frustumCulled = false;
      sc.add(galaxy);

      // 星星
      this.starGroup = new THREE.Group();
      sc.add(this.starGroup);
      const star = new THREE.Points(buildStar(), pointsMat(S.starVert, S.glowFrag, this.starU = { uTime, uPx, uF0: { value: T.starForm0 }, uF1: { value: T.starForm1 }, uBright: { value: 1 } }));
      star.renderOrder = 13; star.frustumCulled = false;
      this.starGroup.add(star);

      // 雪
      this.snowU = { uTime, uPx, uOn: { value: 1 } };
      const snow = new THREE.Points(buildSnow(), pointsMat(S.snowVert, S.glowFrag, this.snowU));
      snow.renderOrder = 14; snow.frustumCulled = false;
      sc.add(snow);

      // 烟花
      const v3a = () => [0, 1, 2].map(() => new THREE.Vector3());
      this.fwU = {
        uTime, uPx, uOn: { value: 1 }, uLife: { value: U.FW_LIFE },
        uCenter: { value: v3a() }, uC1: { value: v3a() }, uC2: { value: v3a() },
        uInfo: { value: [0, 1, 2].map(() => new THREE.Vector4(-1, 0, 0, 1)) },
      };
      const fw = new THREE.Points(buildFireworks(), pointsMat(S.fwVert, S.glowFrag, this.fwU));
      fw.renderOrder = 8; fw.frustumCulled = false;
      sc.add(fw);

      // 流星
      this.metU = {
        uMet: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uMetB: { value: [new THREE.Vector4(), new THREE.Vector4()] },
        uAsp: { value: 16 / 9 }, uScale: { value: 1 }, uOn: { value: 1 },
      };
      const met = new THREE.Points(buildMeteors(), pointsMat(S.meteorVert, S.glowFrag, this.metU));
      met.renderOrder = 7; met.frustumCulled = false;
      sc.add(met);

      // 星心柔光
      this.flareGeo = geo({ position: [new Float32Array(3), 3], aCol: [new Float32Array(3), 3], aSize: [new Float32Array(1), 1] });
      const flares = new THREE.Points(this.flareGeo, pointsMat(S.flareVert, S.flareFrag, { uPx }, { depthTest: false }));
      flares.renderOrder = 20; flares.frustumCulled = false;
      sc.add(flares);
    }

    _buildPost() {
      const gl2 = this.isGL2;
      this.mk = (w, h, samples, depth) => {
        const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: !!depth, stencilBuffer: false });
        if (samples && gl2) rt.samples = samples;
        return rt;
      };
      this.rtScene = null; this.mips = []; this.ups = [];
      this.postScene = new THREE.Scene();
      this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
      this.quad.frustumCulled = false;
      this.postScene.add(this.quad);
      const m = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: S.quadVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
      this.matPre = m(S.prefilterFrag, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThresh: { value: 0.9 } });
      this.matDown = m(S.downFrag, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
      this.matUp = m(S.upFrag, { tLow: { value: null }, tHigh: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1.0 } });
      this.matComp = m(S.compositeFrag, { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 0.55 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2() } });
    }

    setSize(w, h) {
      w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
      if (this.w === w && this.h === h) return;
      this.w = w; this.h = h;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      this.uPx.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(this.fov / 2)));
      this.bgMat.uniforms.uRes.value.set(w, h);
      this.matComp.uniforms.uRes.value.set(w, h);
      this.metU.uAsp.value = w / h; this.metU.uScale.value = h / 1080;
      if (this.rtScene) { this.rtScene.dispose(); this.mips.forEach(r => r.dispose()); this.ups.forEach(r => r.dispose()); }
      this.rtScene = this.mk(w, h, 4, true);
      this.mips = []; this.ups = [];
      let mw = w, mh = h;
      for (let i = 0; i < 6; i++) {
        mw = Math.max(2, Math.round(mw / 2)); mh = Math.max(2, Math.round(mh / 2));
        this.mips.push(this.mk(mw, mh, 0, false));
        if (i < 5) this.ups.push(this.mk(mw, mh, 0, false));
      }
    }

    _pass(mat, target) {
      this.quad.material = mat;
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.postScene, this.postCam);
    }

    render(t, cfg) {
      const cam = this.camera;
      this.uTime.value = t;

      // 镜头：缓慢推近，7 秒后平移让树停在中间偏右
      const intro = U.easeInOutSine(U.clamp(t / 8, 0, 1));
      const dist = 25.4 - 3.2 * intro;
      const pan = 1.9 * U.easeInOutSine(U.clamp((t - T.pan0) / (T.pan1 - T.pan0), 0, 1));
      cam.position.set(-pan + Math.sin(t * 0.09) * 0.3, 3.2 + Math.sin(t * 0.13) * 0.08, dist);
      cam.lookAt(-pan, 5.65, 0);
      cam.updateMatrixWorld();
      this.tmpV.set(cam.position.x, cam.position.y, cam.position.z - 3000).project(cam);
      this.bgMat.uniforms.uHorizon.value = U.clamp(this.tmpV.y * 0.5 + 0.5, 0.2, 0.8);
      this.bgMat.uniforms.uMode.value = cfg.bg | 0;
      this.bgMat.uniforms.uFade.value = U.smooth(0.0, 2.6, t);

      this.treeGroup.rotation.y = t * 0.16;
      this.treeGroup.updateMatrixWorld();

      // 颜色
      const ca = U.colorAt(cfg.color, t);
      const pa = U.PALETTES[ca.a], pb = U.PALETTES[ca.b];
      const set = (u, h) => { const c = U.hex(h); u.value.set(c[0], c[1], c[2]); };
      set(this.treeU.uBaseA, pa.base); set(this.treeU.uBaseB, pb.base);
      set(this.treeU.uLightA, pa.light); set(this.treeU.uLightB, pb.light);
      this.treeU.uMix.value = ca.mix;
      set(this.ribbonU.uColA, pa.ribbon); set(this.ribbonU.uColB, pb.ribbon);
      this.ribbonU.uMix.value = ca.mix;
      const la = U.hex(pa.light), lb = U.hex(pb.light);
      const L = [0, 1, 2].map(i => U.lerp(la[i], lb[i], ca.mix));
      this.galaxyU.uTint.value.set(L[0], L[1], L[2]);
      this.poolU.uCol.value.set(L[0] * 0.18, L[1] * 0.18, L[2] * 0.18);
      this.poolU.uA.value = U.smooth(T.tree0, T.tree1, t);
      const pp = U.clamp((t - T.portal0) / (T.portal1 - T.portal0), 0, 1);
      this.poolU.uPortalR.value = 1.5 + U.easeOutCubic(pp) * 9;
      this.poolU.uPortalA.value = Math.sin(Math.PI * pp) * 0.9;

      // 彩带头部：先缓加速再匀速前进，走完后不停止，尾段继续平滑收紧到树上（避免瞬间归位）
      const RA = 0.25, rdur = (T.ribbon1 - T.ribbon0) / (1 + RA / 2);
      this.ribbonU.uDur.value = rdur;
      const rx = (t - T.ribbon0) / rdur;
      this.ribbonU.uHead.value = rx <= 0 ? -0.01 : (rx < RA ? rx * rx / (2 * RA) : rx - RA / 2);

      // 星星：先在画面中部成形，再升到树顶并缩小
      const mv = U.easeInOutSine(U.clamp((t - T.starMove0) / (T.starMove1 - T.starMove0), 0, 1));
      const sy = U.lerp(5.4, H + 0.5, mv), ss = U.lerp(3.0, 0.72, mv);
      this.starGroup.position.set(0, sy + LIFT, 0);
      this.starGroup.scale.setScalar(ss);
      this.starGroup.rotation.y = Math.sin(t * 0.7) * 0.55;
      this.starU.uBright.value = U.lerp(1.02, 0.40, mv);
      const fp = this.flareGeo.attributes;
      fp.position.setXYZ(0, 0, sy + LIFT, 0);
      fp.aSize.setX(0, ss * 0.95 * U.smooth(T.starForm1 - 0.8, T.starForm1 + 0.3, t));
      fp.aCol.setXYZ(0, 1.0, 0.78, 0.44);
      fp.position.needsUpdate = fp.aSize.needsUpdate = fp.aCol.needsUpdate = true;

      this.snowU.uOn.value = cfg.snow ? 1 : 0;

      // 烟花
      this.fwU.uOn.value = cfg.fireworks ? 1 : 0;
      for (let s = 0; s < U.FW_SLOTS; s++) {
        const f = cfg.fireworks ? U.fireworkSlot(s, t, cfg.color) : null;
        const info = this.fwU.uInfo.value[s];
        if (!f) { info.set(-1, 0, 0, 1); continue; }
        info.set(f.lt, f.type, f.tilt, f.size);
        this.fwU.uCenter.value[s].set(f.center[0] - pan * 0.6, f.center[1], f.center[2]);
        this.fwU.uC1.value[s].set(...U.hex(f.c1));
        this.fwU.uC2.value[s].set(...U.hex(f.c2));
      }

      // 流星
      this.metU.uOn.value = cfg.meteors ? 1 : 0;
      const asp = this.w / this.h;
      for (let i = 0; i < U.METEOR_SLOTS; i++) {
        const m = cfg.meteors ? U.meteorSlot(i, t) : null;
        const A = this.metU.uMet.value[i], B = this.metU.uMetB.value[i];
        if (!m) { B.set(0, 0, 0, 0); continue; }
        A.set(m.x0 * asp, m.y0, m.dx, m.dy);
        const pr = m.prog;
        const inten = pr <= 1 ? Math.pow(Math.sin(Math.PI * pr), 0.5) : 0;
        const dustA = pr <= 1 ? Math.min(1, pr * 3) : Math.max(0, 1 - (pr - 1) / 0.4);
        B.set(pr, m.len, inten, dustA);
      }

      // ---- 渲染 ----
      const r = this.renderer;
      r.setRenderTarget(this.rtScene);
      r.setClearColor(0x000000, 1);
      r.clear(true, true, true);
      r.render(this.scene, cam);

      this.matPre.uniforms.tSrc.value = this.rtScene.texture;
      this.matPre.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
      this._pass(this.matPre, this.mips[0]);
      for (let i = 1; i < this.mips.length; i++) {
        const src = this.mips[i - 1];
        this.matDown.uniforms.tSrc.value = src.texture;
        this.matDown.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        this._pass(this.matDown, this.mips[i]);
      }
      let low = this.mips[this.mips.length - 1];
      for (let i = this.mips.length - 2; i >= 0; i--) {
        this.matUp.uniforms.tLow.value = low.texture;
        this.matUp.uniforms.tHigh.value = this.mips[i].texture;
        this.matUp.uniforms.uTexel.value.set(1 / low.width, 1 / low.height);
        this._pass(this.matUp, this.ups[i]);
        low = this.ups[i];
      }
      this.matComp.uniforms.tScene.value = this.rtScene.texture;
      this.matComp.uniforms.tBloom.value = this.ups[0].texture;
      this.matComp.uniforms.uTime.value = t;
      this._pass(this.matComp, null);
    }
  }

  Engine.H = H;
  window.Engine = Engine;
})();
