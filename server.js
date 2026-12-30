// Servidor de sinalização (sem dependências). Uso: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = 3000;
const clients = { sender: null, receiver: null };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const send = (res, msg) => res && res.write(`data: ${JSON.stringify(msg)}\n\n`);

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/events') {
    const role = u.searchParams.get('role');
    const other = role === 'sender' ? 'receiver' : 'sender';
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('\n');
    clients[role] = res;
    send(clients[other], { type: 'peer-joined', role });
    if (clients[other]) send(res, { type: 'peer-joined', role: other });
    req.on('close', () => {
      if (clients[role] === res) clients[role] = null;
      send(clients[other], { type: 'peer-left' });
    });
    return;
  }
  if (u.pathname === '/signal' && req.method === 'POST') {
    let b = '';
    req.on('data', c => b += c);
    req.on('end', () => {
      const to = u.searchParams.get('from') === 'sender' ? 'receiver' : 'sender';
      try { send(clients[to], JSON.parse(b)); } catch {}
      res.end('ok');
    });
    return;
  }
  let f = u.pathname === '/' ? '/sender.html' : u.pathname;
  f = path.join(__dirname, 'public', path.normalize(f).replace(/^(\.\.[\/\\])+/, ''));
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' });
    res.end(data);
  });
}).listen(PORT, '0.0.0.0', () => {
  console.log(`\nPC (abra no navegador):  http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list)
      if (i.family === 'IPv4' && !i.internal) console.log(`iPhone (Safari):         http://${i.address}:${PORT}/receiver.html`);
});
