// Video export.
//   MP4: WebCodecs + mp4-muxer (frame-exact, faster than real time); falls back to MediaRecorder in real time.
//   GIF: gifenc, 540px wide at 15 fps so the file stays small enough for WhatsApp.
import { S } from './state.js';
import { render, outSize } from './render.js';

const FPS = 30;
const tick = () => new Promise(r => setTimeout(r, 0));

export async function exportVideo(previewCtx, onProgress) {
  return S.format === 'gif' ? exportGif(previewCtx, onProgress) : exportMp4(previewCtx, onProgress);
}

async function exportMp4(previewCtx, onProgress) {
  const { W, H } = outSize(), N = Math.round(S.dur * FPS);
  let cfg = null;
  if ('VideoEncoder' in window && window.Mp4Muxer) {
    // ~0.28 bit per pixel per frame: ~17 Mbps at 1080×1920. Grain and rain are costly to encode, so be generous
    const bitrate = Math.min(40e6, Math.round(W * H * FPS * .28));
    outer: for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.640033', 'avc1.42e028']) {
      for (const extra of [{ bitrateMode: 'variable', latencyMode: 'quality' }, {}]) {
        const c = { codec, width: W, height: H, bitrate, framerate: FPS, ...extra };
        try { if ((await VideoEncoder.isConfigSupported(c)).supported) { cfg = c; break outer; } } catch { /* try next */ }
      }
    }
  }
  if (cfg) {
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H }, fastStart: 'in-memory' });
    let err = null;
    const enc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: e => { err = e; } });
    enc.configure(cfg);
    const oc = document.createElement('canvas'); oc.width = W; oc.height = H; const g = oc.getContext('2d');
    for (let i = 0; i < N; i++) {
      if (err) throw err;
      render(g, i / FPS);
      const vf = new VideoFrame(oc, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(vf, { keyFrame: i % 60 === 0 }); vf.close();
      if (i % 5 === 0) { previewCtx.drawImage(oc, 0, 0); onProgress(i / N, `Membuat video… ${Math.round(i / N * 100)}%`); await tick(); }
      while (enc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 5));
    }
    await enc.flush(); muxer.finalize();
    return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
  }
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const mt = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!mt) throw new Error('Browser ini belum bisa membuat video. Coba Chrome versi terbaru.');
  const cv = previewCtx.canvas, stream = cv.captureStream(FPS), rec = new MediaRecorder(stream, { mimeType: mt, videoBitsPerSecond: 16e6 }), chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise(r => { rec.onstop = r; }); rec.start(250); const t0 = performance.now();
  await new Promise(res => {
    const step = () => {
      const t = (performance.now() - t0) / 1000; if (t >= S.dur) { res(); return; }
      render(previewCtx, t); onProgress(t / S.dur, `Merekam video (real-time)… ${Math.round(t / S.dur * 100)}%`); requestAnimationFrame(step);
    };
    step();
  });
  rec.stop(); await done;
  return { blob: new Blob(chunks, { type: mt.split(';')[0] }), ext: mt.includes('mp4') ? 'mp4' : 'webm' };
}

async function exportGif(previewCtx, onProgress) {
  const { GIFEncoder, quantize, applyPalette } = await import('../vendor/gifenc.esm.js');
  const { W, H } = outSize(), GF = 15, N = Math.round(S.dur * GF);
  const gw = 540, gh = Math.round(H * gw / W / 2) * 2;
  const full = document.createElement('canvas'); full.width = W; full.height = H; const fg = full.getContext('2d');
  const small = document.createElement('canvas'); small.width = gw; small.height = gh; const sg = small.getContext('2d', { willReadFrequently: true });
  const gif = GIFEncoder();
  // one palette from a fully built frame keeps colours steady (no flicker)
  render(fg, Math.min(S.introEnd + .2, S.dur * .7)); sg.drawImage(full, 0, 0, gw, gh);
  const palette = quantize(sg.getImageData(0, 0, gw, gh).data, 256);
  for (let i = 0; i < N; i++) {
    render(fg, i / GF); sg.drawImage(full, 0, 0, gw, gh);
    const { data } = sg.getImageData(0, 0, gw, gh);
    gif.writeFrame(applyPalette(data, palette), gw, gh, { palette, delay: Math.round(1000 / GF) });
    if (i % 3 === 0) { previewCtx.drawImage(full, 0, 0); onProgress(i / N, `Membuat GIF… ${Math.round(i / N * 100)}%`); await tick(); }
  }
  gif.finish();
  return { blob: new Blob([gif.bytes()], { type: 'image/gif' }), ext: 'gif' };
}
