const $ = id => document.getElementById(id);
const setStatus = (t, s = 'idle') => { $('status').textContent = t; $('pill').dataset.s = s; };
const audio = $('audio'), viz = startViz($('viz'));
let pc = null, queue = Promise.resolve(), actx = null;
const token = location.hash.slice(1);

const post = m => fetch('/signal?from=receiver&token=' + encodeURIComponent(token), { method: 'POST', body: JSON.stringify(m) });

$('vol').oninput = e => { audio.volume = e.target.value; $('volv').textContent = Math.round(e.target.value * 100) + '%'; };

$('btn').onclick = () => {
  if (!token) return setStatus('Leia o QR code no computador', 'err');
  audio.play().catch(() => {}); // desbloqueia áudio no iOS
  actx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  actx.resume();
  $('btn').disabled = true;
  const es = new EventSource('/events?role=receiver&token=' + encodeURIComponent(token));
  es.onerror = () => setStatus('Conexão indisponível. Confira a rede.', 'err');
  es.onopen = () => { setStatus('Aguardando o PC...', 'wait'); post({ type: 'ready' }); };
  es.onmessage = e => { const m = JSON.parse(e.data); queue = queue.then(() => handle(m)).catch(console.error); };
};

async function handle(m) {
  if (m.type === 'peer-joined' && m.role === 'sender') return post({ type: 'ready' });
  if (m.type === 'offer') {
    if (pc) pc.close();
    pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' });
    pc.onicecandidate = e => e.candidate && post({ type: 'ice', candidate: e.candidate });
    pc.ontrack = e => {
      try { e.receiver.playoutDelayHint = 0; } catch {}
      try { if ('jitterBufferTarget' in e.receiver) e.receiver.jitterBufferTarget = 0; } catch {}
      audio.srcObject = e.streams[0];
      audio.play().catch(() => setStatus('Toque no botão para liberar o som', 'err'));
      attachAnalyser(actx, e.streams[0], viz);
    };
    pc.onconnectionstatechange = () => { if (pc && pc.connectionState === 'connected') setStatus('Tocando ao vivo', 'live'); };
    await pc.setRemoteDescription(m.sdp);
    const answer = await pc.createAnswer();
    answer.sdp = tuneOpus(answer.sdp);
    await pc.setLocalDescription(answer);
    post({ type: 'answer', sdp: pc.localDescription });
  } else if (m.type === 'ice' && pc) await pc.addIceCandidate(m.candidate).catch(() => {});
  else if (m.type === 'peer-left') {
    setStatus('PC desconectado', 'wait'); $('lat').textContent = '';
    if (pc) { pc.close(); pc = null; }
  }
}

setInterval(async () => {
  if (!pc || pc.connectionState !== 'connected') return;
  let rtt = 0, jb = 0;
  (await pc.getStats()).forEach(r => {
    if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime != null) rtt = r.currentRoundTripTime * 1000;
    if (r.type === 'inbound-rtp' && r.kind === 'audio' && r.jitterBufferEmittedCount) jb = r.jitterBufferDelay / r.jitterBufferEmittedCount * 1000;
  });
  $('lat').textContent = 'Latência de rede ≈ ' + Math.round(rtt / 2 + jb) + ' ms';
}, 1000);
