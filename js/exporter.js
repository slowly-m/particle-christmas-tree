/* 导出：WebCodecs 逐帧离线编码 H.264，mp4-muxer 封装为 MP4（无音轨，不受实时帧率影响，不掉帧） */
(function () {
  const sleep0 = () => new Promise(r => setTimeout(r, 0));

  async function pickVideoCodec(w, h, fps, bitrate) {
    const list = h > 1440
      ? ['avc1.640034', 'avc1.640033', 'avc1.4d0034', 'avc1.4d0033']
      : h > 1080 ? ['avc1.640032', 'avc1.640033', 'avc1.4d0032']
        : ['avc1.64002A', 'avc1.640028', 'avc1.4d002A', 'avc1.42002A'];
    for (const hw of ['prefer-hardware', 'no-preference', 'prefer-software']) {
      for (const codec of list) {
        const cfg = { codec, width: w, height: h, bitrate, framerate: fps, hardwareAcceleration: hw, avc: { format: 'avc' } };
        try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) { }
      }
    }
    return null;
  }

  function prepare(engine, overlay, W, H) {
    const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
    const cg = comp.getContext('2d', { alpha: false });
    engine.setSize(W, H); overlay.setSize(W, H);
    return { comp, draw: (t, cfg) => { engine.render(t, cfg); overlay.draw(t, cfg); cg.drawImage(engine.canvas, 0, 0, W, H); cg.drawImage(overlay.canvas, 0, 0, W, H); } };
  }

  async function exportMp4(o) {
    const { engine, overlay, cfg, width: W, height: H, fps, duration, onProgress, isCancelled } = o;
    if (!('VideoEncoder' in window)) return exportRealtime(o);
    const N = Math.round(duration * fps);
    const bitrate = Math.round((H >= 2160 ? 50e6 : H >= 1440 ? 30e6 : H >= 1080 ? 18e6 : 9e6) * (fps > 30 ? 1.5 : 1));
    const vcfg = await pickVideoCodec(W, H, fps, bitrate);
    if (!vcfg) throw new Error('当前浏览器不支持该分辨率的 H.264 编码，请换低一档分辨率或使用最新版 Chrome / Edge');
    const muxer = new Mp4Muxer.Muxer({
      target: new Mp4Muxer.ArrayBufferTarget(),
      video: { codec: 'avc', width: W, height: H, frameRate: fps },
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    let err = null;
    const ve = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => (err = e) });
    ve.configure(vcfg);
    const { comp, draw } = prepare(engine, overlay, W, H);
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      if (isCancelled()) { try { ve.close(); } catch (e) { } throw new Error('已取消'); }
      if (err) throw err;
      draw(i / fps, cfg);
      const frame = new VideoFrame(comp, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      ve.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      while (ve.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 2));
      if (i % 2 === 0) {
        const el = (performance.now() - t0) / 1000;
        onProgress((i + 1) / N, `第 ${i + 1}/${N} 帧 · 预计剩余 ${Math.ceil(el / (i + 1) * (N - i - 1))} 秒`);
        await sleep0();
      }
    }
    onProgress(1, '封装 MP4…');
    await ve.flush(); ve.close();
    if (err) throw err;
    muxer.finalize();
    return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4', codec: vcfg.codec };
  }

  // 兜底：浏览器不支持 WebCodecs 时，实时录制 WebM
  async function exportRealtime(o) {
    const { engine, overlay, cfg, width: W, height: H, fps, duration, onProgress, isCancelled } = o;
    const { comp, draw } = prepare(engine, overlay, W, H);
    const stream = comp.captureStream(fps);
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16e6 });
    const chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const done = new Promise(r => (rec.onstop = r));
    rec.start(200);
    const start = performance.now();
    await new Promise((resolve) => {
      const step = () => {
        const t = (performance.now() - start) / 1000;
        if (t >= duration || isCancelled()) return resolve();
        draw(t, cfg);
        onProgress(t / duration, `实时录制中 ${t.toFixed(1)} / ${duration} 秒`);
        requestAnimationFrame(step);
      };
      step();
    });
    rec.stop(); await done;
    if (isCancelled()) throw new Error('已取消');
    return { blob: new Blob(chunks, { type: 'video/webm' }), ext: 'webm', codec: mime };
  }

  window.Exporter = { exportMp4 };
})();
