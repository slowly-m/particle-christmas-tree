/* 所有 GLSL 着色器 */
(function () {
  const S = {};

  S.noise = `
  float hash11(float p){ p = fract(p*0.1031); p *= p+33.33; p *= p+p; return fract(p); }
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
  float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
    return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
  float fbm(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ v+=a*vnoise(p); p=m*p; a*=.5; } return v; }
  float fbm3(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<3;i++){ v+=a*vnoise(p); p=m*p; a*=.5; } return v; }
  `;

  S.quadVert = `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  // ---------------- 背景 ----------------
  S.bgFrag = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime; uniform vec2 uRes; uniform int uMode; uniform float uHorizon;
  uniform float uFade;
  ${S.noise}

  float starField(vec2 p, float scale, float density, float t){
    vec2 g = p*scale; vec2 id = floor(g); vec2 f = fract(g)-0.5;
    float h = hash12(id);
    if(h < density) return 0.0;
    vec2 o = vec2(hash12(id+3.7), hash12(id+9.1))-0.5;
    float d = length(f - o*0.7);
    float px = scale/uRes.y;
    float sz = px*(0.8 + 1.2*fract(h*37.0));
    float tw = 0.8 + 0.2*sin(t*(0.5+fract(h*91.)*1.2) + h*60.0);
    float b = (h-density)/(1.0-density);
    return exp(-d*d/(sz*sz)) * tw * (0.3 + b*0.9);
  }
  vec3 starsAll(vec2 p, float t, float amt){
    float s = starField(p, 90.0, 0.95, t)*0.6 + starField(p+17.3, 170.0, 0.96, t)*0.45 + starField(p+4.1, 45.0, 0.98, t);
    return vec3(0.85,0.9,1.0)*s*amt;
  }
  float ridge(float x, float base, float amp, float freq, float seed){
    float n = fbm(vec2(x*freq + seed, seed*1.3));
    float r = 1.0 - abs(vnoise(vec2(x*freq*2.3+seed*2.0, seed))*2.0-1.0);
    return base + amp*(n*1.5 - 0.45 + r*0.45);
  }
  float cover(float y, float edge){ float e = fwidth(y)*1.2; return smoothstep(edge+e, edge-e, y); }
  float g1(float x, float c, float w){ float d = (x-c)/w; return exp(-d*d); }

  float pineLayer(vec2 p, float base, float scale, float hmax, float seed){
    float cx = p.x*scale; float id = floor(cx); float cov = 0.0;
    float e = fwidth(cx)*1.2;
    for(int k=-1;k<=1;k++){
      float cid = id + float(k);
      float r1 = hash11(cid*1.31+seed), r2 = hash11(cid*2.17+seed*1.7);
      float center = cid + 0.5 + (r2-0.5)*0.6;
      float th = hmax*(0.45+0.55*r1);
      float yy = (p.y - base)/th;
      if(yy < 0.0 || yy > 1.0) continue;
      float hw = (1.0-yy)*0.62*(0.68 + 0.32*fract(yy*6.0 + r1*3.0));
      float dx = abs(cx-center);
      cov = max(cov, smoothstep(hw+e, hw-e, dx));
    }
    return max(cov, step(p.y, base));
  }

  void main(){
    vec2 uv = vUv; float asp = uRes.x/uRes.y;
    vec2 p = vec2(uv.x*asp, uv.y);
    float t = uTime; float hz = uHorizon;
    vec3 col;

    if(uMode == 0){
      // ===== 极光雪原（按参考视频：大块柔和极光 + 深色大山） =====
      float x = uv.x;
      col = mix(vec3(0.030,0.045,0.075), vec3(0.085,0.075,0.185), smoothstep(0.35, 1.0, uv.y));
      col += starsAll(p, t, 0.45) * smoothstep(hz, hz+0.3, uv.y);
      // 紫色高空光幕
      float pv = smoothstep(0.5, 1.0, uv.y) * (0.55 + 0.45*vnoise(vec2(x*14.0 + t*0.05, 7.0)));
      pv *= 0.6 + 0.4*sin(x*2.3 + 1.4 + t*0.03);
      col += vec3(0.28,0.24,0.52)*pv*0.42;
      // 绿色帷幕：底边亮，向上渐隐，带竖向光丝
      float cl = 0.80 - 0.30*smoothstep(0.12, 0.62, x) + 0.07*smoothstep(0.78, 1.0, x) + 0.05*sin(x*8.0 + 0.6 + t*0.045) + (fbm3(vec2(x*1.8, t*0.025))-0.5)*0.10;
      float d = uv.y - cl;
      float rays = 0.5*vnoise(vec2(x*60.0 + t*0.12, t*0.05)) + 0.5*vnoise(vec2(x*21.0 - t*0.08, 3.0));
      rays = 0.45 + 0.55*rays;
      float hgt = 0.26 + 0.14*vnoise(vec2(x*3.5, t*0.04)) + 0.18*(1.0 - smoothstep(0.15, 0.55, x));
      float a = smoothstep(-0.07, 0.015, d) * exp(-max(d, 0.0)/hgt*1.5);
      a *= 0.55 + 0.45*smoothstep(0.15, 0.6, fbm3(vec2(x*2.2 - t*0.02, 1.0)));
      vec3 auc = mix(vec3(0.08,0.72,0.52), vec3(0.14,0.62,0.66), vnoise(vec2(x*3.0, 1.0)));
      auc = mix(auc, vec3(0.36,0.30,0.70), smoothstep(0.06, 0.32, d));
      col += auc * a * rays * 0.85;
      col += vec3(0.06,0.4,0.3) * exp(-abs(d+0.04)*14.0) * 0.18;
      // 大山（边缘柔和）
      float m = hz + 0.03 + 0.37*g1(x, 0.30, 0.15) + 0.16*g1(x, 0.03, 0.14) + 0.12*g1(x, 0.74, 0.17) + 0.09*g1(x, 0.98, 0.12) + 0.03*(fbm3(vec2(x*7.0, 2.0))-0.5);
      float mc = smoothstep(m+0.010, m-0.010, uv.y);
      vec3 mcol = mix(vec3(0.035,0.05,0.085), vec3(0.06,0.09,0.13), smoothstep(m-0.25, m, uv.y));
      mcol += auc*0.06*smoothstep(m-0.12, m, uv.y);
      col = mix(col, mcol, mc);
      // 地面
      float gm = smoothstep(hz+0.01, hz-0.03, uv.y);
      vec3 gcol = mix(vec3(0.055,0.06,0.085), vec3(0.025,0.028,0.045), smoothstep(hz, 0.0, uv.y));
      col = mix(col, gcol, gm);
      col += vec3(0.08,0.12,0.14)*exp(-abs(uv.y-hz)*40.0)*0.25;
    }
    else if(uMode == 1){
      // ===== 月夜松林 =====
      col = mix(vec3(0.07,0.11,0.22), vec3(0.015,0.03,0.08), smoothstep(hz-0.1, 1.0, uv.y));
      col += starsAll(p, t, 0.8) * smoothstep(hz, hz+0.3, uv.y);
      vec2 mp = vec2(0.86*asp, 0.82);
      float md = length(p - mp);
      float mr = 0.055;
      float moon = smoothstep(mr+0.0015, mr-0.0015, md);
      float crat = fbm(p*28.0)*0.35 + fbm(p*9.0+3.0)*0.25;
      vec3 mcol = vec3(1.0,0.97,0.88)*(0.82 - crat*0.5 + 0.2*smoothstep(mr, 0.0, md));
      col += vec3(0.5,0.6,0.8)*exp(-md*7.0)*0.4 + vec3(0.8,0.85,1.0)*exp(-md*28.0)*0.25;
      col = mix(col, mcol, moon);
      float cl = fbm(vec2(p.x*2.5 - t*0.012, p.y*7.0));
      float cloud = smoothstep(0.55, 0.85, cl) * smoothstep(0.55, 0.95, uv.y);
      col = mix(col, vec3(0.28,0.33,0.48) + vec3(0.35,0.37,0.45)*exp(-md*6.0), cloud*0.5);
      vec3 fogc = vec3(0.15,0.22,0.37);
      float L1 = pineLayer(p, hz+0.07, 34.0, 0.13, 1.0);
      col = mix(col, mix(fogc, vec3(0.10,0.16,0.28), 0.3), L1*0.85);
      col += fogc*0.22*smoothstep(hz+0.14, hz+0.02, uv.y);
      float L2 = pineLayer(p, hz+0.03, 22.0, 0.18, 4.0);
      col = mix(col, vec3(0.05,0.085,0.17), L2*0.95);
      float L3 = pineLayer(p, hz-0.01, 13.0, 0.25, 9.0);
      col = mix(col, vec3(0.015,0.03,0.065), L3);
      float gmask = smoothstep(hz-0.005, hz-0.04, uv.y);
      vec3 snowc = mix(vec3(0.09,0.13,0.22), vec3(0.035,0.05,0.10), smoothstep(hz-0.03, 0.0, uv.y));
      col = mix(col, snowc, gmask);
    }
    else if(uMode == 2){
      // ===== 星河幻境 =====
      col = mix(vec3(0.02,0.02,0.06), vec3(0.04,0.02,0.09), uv.y);
      vec2 c = p - vec2(0.5*asp, 0.66);
      float a = -0.48; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
      vec2 q = R*c;
      float band = exp(-q.y*q.y/0.022);
      float neb = fbm(q*3.2 + vec2(t*0.006, 0.0));
      float neb2 = fbm(q*6.0 - vec2(0.0, t*0.004) + 4.0);
      vec3 nc = mix(vec3(0.32,0.12,0.50), vec3(0.85,0.33,0.55), smoothstep(0.35, 0.75, neb));
      nc = mix(nc, vec3(0.15,0.55,0.8), smoothstep(0.5, 0.8, neb2)*0.6);
      col += nc*band*neb*0.75;
      col += vec3(1.0,0.85,0.75)*band*band*smoothstep(0.45,0.8,neb2)*0.2;
      float dust = smoothstep(0.45, 0.7, fbm(q*vec2(9.0, 22.0)+1.0));
      col *= 1.0 - dust*band*0.65;
      col += starsAll(p, t, 1.0 + band*1.5);
      col += vec3(0.9,0.8,1.0)*starField(p+2.0, 260.0, 0.86, t)*band*0.7;
      col += vec3(0.32,0.2,0.5)*exp(-abs(uv.y-hz)*14.0)*0.3;
      float h1 = ridge(p.x, hz+0.03, 0.08, 1.5, 11.0);
      float hc = cover(uv.y, h1);
      col = mix(col, mix(vec3(0.02,0.015,0.05), vec3(0.07,0.045,0.12), smoothstep(h1-0.1, h1, uv.y)), hc);
      float gm = smoothstep(hz+0.005, hz-0.03, uv.y);
      col = mix(col, vec3(0.025,0.02,0.055), gm);
    }
    else {
      // ===== 粉紫暮光（冰湖倒影） =====
      col = mix(vec3(0.90,0.52,0.52), vec3(0.40,0.23,0.50), smoothstep(hz, hz+0.28, uv.y));
      col = mix(col, vec3(0.09,0.07,0.23), smoothstep(hz+0.25, 1.0, uv.y));
      col += starsAll(p, t, 0.6) * smoothstep(hz+0.3, 0.95, uv.y);
      float cl = fbm(vec2(p.x*1.8 - t*0.008, p.y*5.0));
      float cl2 = fbm(vec2(p.x*3.2 - t*0.012 + 5.0, p.y*9.0));
      float cmask = smoothstep(0.5, 0.78, cl) * smoothstep(hz+0.04, hz+0.18, uv.y) * smoothstep(0.98, 0.7, uv.y);
      vec3 ccol = mix(vec3(0.95,0.6,0.6), vec3(0.52,0.34,0.62), smoothstep(hz+0.05, 0.85, uv.y));
      ccol += vec3(1.0,0.75,0.6)*smoothstep(0.55, 0.85, cl2)*0.2;
      col = mix(col, ccol, cmask*0.6);
      vec2 mp = vec2(0.85*asp, 0.84);
      float md = length(p-mp);
      float m1 = smoothstep(0.040, 0.037, md);
      float m2 = smoothstep(0.035, 0.032, length(p-mp-vec2(0.017,0.010)));
      col += vec3(1.0,0.85,0.9)*exp(-md*14.0)*0.25;
      col = mix(col, vec3(1.0,0.96,0.9), clamp(m1-m2, 0.0, 1.0));
      float r1 = ridge(p.x, hz+0.06, 0.12, 1.2, 31.0);
      col = mix(col, mix(vec3(0.28,0.17,0.36), vec3(0.50,0.31,0.50), smoothstep(r1-0.15, r1, uv.y)), cover(uv.y, r1)*0.9);
      float r2 = ridge(p.x+3.0, hz+0.025, 0.06, 2.0, 37.0);
      col = mix(col, vec3(0.17,0.10,0.25), cover(uv.y, r2));
      if(uv.y < hz){
        float dy = hz - uv.y;
        float rip = (vnoise(vec2(p.x*60.0, dy*220.0 - t*0.5))-0.5)*0.006*(1.0+dy*4.0);
        float ry = hz + dy*1.25 + rip;
        vec3 refl = mix(vec3(0.90,0.52,0.52), vec3(0.40,0.23,0.50), smoothstep(hz, hz+0.28, ry));
        refl = mix(refl, vec3(0.09,0.07,0.23), smoothstep(hz+0.25, 1.0, ry));
        float rr1 = ridge((uv.x+rip)*asp, hz+0.06, 0.12, 1.2, 31.0);
        refl = mix(refl, vec3(0.28,0.17,0.36), smoothstep(rr1+0.002, rr1-0.002, ry)*0.9);
        float rr2 = ridge((uv.x+rip)*asp+3.0, hz+0.025, 0.06, 2.0, 37.0);
        refl = mix(refl, vec3(0.17,0.10,0.25), smoothstep(rr2+0.002, rr2-0.002, ry));
        float fade = smoothstep(0.0, hz, uv.y);
        col = mix(vec3(0.10,0.07,0.17), refl*0.5, 0.2+0.6*fade);
        col = mix(col, vec3(0.85,0.65,0.75), exp(-dy*120.0)*0.2);
      }
    }
    vec2 vc = uv-0.5; col *= 1.0 - dot(vc,vc)*0.6;
    col *= uFade;
    gl_FragColor = vec4(col, 1.0);
  }`;

  // ---------------- 树针叶：实体（雾中凝结）/ 雾气 ----------------
  S.treeVert = `
  attribute vec4 aRnd; attribute vec2 aInfo;
  uniform float uTime, uPx, uH, uT0, uT1, uMode;
  uniform vec3 uBaseA, uBaseB, uLightA, uLightB; uniform float uMix;
  varying vec3 vCol; varying float vA;
  void main(){
    float yn = position.y/uH;
    float birth = uT0 + yn*(uT1-uT0-1.3) + aRnd.x*0.55;
    float pr = clamp((uTime-birth)/1.3, 0.0, 1.0);
    float e = 1.0 - pow(1.0-pr, 3.0);
    float ang = atan(position.z, position.x);
    float rr = length(position.xz);
    float k = 1.0 - e;
    float cA = ang + k*0.9;
    float cR = rr*(1.0 + 0.30*k) + k*0.25*aRnd.z;
    vec3 pos = vec3(cos(cA)*cR, position.y - k*0.8 + k*aRnd.w*0.6, sin(cA)*cR);
    vec4 wp = modelMatrix*vec4(pos,1.0);
    vec4 mv = viewMatrix*wp;
    gl_Position = projectionMatrix*mv;

    float lm = clamp(uMix*1.7 - yn*0.7, 0.0, 1.0);
    vec3 base = mix(uBaseA, uBaseB, lm);
    vec3 light = mix(uLightA, uLightB, lm);
    float L = aInfo.x;          // 沿针叶由内到梢的亮度 0.24~1
    float snowy = aInfo.y;      // 霜针
    float rMax = 5.25 * pow(max(1.0 - yn, 0.0), 0.85) + 0.12;
    float radN = clamp(rr / rMax, 0.0, 1.0);

    if(uMode < 0.5){
      // 由内透外：靠近树芯的枝缝受内部柔光映亮，外层枝叶保留丰富的翠绿与暗部层次
      float inner = pow(1.0 - radN, 1.45) * (1.0 - yn * 0.35);
      vec3 coreTint = mix(light, vec3(0.75, 1.0, 0.92), 0.25);
      vec3 c = mix(base*0.48, light, smoothstep(0.28, 1.05, L)*0.78) * (0.84 + 0.32*aRnd.y);
      vec3 n = normalize(vec3(wp.x, 0.45, wp.z));
      vec3 Ld = normalize(vec3(-0.45, 0.65, 0.78));
      float lam = 0.58 + 0.48*max(dot(n, Ld), 0.0);
      c *= lam;
      c += coreTint * inner * (0.34 + 0.22*L);
      // 柔和的松针白霜与细碎高光点
      c = mix(c, vec3(0.88,0.96,0.99)*(0.86 + 0.24*aRnd.x), snowy*0.74);
      c += light * step(0.955, aRnd.w) * (0.35 + 0.35*radN);
      float vis = smoothstep(0.42, 0.92, pr);
      vA = vis; vCol = c;
      float sz = (0.020 + 0.014*aRnd.z) * (1.0 + snowy*0.25);
      gl_PointSize = vis > 0.001 ? max(sz*uPx/(-mv.z)*vis, 1.1) : 0.0;
      if(vis <= 0.001) gl_Position = vec4(2.0,2.0,2.0,1.0);
    } else if(uMode < 1.5){
      // 成形柔雾 + 成形后极轻的表层松针绒光
      float pre = smoothstep(-0.9, 0.0, uTime - birth);
      float formA = pre * (1.0 - smoothstep(0.35, 1.0, pr));
      float sheenA = smoothstep(0.65, 1.0, pr);
      vCol = mix(vec3(0.78, 0.86, 0.55), light, 0.6 + 0.35*aRnd.y) * (formA * 0.017 + sheenA * 0.045);
      vA = max(formA, sheenA);
      float sz = mix(0.28 + 0.20*aRnd.z, 0.065 + 0.045*aRnd.z, sheenA);
      gl_PointSize = vA > 0.001 ? sz*uPx/(-mv.z) : 0.0;
      if(vA <= 0.001) gl_Position = vec4(2.0,2.0,2.0,1.0);
    } else {
      // 树芯内发光体积云：从树冠内部往外透射柔和光晕
      float vis = smoothstep(0.15, 0.95, pr);
      float breathe = 0.92 + 0.08*sin(uTime*0.9 + yn*5.0 + aRnd.x*6.28);
      vec3 coreC = mix(base, light, 0.72);
      coreC = mix(coreC, vec3(0.95, 1.0, 0.96), 0.18);
      vCol = coreC * (0.024 + 0.012*aRnd.y) * breathe;
      vA = vis * (1.0 - yn*0.25);
      float sz = (0.85 + 0.65*aRnd.z) * (1.1 - yn*0.45);
      gl_PointSize = vis > 0.001 ? sz*uPx/(-mv.z) : 0.0;
      if(vis <= 0.001) gl_Position = vec4(2.0,2.0,2.0,1.0);
    }
  }`;
  S.treeFragSolid = `
  varying vec3 vCol; varying float vA;
  void main(){
    vec2 c = gl_PointCoord*2.0-1.0; float d = dot(c,c);
    if(d > 1.0) discard;
    gl_FragColor = vec4(vCol*(1.05 - 0.3*d), 1.0);
  }`;
  S.glowFrag = `
  varying vec3 vCol; varying float vA;
  void main(){
    vec2 c = gl_PointCoord*2.0-1.0; float d = dot(c,c);
    if(d > 1.0) discard;
    float a = exp(-d*4.5) + exp(-d*20.0)*0.6;
    gl_FragColor = vec4(vCol*a*vA, 1.0);
  }`;

  // ---------------- 金色彩带（连贯核心 + 向外飘散发散金粉 + 亮节星火） ----------------
  S.ribbonVert = `
  attribute vec4 aRnd; attribute float aU; attribute float aKind;
  uniform float uTime, uPx, uHead, uMix, uH, uDur;
  uniform vec3 uColA, uColB;
  varying vec3 vCol; varying float vA;
  void main(){
    vec3 pos = position;
    float vis = clamp((uHead - aU)*260.0, 0.0, 1.0);
    float age = (uHead - aU)*uDur;
    float spread = exp(-max(age, 0.0)*1.15);
    float yn = position.y/uH;
    pos.xz *= 1.0 + spread*(1.8 + 0.6*(1.0-yn));
    pos.y -= spread*(1.6*(1.0-yn) + 0.3);
    float lm = clamp(uMix*1.7 - yn*0.7, 0.0, 1.0);
    vec3 rc = mix(uColA, uColB, lm);
    float near = exp(-max(uHead-aU, 0.0)*32.0) * smoothstep(1.38, 1.0, uHead);
    float glint = pow(0.5 + 0.5*sin(aU*26.0 - uTime*1.5), 8.0);
    vec3 radDir = normalize(vec3(pos.x, 0.0, pos.z) + vec3(1e-4, 0.0, 0.0));
    vec3 tanDir = vec3(-radDir.z, 0.0, radDir.x);
    float a = vis;
    float sz;
    if(aKind < 0.5){
      // 核心流光带：微微松散有呼吸感，转弯侧缘自然提亮
      vec3 wpDir = normalize(mat3(modelMatrix) * radDir);
      float edgeBoost = 1.0 + pow(abs(wpDir.x), 3.0) * 0.55;
      vCol = mix(rc, vec3(1.0,0.96,0.86), 0.14 + near*0.45) * (0.11 + glint*0.30 + near*0.52) * edgeBoost;
      sz = 0.036 + 0.020*aRnd.x + near*0.038 + glint*0.014;
    } else if(aKind < 1.5){
      // 发散星尘：沿螺旋切线后方 + 外侧持续发散飘逸
      float ph = fract(uTime*(0.24 + 0.18*aRnd.w) + aRnd.y);
      float burst = 0.12 + 0.58*pow(ph, 0.85)*(0.45 + 0.9*aRnd.z);
      float driftY = (aRnd.x - 0.58)*0.55*ph - 0.25*ph*ph;
      float swirl = (aRnd.w - 0.5)*0.45*ph;
      pos += radDir * burst + tanDir * (swirl - 0.35*ph) + vec3(0.0, driftY, 0.0);
      float fade = smoothstep(0.0, 0.12, ph) * pow(1.0 - ph, 1.35);
      a *= fade * (0.55 + 0.65*glint + 0.9*near);
      vCol = mix(rc, vec3(1.0, 0.95, 0.82), 0.28 + 0.35*aRnd.x) * (0.36 + 0.42*aRnd.z);
      sz = (0.028 + 0.028*aRnd.x) * (1.0 - 0.38*ph);
    } else {
      // 头部/亮节外围细碎星火
      float ph = fract(uTime*0.42 + aRnd.y);
      vec3 dir = normalize(radDir*(0.5 + aRnd.z) + vec3(0.0, aRnd.x - 0.4, 0.0) + tanDir*(aRnd.w - 0.5));
      pos += dir * (0.08 + 0.45*ph*(0.5 + near));
      float fade = smoothstep(0.0, 0.08, ph) * pow(1.0 - ph, 1.5);
      a *= fade * (0.25 + 1.1*near + 0.75*glint);
      vCol = mix(rc, vec3(1.0, 0.97, 0.88), 0.4) * 0.42;
      sz = 0.022 + 0.024*aRnd.w;
    }
    vA = a;
    vec4 mv = modelViewMatrix*vec4(pos,1.0);
    gl_Position = projectionMatrix*mv;
    gl_PointSize = a > 0.001 ? sz*uPx/(-mv.z) : 0.0;
  }`;

  // 灯串（暖色常亮，仅缓慢呼吸）
  S.bulbVert = `
  attribute vec4 aRnd; attribute float aU; attribute vec3 aCol;
  uniform float uTime, uPx, uT0, uT1;
  varying vec3 vCol; varying float vA;
  void main(){
    float birth = uT0 + aU*(uT1-uT0);
    float p = clamp((uTime-birth)/0.5, 0.0, 1.0);
    float br = 0.88 + 0.12*sin(uTime*1.1 + aRnd.x*6.28);
    vCol = aCol * br * 1.25;
    vA = p;
    vec4 mv = modelViewMatrix*vec4(position,1.0);
    gl_Position = projectionMatrix*mv;
    float sz = 0.13 + 0.04*aRnd.y;
    gl_PointSize = p > 0.001 ? sz*uPx/(-mv.z) : 0.0;
  }`;

  // 星星（金沙雕琢的立体五角星 + 开场两侧星河旋绕汇流）
  S.starVert = `
  attribute vec4 aRnd; attribute float aEdge;
  uniform float uTime, uPx, uF0, uF1, uBright;
  varying vec3 vCol; varying float vA;
  void main(){
    vec3 gold = vec3(1.0, 0.78, 0.44);
    vec3 champ = vec3(1.0, 0.93, 0.76);
    float tw = 0.78 + 0.22*sin(uTime*(0.9 + aRnd.z*1.2) + aRnd.w*30.0);
    vec3 pos; float a; vec3 c; float sz;

    if(aEdge < -1.5){
      // 开场星河旋流：从左右两侧宽弧旋绕汇入星星，t=0.2~3.8s 活跃并柔和淡出
      float side = aRnd.x > 0.5 ? 1.0 : -1.0;
      float s0 = aRnd.y; // 沿流位置 0(远端)~1(近星)
      float flow = fract(s0 + uTime * (0.14 + 0.08*aRnd.z));
      float r = mix(6.2, 0.35, pow(flow, 0.85)) * (0.82 + 0.35*aRnd.w);
      float ang = side * (1.2 - flow * 3.8) + (aRnd.z - 0.5) * 0.35 + (side < 0.0 ? 3.14159 : 0.0);
      float ribbonY = -0.45 * cos(ang * 1.4) + (aRnd.w - 0.5) * (0.30 + 0.55*(1.0 - flow));
      pos = vec3(cos(ang)*r*1.38, ribbonY, sin(ang)*r*0.55);
      float env = smoothstep(0.05, 0.65, uTime) * (1.0 - smoothstep(2.6, 4.0, uTime));
      float along = smoothstep(0.0, 0.16, flow) * smoothstep(1.0, 0.70, flow);
      a = env * along * (0.55 + 0.45*tw);
      c = mix(champ, vec3(0.84, 0.95, 1.0), (1.0 - flow)*0.45) * 0.78;
      sz = (0.028 + 0.032*aRnd.z) * (0.75 + 0.45*flow);
    } else if(aEdge < -0.5){
      // 绕星细碎星尘
      float ang = uTime*(0.24 + 0.28*aRnd.z)*(aRnd.w > 0.5 ? 1.0 : -1.0);
      float cs = cos(ang), sn = sin(ang);
      pos = vec3(cs*position.x - sn*position.y, sn*position.x + cs*position.y, position.z);
      pos *= 1.0 + 0.07*sin(uTime*0.8 + aRnd.x*6.28);
      float fa = smoothstep(uF1 - 0.3, uF1 + 0.9, uTime);
      c = mix(gold, champ, aRnd.x) * 0.26 * tw * uBright;
      a = fa * (0.45 + 0.55*sin(uTime*0.7 + aRnd.y*12.0));
      sz = 0.020 + 0.020*aRnd.w;
    } else {
      // 立体五角星本体（棱边 + 充实面内暖金粒子）
      float birth = uF0 + aRnd.x*(uF1-uF0-0.85);
      float p = clamp((uTime-birth)/0.85, 0.0, 1.0);
      float e = 1.0 - pow(1.0-p, 3.0);
      float arm = floor(aRnd.y*2.0);
      float k = fract(aRnd.y*2.0);
      float sa = arm*3.14159 + k*5.2 + aRnd.z*0.35;
      float sr = 1.1 + (1.0-k)*4.8;
      vec3 start = vec3(cos(sa)*sr*1.3, -1.0 + sin(k*7.0)*0.75 + (aRnd.w-0.5)*0.5, sin(sa)*sr*0.55);
      pos = mix(start, position, e);
      float fly = 1.0 - smoothstep(0.8, 1.0, p);
      float glit = step(0.91, aRnd.z) * (0.55 + 0.45*sin(uTime*1.2 + aRnd.x*40.0));
      float rDist = length(position.xy);
      float centerWarm = exp(-rDist * 2.2) * 0.35;
      c = mix(gold, champ, aEdge*0.55 + centerWarm);
      c = c * (tw*(0.13 + aEdge*0.34 + centerWarm) + glit*0.85 + fly*0.75) * uBright;
      a = smoothstep(0.0, 0.08, p);
      sz = (0.024 + 0.018*aRnd.w + aEdge*0.014 + glit*0.018) * (1.0 + fly*1.1);
    }
    vec4 mv = modelViewMatrix*vec4(pos,1.0);
    gl_Position = projectionMatrix*mv;
    vCol = c; vA = a;
    gl_PointSize = a > 0.001 ? sz*uPx/(-mv.z) : 0.0;
  }`;

  // 地面星环（会转）
  S.galaxyVert = `
  attribute vec4 aPolar; attribute vec4 aRnd; attribute vec3 aCol;
  uniform float uTime, uPx, uR0, uR1; uniform vec3 uTint;
  varying vec3 vCol; varying float vA;
  void main(){
    float r = aPolar.x;
    float birth = uR0 + (r/13.0)*(uR1-uR0-1.0) + aRnd.x*0.4;
    float p = clamp((uTime-birth)/1.3, 0.0, 1.0);
    float e = 1.0 - pow(1.0-p, 3.0);
    float th = aPolar.y + uTime*aPolar.z - (1.0-e)*1.8;
    float rd = mix(r*0.25, r, e);
    vec3 pos = vec3(cos(th)*rd, 0.02 + aPolar.w, sin(th)*rd);
    vec4 mv = modelViewMatrix*vec4(pos,1.0);
    gl_Position = projectionMatrix*mv;
    float tw = 0.8 + 0.2*sin(uTime*(0.8+aRnd.z*1.5) + aRnd.w*60.0);
    vCol = mix(aCol, aCol*uTint, 0.25) * tw * 0.6;
    vA = p;
    float sz = 0.030 + 0.03*aRnd.y*aRnd.y;
    gl_PointSize = p > 0.001 ? max(sz*uPx/(-mv.z), 1.2) : 0.0;
  }`;

  // 雪
  S.snowVert = `
  attribute vec4 aRnd;
  uniform float uTime, uPx, uOn;
  varying vec3 vCol; varying float vA;
  void main(){
    vec3 p = position;
    float sp = 0.4 + aRnd.x*0.7;
    p.y = mod(p.y - uTime*sp, 20.0) - 2.0;
    p.x += sin(uTime*(0.3+aRnd.y*0.5) + aRnd.z*6.28)*0.5;
    p.z += cos(uTime*(0.25+aRnd.y*0.4) + aRnd.w*6.28)*0.35;
    vec4 mv = modelViewMatrix*vec4(p,1.0);
    gl_Position = projectionMatrix*mv;
    float d = -mv.z;
    vA = uOn * smoothstep(-2.0, -1.0, p.y) * smoothstep(18.0, 16.5, p.y) * smoothstep(3.0, 7.0, d);
    vCol = vec3(0.85,0.92,1.0) * (0.10 + 0.18*aRnd.w);
    float sz = 0.04 + 0.07*aRnd.z*aRnd.z;
    gl_PointSize = vA > 0.001 ? sz*uPx/d : 0.0;
  }`;

  // 烟花：蒲公英 / 圆环 / 雪花 / 金柳，细粒子 + 短拖尾，柔和淡出
  S.fwVert = `
  attribute vec3 aDir; attribute vec4 aRnd; attribute vec3 aMeta; // slot, -, trail
  uniform float uTime, uPx, uOn, uLife;
  uniform vec3 uCenter[3]; uniform vec4 uInfo[3]; uniform vec3 uC1[3]; uniform vec3 uC2[3];
  varying vec3 vCol; varying float vA;
  void main(){
    int s = int(aMeta.x+0.5);
    vec4 info = uInfo[s];
    float lt = info.x; float type = info.y; float tilt = info.z; float size = info.w;
    float tr = aMeta.z;
    float life = type > 2.5 ? uLife*1.3 : uLife;
    float dt = lt - tr*(type > 2.5 ? 0.085 : 0.035);
    vec3 pos = uCenter[s]; float a = 0.0; vec3 col = vec3(1.0); float sz = 0.08;
    if(lt >= 0.0 && dt > 0.0 && dt < life){
      vec3 v; float g = 0.35; float k = 3.0;
      if(type < 0.5){
        v = aDir*(0.55 + 0.45*sqrt(aRnd.x));
      } else if(type < 1.5){
        vec2 cdir = normalize(aDir.xy + 1e-4);
        v = vec3(cdir, 0.0);
        float ct = cos(tilt), st = sin(tilt);
        v = vec3(v.x, v.y*ct, v.y*st);
        if(aRnd.y < 0.12){ v = aDir*0.12*aRnd.x; g = 1.2; }
      } else if(type < 2.5){
        float arm = floor(aRnd.y*6.0);
        float an = arm*1.0472 + tilt;
        float along = 0.15 + 0.85*aRnd.x;
        vec2 dir2 = vec2(cos(an), sin(an));
        if(aRnd.z < 0.4){
          float side = aRnd.z < 0.2 ? 1.0 : -1.0;
          float b0 = 0.45 + 0.25*step(0.5, fract(aRnd.w*7.0));
          float bl = aRnd.x*0.3;
          vec2 bd = vec2(cos(an + side*0.75), sin(an + side*0.75));
          v = vec3(dir2*b0 + bd*bl, 0.0);
        } else v = vec3(dir2*along, 0.0);
        v.z = (aDir.z)*0.05;
        g = 0.15;
      } else {
        v = aDir*(0.45 + 0.55*aRnd.x)*0.85; g = 1.3; k = 2.2;
      }
      float R = 1.9*size;
      pos = uCenter[s] + v*R*(1.0-exp(-k*dt)) + vec3(0.0, -0.5*g*dt*dt, 0.0);
      float fade = 1.0 - dt/life;
      a = smoothstep(0.0, 0.06, dt) * pow(fade, 1.5) * (1.0 - tr*0.32);
      a *= 0.85 + 0.15*sin(uTime*3.0 + aRnd.w*40.0);
      col = mix(uC1[s], uC2[s], step(0.65, aRnd.z));
      col = mix(vec3(1.0), col, smoothstep(0.0, 0.3, dt));
      col *= 1.35;
      sz = (0.085 + 0.045*aRnd.w)*(1.0 - tr*0.22);
    }
    a *= uOn;
    vA = a; vCol = col;
    vec4 mv = modelViewMatrix*vec4(pos,1.0);
    gl_Position = projectionMatrix*mv;
    gl_PointSize = a > 0.001 ? max(sz*uPx/(-mv.z), 1.3) : 0.0;
  }`;

  // 流星：屏幕空间粒子（亮头 + 渐细尾巴 + 飘散星尘），深度放在最远处，被树挡住
  S.meteorVert = `
  attribute vec4 aRnd; attribute vec3 aMeta; // slot, kind, index(0..1)
  uniform vec4 uMet[2]; uniform vec4 uMetB[2]; uniform float uAsp; uniform float uScale; uniform float uOn;
  varying vec3 vCol; varying float vA;
  void main(){
    int s = int(aMeta.x+0.5);
    vec4 m = uMet[s]; vec4 b = uMetB[s];
    float prog = b.x; float len = b.y; float inten = b.z; float travel = 0.62;
    vec2 dir = normalize(m.zw); vec2 perp = vec2(-dir.y, dir.x);
    vec2 head = m.xy + dir*travel*prog;
    vec2 p = head; float a = 0.0; float sz = 2.0; vec3 col = vec3(1.0);
    if(inten + b.w > 0.001){
      if(aMeta.y < 0.5){
        float u = aMeta.z;
        float l = len*min(1.0, prog*2.2);
        p = head - dir*l*u + perp*(aRnd.x-0.5)*0.004*u;
        a = pow(1.0-u, 1.5) * inten * 0.9;
        sz = mix(4.6, 1.3, u);
        col = mix(vec3(1.0,0.98,0.92), vec3(0.62,0.80,1.0), u);
      } else if(aMeta.y < 1.5){
        float pe = aRnd.x;
        float age = (prog - pe)*1.5;
        if(age > 0.0 && age < 0.75){
          p = m.xy + dir*travel*pe + perp*(aRnd.y-0.5)*0.012*(0.35+age*1.6) + vec2(0.0, -age*0.012);
          a = (1.0 - age/0.75) * 0.55 * smoothstep(0.0, 0.1, age);
          sz = 1.2 + aRnd.z;
          col = mix(vec3(0.85,0.9,1.0), vec3(1.0,0.9,0.75), aRnd.w);
        }
      } else {
        a = inten*0.75; sz = 26.0; col = vec3(0.85,0.9,1.0);
      }
    }
    a *= uOn;
    vA = a; vCol = col;
    gl_Position = vec4(p.x/uAsp*2.0-1.0, p.y*2.0-1.0, 0.99995, 1.0);
    gl_PointSize = a > 0.001 ? sz*uScale : 0.0;
  }`;

  // 柔光精灵（星心）
  S.flareVert = `
  attribute vec3 aCol; attribute float aSize;
  uniform float uPx;
  varying vec3 vCol;
  void main(){
    vCol = aCol;
    vec4 mv = modelViewMatrix*vec4(position,1.0);
    gl_Position = projectionMatrix*mv;
    gl_PointSize = aSize > 0.0001 ? aSize*uPx/(-mv.z) : 0.0;
  }`;
  S.flareFrag = `
  varying vec3 vCol;
  void main(){
    vec2 c = gl_PointCoord*2.0-1.0;
    float d = length(c);
    if(d > 1.0) discard;
    float g = exp(-d*d*60.0)*0.8 + exp(-d*6.0)*0.08;
    gl_FragColor = vec4(vCol*g*(1.0-smoothstep(0.8,1.0,d)), 1.0);
  }`;

  // 挂饰：亮片粒子球（实体点 + 球面光照 + 高光），从四周旋转飞上树
  S.ballVert = `
  attribute vec3 aOff; attribute vec3 aCol; attribute vec3 aFrom; attribute vec4 aRnd; attribute vec4 aBall; // 半径, 随机, 出生, -
  uniform float uTime, uPx;
  varying vec3 vCol; varying float vA;
  vec3 rotY(vec3 v, float a){ float c=cos(a), s=sin(a); return vec3(c*v.x + s*v.z, v.y, -s*v.x + c*v.z); }
  void main(){
    float p = clamp((uTime - aBall.z)/1.35, 0.0, 1.0);
    float e = 1.0 - pow(1.0-p, 3.0);
    vec3 off = rotY(aOff, (1.0-e)*(aBall.y-0.5)*16.0);
    vec3 ctr = mix(position + aFrom, position, e);
    ctr.y -= sin(uTime*1.2 + aBall.y*6.28)*0.015*e;
    vec4 wp = modelMatrix*vec4(ctr + off*aBall.x, 1.0);
    vec3 nW = normalize(mat3(modelMatrix)*off);
    vec3 V = normalize(cameraPosition - wp.xyz);
    float facing = dot(nW, V);
    vec3 Ld = normalize(vec3(-0.45, 0.7, 0.6));
    float lam = max(dot(nW, Ld), 0.0);
    float spec = pow(max(dot(nW, normalize(Ld + V)), 0.0), 28.0);
    float glit = step(0.86, aRnd.x) * (0.7 + 0.3*sin(uTime*0.9 + aRnd.y*30.0));
    vec3 c = aCol*(0.30 + 0.85*lam) + vec3(1.0,0.97,0.9)*spec*1.1 + aCol*glit*0.9 + vec3(0.6)*glit*spec;
    c *= 0.75 + 0.25*facing;
    vCol = c;
    vA = 1.0;
    vec4 mv = viewMatrix*wp;
    gl_Position = projectionMatrix*mv;
    float sz = (0.026 + 0.01*aRnd.z) * smoothstep(0.0, 0.15, p);
    bool hide = p <= 0.0 || facing < -0.15;
    gl_PointSize = hide ? 0.0 : sz*uPx/(-mv.z);
    if(hide) gl_Position = vec4(2.0,2.0,2.0,1.0);
  }`;

  // 雪花挂饰（发光粒子，飞入方式同上）
  S.flakeVert = `
  attribute vec3 aOff; attribute vec3 aFrom; attribute vec4 aRnd; attribute vec4 aBall;
  uniform float uTime, uPx;
  varying vec3 vCol; varying float vA;
  vec3 rotY(vec3 v, float a){ float c=cos(a), s=sin(a); return vec3(c*v.x + s*v.z, v.y, -s*v.x + c*v.z); }
  void main(){
    float p = clamp((uTime - aBall.z)/1.35, 0.0, 1.0);
    float e = 1.0 - pow(1.0-p, 3.0);
    vec3 off = rotY(aOff, (1.0-e)*(aBall.y-0.5)*16.0);
    vec3 ctr = mix(position + aFrom, position, e);
    vec4 mv = modelViewMatrix*vec4(ctr + off*aBall.x, 1.0);
    gl_Position = projectionMatrix*mv;
    vCol = vec3(0.86,0.93,1.0) * (0.32 + 0.12*sin(uTime*0.8 + aRnd.x*20.0));
    vA = smoothstep(0.0, 0.2, p);
    gl_PointSize = p > 0.0 ? (0.03 + 0.015*aRnd.y)*uPx/(-mv.z) : 0.0;
  }`;

  // 礼物盒：粒子构成的盒面 + 丝带 + 蝴蝶结，从散落的光点聚拢成形
  S.giftVert = `
  attribute vec3 aNorm; attribute vec3 aCol; attribute vec4 aRnd; attribute float aBirth;
  uniform float uTime, uPx;
  varying vec3 vCol; varying float vA;
  void main(){
    float p = clamp((uTime - aBirth - aRnd.x*0.4)/1.1, 0.0, 1.0);
    float e = 1.0 - pow(1.0-p, 3.0);
    vec3 scat = (vec3(aRnd.y, aRnd.z, aRnd.w) - 0.5)*vec3(2.2, 1.0, 2.2) + vec3(0.0, 1.2, 0.0);
    vec3 pos = position + scat*(1.0-e);
    vec4 wp = modelMatrix*vec4(pos, 1.0);
    vec3 Ld = normalize(vec3(-0.45, 0.75, 0.6));
    float lam = max(dot(aNorm, Ld), 0.0);
    float glit = step(0.93, aRnd.x) * (0.7 + 0.3*sin(uTime*0.8 + aRnd.y*40.0));
    vCol = aCol*(0.38 + 0.7*lam) + aCol*glit*0.8;
    vA = 1.0;
    vec4 mv = viewMatrix*wp;
    gl_Position = projectionMatrix*mv;
    float sz = (0.024 + 0.008*aRnd.w) * smoothstep(0.0, 0.2, p);
    gl_PointSize = p > 0.0 ? sz*uPx/(-mv.z) : 0.0;
    if(p <= 0.0) gl_Position = vec4(2.0,2.0,2.0,1.0);
  }`;

  // 地面：开场细光环 + 树下柔光
  S.poolVert = `
  varying vec2 vP;
  void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
  S.poolFrag = `
  varying vec2 vP; uniform vec3 uCol; uniform float uA; uniform float uTime; uniform float uPortalR; uniform float uPortalA;
  void main(){
    float d = length(vP);
    float g = exp(-d*d*0.12)*0.30 + exp(-d*d*1.2)*0.25;
    vec3 c = uCol*g*uA;
    float ring = exp(-pow((d-uPortalR)/0.06, 2.0)) * uPortalA;
    c += vec3(0.75,0.78,0.85)*ring*0.5;
    gl_FragColor = vec4(c, 1.0);
  }`;

  // ---------------- 泛光后期 ----------------
  S.prefilterFrag = `
  varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh;
  vec3 tap(vec2 o){ return texture2D(tSrc, vUv + o*uTexel).rgb; }
  void main(){
    vec3 c = tap(vec2(-1,-1))*0.25 + tap(vec2(1,-1))*0.25 + tap(vec2(-1,1))*0.25 + tap(vec2(1,1))*0.25;
    float br = max(max(c.r, c.g), c.b);
    float knee = 0.4;
    float soft = clamp(br - uThresh + knee, 0.0, 2.0*knee); soft = soft*soft/(4.0*knee+1e-4);
    float w = max(soft, br - uThresh)/max(br, 1e-4);
    gl_FragColor = vec4(c*w, 1.0);
  }`;
  S.downFrag = `
  varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel;
  vec3 T(float x, float y){ return texture2D(tSrc, vUv + vec2(x,y)*uTexel).rgb; }
  void main(){
    vec3 a=T(-2.,2.), b=T(0.,2.), c=T(2.,2.), d=T(-2.,0.), e=T(0.,0.), f=T(2.,0.), g=T(-2.,-2.), h=T(0.,-2.), i=T(2.,-2.);
    vec3 j=T(-1.,1.), k=T(1.,1.), l=T(-1.,-1.), m=T(1.,-1.);
    vec3 o = e*0.125 + (a+c+g+i)*0.03125 + (b+d+f+h)*0.0625 + (j+k+l+m)*0.125;
    gl_FragColor = vec4(o, 1.0);
  }`;
  S.upFrag = `
  varying vec2 vUv; uniform sampler2D tLow; uniform sampler2D tHigh; uniform vec2 uTexel; uniform float uRadius;
  vec3 T(float x, float y){ return texture2D(tLow, vUv + vec2(x,y)*uTexel*uRadius).rgb; }
  void main(){
    vec3 s = T(0.,0.)*4.0 + (T(-1.,0.)+T(1.,0.)+T(0.,1.)+T(0.,-1.))*2.0 + T(-1.,-1.)+T(1.,-1.)+T(-1.,1.)+T(1.,1.);
    gl_FragColor = vec4(texture2D(tHigh, vUv).rgb + s/16.0, 1.0);
  }`;
  S.compositeFrag = `
  varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uBloom; uniform float uTime; uniform vec2 uRes;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  vec3 softClip(vec3 c){
    float k = 0.75;
    vec3 over = max(c - k, 0.0);
    return min(c, vec3(k)) + (1.0-k)*(1.0 - exp(-over/(1.0-k)));
  }
  void main(){
    vec3 c = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb*uBloom;
    c = softClip(c);
    c += (h(vUv*uRes + floor(uTime*30.0)*1.7)-0.5)*0.008;
    gl_FragColor = vec4(c, 1.0);
  }`;

  window.SHADERS = S;
})();
