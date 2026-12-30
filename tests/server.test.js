const { test } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../server');

test('session protects signalling and forwards messages between peers', async () => {
  const server = await start(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const controller = new AbortController();
  try {
    const cfg = await (await fetch(base + '/config')).json();
    assert.ok(cfg.token);
    assert.ok(cfg.qr && cfg.url.includes('#' + cfg.token));
    assert.equal((await fetch(base + '/events?role=receiver&token=wrong')).status, 403);
    const stream = await fetch(base + '/events?role=sender&token=' + cfg.token, { signal: controller.signal });
    assert.equal(stream.status, 200);
    const reader = stream.body.getReader();
    await fetch(base + '/signal?from=receiver&token=' + cfg.token, { method: 'POST', body: JSON.stringify({ type: 'ready' }) });
    let data = '';
    while (!data.includes('"ready"')) { const chunk = await reader.read(); data += new TextDecoder().decode(chunk.value); }
    assert.match(data, /"type":"ready"/);
  } finally { controller.abort(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
