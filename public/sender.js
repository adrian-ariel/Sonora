const $ = id => document.getElementById(id);
const setStatus = (t, s = 'idle') => { $('status').textContent = t; $('pill').dataset.s = s; };
const viz = startViz($('viz'));
let stream = null, pc = null, receiverReady = false, actx = null;

const post = m => fetch('/signal?from=sender', { method: 'POST', body: JSON.stringify(m) });
const es = new EventSource('/events?role=sender');

es.onmessage = async e => {
  const m = JSON.parse(e.data);
  if (m.type === 'ready') { receiverReady = true; setStatus('iPhone conectado', 'wait'); tryOffer(); }
  else if (m.type === 'answer' && pc) await pc.setRemoteDescription(m.sdp);
  else if (m.type === 'ice' && pc) await pc.addIceCandidate(m.candidate).catch(() => {});
  else if (m.type === 'peer-left') {
    receiverReady = false;
    if (pc) { pc.close(); pc = null; }
    setStatus(stream ? 'Aguardando iPhone' : 'iPhone desconectado', 'wait');
  }
};

$('btn').onclick = async () => {
  try {
    const s = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2, latency: 0 }
    });
    s.getVideoTracks().forEach(t => t.stop());
    if (!s.getAudioTracks().length) return setStatus('Marque "Compartilhar áudio do sistema"', 'err');
    stream = new MediaStream(s.getAudioTracks());
    stream.getAudioTracks()[0].onended = () => {
      stream = null; if (pc) pc.close(); pc = null;
      viz.analyser = null; $('btn').disabled = false; setStatus('Compartilhamento encerrado');
    };
    actx = actx || new AudioContext({ latencyHint: 'interactive' });
    attachAnalyser(actx, stream, viz);
    $('btn').disabled = true;
    setStatus(receiverReady ? 'Conectando...' : 'Abra o site no iPhone e toque em Ouvir', 'wait');
    tryOffer();
  } catch (err) { setStatus('Erro: ' + err.message, 'err'); }
};

async function tryOffer() {
  if (!stream || !receiverReady) return;
  if (pc && ['new', 'connecting', 'connected'].includes(pc.connectionState)) return;
  pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle', iceCandidatePoolSize: 0 });
  stream.getTracks().forEach(t => {
    t.contentHint = 'music';
    const snd = pc.addTrack(t, stream);
    const p = snd.getParameters();
    if (p.encodings && p.encodings[0]) {
      Object.assign(p.encodings[0], { maxBitrate: 128000, priority: 'high', networkPriority: 'high' });
      snd.setParameters(p).catch(() => {});
    }
  });
  pc.onicecandidate = e => e.candidate && post({ type: 'ice', candidate: e.candidate });
  pc.onconnectionstatechange = () => { if (pc && pc.connectionState === 'connected') setStatus('Transmitindo ao vivo', 'live'); };
  const offer = await pc.createOffer();
  offer.sdp = tuneOpus(offer.sdp);
  await pc.setLocalDescription(offer);
  post({ type: 'offer', sdp: pc.localDescription });
}
