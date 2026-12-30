function startViz(canvas) {
  const ctx = canvas.getContext('2d'), st = { analyser: null }, N = 36;
  const dpr = window.devicePixelRatio || 1;
  const size = () => { canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr; };
  size(); addEventListener('resize', size);
  let t = 0, data = null;
  (function loop() {
    requestAnimationFrame(loop); t += 0.05;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (st.analyser) { data = data || new Uint8Array(st.analyser.frequencyBinCount); st.analyser.getByteFrequencyData(data); }
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#777780'); g.addColorStop(1, '#f5f5f7'); ctx.fillStyle = g;
    const bw = w / N;
    for (let i = 0; i < N; i++) {
      let v = data && st.analyser ? data[Math.floor(i * data.length * 0.55 / N)] / 255 : 0;
      v = Math.max(v, 0.07 + 0.05 * Math.sin(t + i * 0.45));
      const bh = v * h * 0.95;
      ctx.beginPath();
      (ctx.roundRect || ctx.rect).call(ctx, i * bw + bw * 0.2, (h - bh) / 2, bw * 0.6, bh, bw * 0.3);
      ctx.fill();
    }
  })();
  return st;
}
function attachAnalyser(actx, stream, st) {
  try {
    const an = actx.createAnalyser(); an.fftSize = 128; an.smoothingTimeConstant = 0.7;
    actx.createMediaStreamSource(stream).connect(an); st.analyser = an;
  } catch {}
}
// Opus de latência mínima: pacotes de 10 ms, sem FEC, bitrate constante
function tuneOpus(sdp) {
  const m = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/);
  if (!m) return sdp;
  return sdp.replace(new RegExp('a=fmtp:' + m[1] + ' [^\\r\\n]*'),
    'a=fmtp:' + m[1] + ' minptime=10;useinbandfec=0;stereo=1;sprop-stereo=1;cbr=1;maxaveragebitrate=128000\r\na=ptime:10\r\na=maxptime:10');
}
