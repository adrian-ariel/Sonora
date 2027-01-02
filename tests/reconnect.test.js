const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('receiver preserves live media and retries failed connections', async () => {
  const timers = new Map(), posts = [];
  const ui = { btn: {}, vol: {}, pill: { dataset: {} }, status: {}, audio: { play: async () => {} } };
  let events, pc, plays = 0;
  const alternate = {};
  ui.btn.after = () => {};
  ui.audio.play = async () => { plays++; };
  const ctx = {
    crypto: require('node:crypto').webcrypto, console,
    document: { createElement: () => alternate, getElementById: id => ui[id], addEventListener() {} },
    attachAnalyser() {}, startViz() {}, location: { hash: '#test' }, tuneOpus: s => s,
    window: { addEventListener() {}, AudioContext: class { async resume() {} createGain() { return { gain: {}, connect() {}, disconnect() {} }; } createMediaStreamSource() { return { connect() {}, disconnect() {} }; } } },
    EventSource: class { constructor() { events = this; } },
    RTCPeerConnection: class {
      constructor() { pc = this; }
      close() { this.closed = true; }
      async setRemoteDescription() {}
      async createAnswer() { return { sdp: '' }; }
      async setLocalDescription() {}
    },
    fetch: async (_, opts) => posts.push(JSON.parse(opts.body)),
    setInterval() {}, setTimeout(fn, ms) { timers.set(ms, fn); return ms; },
    clearTimeout: id => timers.delete(id)
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/receiver.js'), 'utf8'), ctx);
  ui.btn.onclick();
  assert.equal(plays, 1);
  events.onopen();
  const message = async type => {
    events.onmessage({ data: JSON.stringify({ type }) });
    await new Promise(resolve => setImmediate(resolve));
  };
  await message('offer');
  pc.ontrack({ streams: [{}] });
  await alternate.onclick();
  assert.equal(ui.audio.muted, true);
  await alternate.onclick();
  assert.equal(ui.audio.muted, false);
  const state = value => { pc.connectionState = value; pc.onconnectionstatechange(); };
  state('connected');
  await message('peer-left');
  assert.ok(!pc.closed);
  state('disconnected');
  assert.ok(timers.has(4000));
  state('connected');
  assert.ok(!timers.has(4000));
  state('failed');
  timers.get(500)();
  assert.equal(posts.at(-1).restart, true);
  const old = pc;
  await message('offer');
  assert.ok(old.closed);
  state('connected');
  assert.ok(!timers.has(12000));
});
