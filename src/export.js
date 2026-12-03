// Video export. Prefers WebCodecs + mp4-muxer (frame-exact, faster than real time, real .mp4);
// falls back to MediaRecorder recording the canvas in real time.
import { S } from './state.js';
import { render } from './render.js';

const FPS = 30;

export async function exportVideo(previewCtx, onProgress) {
  const W = S.W, H = S.H, N = Math.round(S.dur * FPS);
  let cfg = null;
  if ('VideoEncoder' in window && window.Mp4Muxer) {
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.640033', 'avc1.42e028']) {
      const c = { codec, width: W, height: H, bitrate: 10e6, framerate: FPS };
      try { if ((await VideoEncoder.isConfigSupported(c)).supported) { cfg = c; break; } } catch { /* try next */ }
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
      if (i % 5 === 0) { previewCtx.drawImage(oc, 0, 0); onProgress(i / N, `Membuat video… ${Math.round(i / N * 100)}%`); await new Promise(r => setTimeout(r, 0)); }
      while (enc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 5));
    }
    await enc.flush(); muxer.finalize();
    return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
  }
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const mt = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!mt) throw new Error('Browser ini belum bisa membuat video. Coba Chrome versi terbaru.');
  const cv = previewCtx.canvas, stream = cv.captureStream(FPS), rec = new MediaRecorder(stream, { mimeType: mt, videoBitsPerSecond: 10e6 }), chunks = [];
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
