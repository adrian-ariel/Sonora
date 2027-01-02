const $ = id => document.getElementById(id);
const setStatus = (t, s = 'idle') => { $('status').textContent = t; $('pill').dataset.s = s; };
const audio = $('audio'), viz = startViz($('viz'));
let pc = null, queue = Promise.resolve(), actx = null;
const token = location.hash.slice(1);

const post = m => fetch('/signal?from=receiver&token=' + encodeURIComponent(token), { method: 'POST', body: JSON.stringify(m) });

$('vol').oninput = e => { audio.volume = e.target.value; if (gain) gain.gain.value = Number(e.target.value); $('volv').textContent = Math.round(e.target.value * 100) + '%'; };

let events, retry, watchdog, reconnect;
let gain, source;
const alternate = document.createElement('button');
alternate.textContent = 'Sem som? Usar outra saída';
alternate.hidden = true;
$('btn').after(alternate);
function routeAudio() {
  source?.disconnect();
  source = actx.createMediaStreamSource(audio.srcObject);
  source.connect(gain);
  audio.muted = true;
}
alternate.onclick = async () => {
  try {
    await actx.resume();
    if (gain) {
      source?.disconnect();
      gain.disconnect();
      gain = null;
      audio.muted = false;
      alternate.textContent = 'Sem som? Usar outra saída';
      resumeAudio();
    } else {
      gain = actx.createGain();
      gain.gain.value = Number($('vol').value);
      gain.connect(actx.destination);
      routeAudio();
      alternate.textContent = 'Voltar ao player padrão';
      setStatus('Saída alternativa ativa', 'live');
    }
  } catch {
    gain?.disconnect();
    gain = null;
    audio.muted = false;
    setStatus('Não foi possível trocar a saída', 'err');
  }
};
const client = crypto.getRandomValues(new Uint32Array(4)).join('-');

function resumeAudio() {
  actx.resume().catch(console.warn);
  if (!audio.srcObject) {
    audio.play().catch(() => {});
    return;
  }
  audio.play().then(() => {
    $('btn').disabled = true;
    if (pc?.connectionState === 'connected') setStatus('Tocando ao vivo', 'live');
  }).catch(() => {
    $('btn').disabled = false;
    setStatus('Toque em Ouvir para retomar', 'err');
  });
}

function requestAudio() {
  clearTimeout(retry);
  if (pc?.connectionState === 'connected') return;
  setStatus('Aguardando o PC...', 'wait');
  post({ type: 'ready', restart: true }).catch(console.warn);
  retry = setTimeout(requestAudio, 12000);
}

function connect() {
  clearTimeout(reconnect);
  events?.close();
  events = new EventSource('/events?role=receiver&token=' + encodeURIComponent(token) + '&client=' + client);
  function armWatchdog() {
    clearTimeout(watchdog);
    watchdog = setTimeout(connect, 35000);
  }
  armWatchdog();
  events.onerror = () => {
    if (pc?.connectionState !== 'connected') setStatus('Reconectando...', 'wait');
    if (events.readyState === EventSource.CLOSED) reconnect = setTimeout(connect, 4000);
  };
  events.onopen = () => {
    armWatchdog();
    if (pc?.connectionState !== 'connected') requestAudio();
  };
  events.onmessage = e => {
    armWatchdog();
    const m = JSON.parse(e.data);
    queue = queue.then(() => handle(m)).catch(console.error);
  };
}

$('btn').onclick = () => {
  if (!token) return setStatus('Leia o QR code no computador', 'err');
  actx ||= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  $('btn').disabled = true;
  resumeAudio();
  if (!events) connect();
};

function recover() {
  if (!events) return;
  resumeAudio();
  if (events.readyState !== EventSource.OPEN) connect();
  else if (pc?.connectionState !== 'connected') requestAudio();
}
window.addEventListener('online', recover);
document.addEventListener('visibilitychange', () => { if (!document.hidden) recover(); });

async function handle(m) {
  if (m.type === 'peer-joined' && m.role === 'sender' && !pc && !retry) return requestAudio();
  if (m.type === 'offer') {
    clearTimeout(retry);
    retry = setTimeout(requestAudio, 12000);
    if (pc) pc.close();
    const current = pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' });
    pc.onicecandidate = e => e.candidate && post({ type: 'ice', candidate: e.candidate });
    pc.ontrack = e => {
      if (pc !== current) return;
      audio.srcObject = e.streams[0] || new MediaStream([e.track]);
      alternate.hidden = false;
      if (gain) routeAudio();
      resumeAudio();
      attachAnalyser(actx, audio.srcObject, viz);
    };
    pc.onconnectionstatechange = () => {
      if (pc !== current) return;
      const state = pc.connectionState;
      if (state === 'connected') {
        clearTimeout(retry);
        retry = null;
        resumeAudio();
      } else if (state === 'disconnected' || state === 'failed') {
        setStatus('Reconectando...', 'wait');
        clearTimeout(retry);
        retry = setTimeout(requestAudio, state === 'failed' ? 500 : 4000);
      }
    };
    await pc.setRemoteDescription(m.sdp);
    const answer = await pc.createAnswer();
    answer.sdp = tuneOpus(answer.sdp);
    await pc.setLocalDescription(answer);
    post({ type: 'answer', sdp: pc.localDescription });
  } else if (m.type === 'ice' && pc) await pc.addIceCandidate(m.candidate).catch(() => {});
  else if (m.type === 'peer-left') {
    if (pc?.connectionState === 'connected') return;
    setStatus('PC desconectado', 'wait'); $('lat').textContent = '';
    if (pc) { pc.close(); pc = null; }
    clearTimeout(retry);
    retry = setTimeout(requestAudio, 4000);
  }
}

setInterval(async () => {
  if (!pc || pc.connectionState !== 'connected') return;
  let rtt = 0, jb = 0, packets = 0, level = 0;
  (await pc.getStats()).forEach(r => {
    if (r.type === 'inbound-rtp' && r.kind === 'audio') {
      packets = r.packetsReceived;
      level = Math.round((r.audioLevel || 0) * 100);
    }
    if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime != null) rtt = r.currentRoundTripTime * 1000;
    if (r.type === 'inbound-rtp' && r.kind === 'audio' && r.jitterBufferEmittedCount) jb = r.jitterBufferDelay / r.jitterBufferEmittedCount * 1000;
  });
  $('lat').textContent = 'Latência de rede ≈ ' + Math.round(rtt / 2 + jb) + ' ms · Pacotes: ' + packets + ' · Nível: ' + level + '%';
}, 1000);
