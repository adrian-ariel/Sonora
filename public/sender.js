const $ = id => document.getElementById(id);
const setStatus = (t, s = 'idle') => { $('status').textContent = t; $('pill').dataset.s = s; };
const viz = startViz($('viz'));
let stream = null, pc = null, receiverReady = false, actx = null;

let token = '';
let candidates = [];
let signalQueue = Promise.resolve();
const post = m => fetch('/signal?from=sender&token=' + encodeURIComponent(token), { method: 'POST', body: JSON.stringify(m) });
fetch('/config').then(r => r.json()).then(config => {
  token = config.token;
  if (config.qr) { $('qr').src = config.qr; $('url').textContent = config.url.split('#')[0]; }
  else $('url').textContent = 'Conecte o PC a uma rede Wi-Fi.';
  const es = new EventSource('/events?role=sender&token=' + encodeURIComponent(token) + '&client=' + crypto.randomUUID());

  es.onmessage = e => {
    signalQueue = signalQueue.then(() => handleSignal(e)).catch(console.error);
  };
}).catch(() => setStatus('Não foi possível iniciar a sessão', 'err'));

async function handleSignal(e) {
  const m = JSON.parse(e.data);
  if (m.type === 'ready') {
    receiverReady = true;
    if (m.restart && pc) { pc.close(); pc = null; }
    if (!pc) setStatus('Celular conectado', 'wait');
    await tryOffer();
  } else if (m.type === 'answer' && pc) {
    const current = pc;
    await current.setRemoteDescription(m.sdp);
    for (const candidate of candidates.splice(0)) await current.addIceCandidate(candidate).catch(console.warn);
  } else if (m.type === 'ice' && pc) {
    if (!pc.remoteDescription) candidates.push(m.candidate);
    else await pc.addIceCandidate(m.candidate).catch(console.warn);
  } else if (m.type === 'peer-left') {
    receiverReady = false;
    if (pc?.connectionState !== 'connected') setStatus('Aguardando celular', 'wait');
  }
}

$('btn').onclick = async () => {
  try {
    const s = window.linuxAudio ? await captureLinux() : await navigator.mediaDevices.getDisplayMedia({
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
    setStatus(receiverReady ? 'Conectando...' : 'Leia o QR code e toque em Ouvir', 'wait');
    tryOffer();
  } catch (err) { setStatus('Erro: ' + err.message, 'err'); }
};

async function tryOffer() {
  if (!stream || !receiverReady) return;
  if (pc && ['new', 'connecting', 'connected'].includes(pc.connectionState)) return;
  pc?.close();
  candidates = [];
  const current = pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle', iceCandidatePoolSize: 0 });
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
  pc.onconnectionstatechange = () => {
    if (pc !== current) return;
    if (pc.connectionState === 'connected') setStatus('Transmitindo ao vivo', 'live');
    if (['failed', 'disconnected'].includes(pc.connectionState)) setStatus('Aguardando reconexão', 'wait');
  };
  const offer = await pc.createOffer();
  offer.sdp = tuneOpus(offer.sdp);
  if (pc !== current) return;
  await current.setLocalDescription(offer);
  if (pc !== current) return;
  post({ type: 'offer', sdp: pc.localDescription });
}


async function captureLinux() {
  actx ||= new AudioContext({ latencyHint: 'interactive' });
  await actx.resume();
  const destination = actx.createMediaStreamDestination();
  let next = 0;
  window.linuxAudio.start(bytes => {
      const samples = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
      const buffer = actx.createBuffer(2, samples.length / 2, 48000);
      for (let channel = 0; channel < 2; channel++) {
        const out = buffer.getChannelData(channel);
        for (let i = 0; i < out.length; i++) out[i] = samples[2 * i + channel] / 32768;
      }
      if (next > actx.currentTime + 0.25) return;
      const source = actx.createBufferSource();
      source.buffer = buffer;
      source.connect(destination);
      if (next <= actx.currentTime) next = actx.currentTime + 0.05;
      source.start(next);
      next += buffer.duration;
    }, () => {
      const track = destination.stream.getAudioTracks()[0];
      track.stop();
      track.onended?.();
      setStatus('Verifique a saída de som e instale pulseaudio-utils', 'err');
    });
  return destination.stream;
}
