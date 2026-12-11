/* 页面交互：参数编辑、预览循环、头像上传、导出 */
(function () {
  const $ = id => document.getElementById(id);
  const KEY = 'xmasTreeWeb.v3';
  const DEF = {
    name: '', msg: '', sub: '', avatar: null,
    color: 'random', bg: 0, fireworks: true, meteors: true, snow: true, sleigh: true, code: true, greet: false,
    res: 1080, fps: 30, dur: 25,
  };
  let cfg = Object.assign({}, DEF);
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { } };

  const glCanvas = $('gl'), ovCanvas = $('overlay'), stage = $('stage');
  let engine;
  try { engine = new Engine(glCanvas); }
  catch (e) { $('status').textContent = '无法初始化 WebGL：' + e.message + '（请用最新版 Chrome / Edge 打开）'; throw e; }
  const overlay = new Overlay(ovCanvas);

  let t = 0, playing = true, exporting = false, cancelFlag = false;

  // ---------- 头像 ----------
  function applyAvatar(dataUrl) {
    if (!dataUrl) {
      overlay.setAvatar(null);
      $('avThumb').style.backgroundImage = ''; $('avThumb').textContent = '+';
      $('avText').textContent = '头像'; $('btnAvClear').hidden = true; return;
    }
    const img = new Image();
    img.onload = () => overlay.setAvatar(img);
    img.src = dataUrl;
    $('avThumb').style.backgroundImage = `url(${dataUrl})`; $('avThumb').textContent = '';
    $('avText').textContent = '已选'; $('btnAvClear').hidden = false;
  }
  $('btnAvatar').onclick = e => { if (e.target.id === 'btnAvClear') return; $('fileAvatar').click(); };
  $('fileAvatar').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
        const m = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
        cfg.avatar = c.toDataURL('image/jpeg', 0.9);
        applyAvatar(cfg.avatar);
        if (!cfg.greet) { cfg.greet = true; $('tgGreet').checked = true; }
        save();
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
    e.target.value = '';
  };
  $('btnAvClear').onclick = e => { e.stopPropagation(); cfg.avatar = null; applyAvatar(null); save(); };

  // ---------- 颜色 ----------
  const order = ['random', 'ice', 'sakura', 'champagne', 'mint', 'lavender', 'berry', 'green'];
  const chips = $('chips');
  order.forEach(k => {
    const b = document.createElement('button');
    b.className = 'chip' + (k === 'random' ? ' rand' : '');
    b.dataset.k = k;
    b.innerHTML = `<i style="${k === 'random' ? '' : 'background:' + U.PALETTES[k].dot}"></i>${k === 'random' ? '随机' : U.PALETTES[k].name}`;
    b.onclick = () => { cfg.color = k; refreshChips(); save(); };
    chips.appendChild(b);
  });
  function refreshChips() { chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.k === cfg.color)); }

  // ---------- 表单 ----------
  const bindText = (id, key) => { const el = $(id); el.value = cfg[key] || ''; el.oninput = () => { cfg[key] = el.value.trim(); save(); }; };
  bindText('inName', 'name'); bindText('inMsg', 'msg'); bindText('inSub', 'sub');
  const bindSel = (id, key) => { const el = $(id); el.value = String(cfg[key]); el.onchange = () => { cfg[key] = +el.value; save(); scrub.max = String(cfg.dur); }; };
  const bindTg = (id, key) => { const el = $(id); el.checked = !!cfg[key]; el.onchange = () => { cfg[key] = el.checked; save(); }; };
  const scrub = $('scrub');
  bindSel('selBg', 'bg'); bindSel('selRes', 'res'); bindSel('selFps', 'fps'); bindSel('selDur', 'dur');
  bindTg('tgFirework', 'fireworks'); bindTg('tgMeteor', 'meteors'); bindTg('tgSnow', 'snow');
  bindTg('tgSleigh', 'sleigh'); bindTg('tgCode', 'code'); bindTg('tgGreet', 'greet');

  // ---------- 播放控制 ----------
  $('btnReplay').onclick = () => { t = 0; playing = true; $('btnPlay').textContent = '暂停'; };
  $('btnPlay').onclick = () => { playing = !playing; $('btnPlay').textContent = playing ? '暂停' : '播放'; };
  const goFull = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (stage.requestFullscreen) stage.requestFullscreen(); };
  $('btnFull').onclick = goFull; $('btnFsBar').onclick = goFull;
  let scrubbing = false;
  scrub.max = String(cfg.dur);
  scrub.oninput = () => { scrubbing = true; t = +scrub.value; };
  scrub.onchange = () => { scrubbing = false; };
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // ---------- 尺寸（预览自适应清晰度：跑不动时自动降低内部分辨率，避免卡顿；导出不受影响） ----------
  let qScale = 1;
  function fitPreview() {
    const rect = glCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.min(rect.width * dpr, 1920) * qScale);
    engine.setSize(w, w * 9 / 16); overlay.setSize(w, w * 9 / 16);
  }
  let slowAcc = 0, fastAcc = 0;
  function adapt(dt) {
    if (dt > 0.024) { slowAcc += dt; fastAcc = 0; } else if (dt < 0.0135) { fastAcc += dt; slowAcc = Math.max(0, slowAcc - dt * 0.5); } else { slowAcc = Math.max(0, slowAcc - dt * 0.25); }
    if (slowAcc > 0.5 && qScale > 0.5) { qScale = Math.max(0.5, qScale * 0.85); slowAcc = 0; fitPreview(); }
    else if (fastAcc > 4 && qScale < 1) { qScale = Math.min(1, qScale * 1.1); fastAcc = 0; fitPreview(); }
  }
  new ResizeObserver(() => { if (!exporting) fitPreview(); }).observe(stage);
  document.addEventListener('fullscreenchange', () => setTimeout(() => !exporting && fitPreview(), 50));

  // ---------- 主循环 ----------
  let last = performance.now();
  function frame(now) {
    const rawDt = (now - last) / 1000;
    const dt = Math.min(0.1, rawDt); last = now;
    if (!exporting) {
      if (playing && !scrubbing) t += dt;
      if (rawDt < 0.5) adapt(rawDt);
      engine.render(t, cfg);
      overlay.draw(t, cfg);
      if (!scrubbing) scrub.value = String(Math.min(t, cfg.dur));
      $('barTime').textContent = fmt(Math.min(t, 5999));
    }
    requestAnimationFrame(frame);
  }

  // ---------- 导出 ----------
  $('btnCancel').onclick = () => { cancelFlag = true; };
  $('btnExport').onclick = async () => {
    if (exporting) return;
    exporting = true; cancelFlag = false;
    const W = Math.round(cfg.res * 16 / 9 / 2) * 2, H = cfg.res;
    const status = $('status');
    status.textContent = '';
    $('btnExport').disabled = true;
    $('renderMask').classList.add('on');
    const setP = (p, txt) => { $('rmBar').style.width = (p * 100).toFixed(1) + '%'; $('rmInfo').textContent = `${(p * 100).toFixed(0)}% · ${txt || ''}`; };
    try {
      await document.fonts.ready;
      const t0 = performance.now();
      const res = await Exporter.exportMp4({
        engine, overlay, cfg: Object.assign({}, cfg), width: W, height: H, fps: cfg.fps, duration: cfg.dur,
        onProgress: setP, isCancelled: () => cancelFlag,
      });
      const url = URL.createObjectURL(res.blob);
      const ts = new Date();
      const stamp = `${ts.getMonth() + 1}${String(ts.getDate()).padStart(2, '0')}_${String(ts.getHours()).padStart(2, '0')}${String(ts.getMinutes()).padStart(2, '0')}`;
      const fname = `圣诞树_${cfg.name || '贺卡'}_${H}p${cfg.fps}_${stamp}.${res.ext}`;
      const a = document.createElement('a'); a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
      const mb = (res.blob.size / 1048576).toFixed(1);
      status.innerHTML = `✅ 已导出 ${W}×${H} ${cfg.fps}帧 ${cfg.dur}秒（${mb} MB，用时 ${((performance.now() - t0) / 1000).toFixed(0)} 秒）。若没自动下载，<a href="${url}" download="${fname}">点这里保存</a>`;
    } catch (e) {
      status.textContent = (e && e.message === '已取消') ? '已取消导出' : '导出失败：' + (e && e.message ? e.message : e);
      console.error(e);
    } finally {
      exporting = false;
      $('btnExport').disabled = false;
      $('renderMask').classList.remove('on');
      fitPreview();
    }
  };

  // ---------- 启动 ----------
  refreshChips(); applyAvatar(cfg.avatar);
  fitPreview();
  const fontReady = document.fonts && document.fonts.load ? Promise.race([document.fonts.load('100px GreatVibes'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve();
  fontReady.then(() => { last = performance.now(); requestAnimationFrame(frame); });
  window.__xmas = { engine, overlay, get cfg() { return cfg; }, setT: v => { t = v; }, pause: () => { playing = false; } };
})();
