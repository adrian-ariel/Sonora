const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const QRCode = require('qrcode');
const token = crypto.randomBytes(24).toString('base64url');
const clients = { sender: null, receiver: null };
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const send = (res, msg) => res && res.write(`data: ${JSON.stringify(msg)}\n\n`);
const local = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
function address() {
  const all = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal);
  return (all.find(i => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)) || all[0] || {}).address;
}
function start(port = 3000) {
 const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (u.pathname === '/config') {
    if (!local(req)) { res.writeHead(403); return res.end(); }
    const ip = address();
    const url = ip ? `http://${ip}:${server.address().port}/receiver.html#${token}` : null;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ token, url, qr: url ? await QRCode.toDataURL(url, { margin: 1, width: 256, color: { dark: '#111111', light: '#ffffff' } }) : null }));
  }
  if (u.pathname === '/events') {
    const role = u.searchParams.get('role');
    if (!['sender','receiver'].includes(role) || u.searchParams.get('token') !== token || (role === 'sender' && !local(req))) { res.writeHead(403); return res.end(); }
    const clientId = u.searchParams.get('client');
    if (clients[role] && (!clientId || clients[role].clientId !== clientId)) { res.writeHead(409); return res.end(); }
    const other = role === 'sender' ? 'receiver' : 'sender';
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const previous = clients[role];
    res.clientId = clientId;
    clients[role] = res;
    previous?.end();
    res.write('retry: 1500\n\n');
    const heartbeat = setInterval(() => send(res, { type: 'heartbeat' }), 10000);
    res.on('close', () => clearInterval(heartbeat));
    send(clients[other], { type: 'peer-joined', role });
    if (clients[other]) send(res, { type: 'peer-joined', role: other });
    res.on('close', () => { if (clients[role] === res) { clients[role] = null; send(clients[other], { type: 'peer-left' }); } });
    return;
  }
  if (u.pathname === '/signal' && req.method === 'POST') {
    const from = u.searchParams.get('from');
    if (!['sender','receiver'].includes(from) || u.searchParams.get('token') !== token || (from === 'sender' && !local(req))) { res.writeHead(403); return res.end(); }
    let b = ''; req.on('data', c => { b += c; if (b.length > 65536) req.destroy(); });
    req.on('end', () => { try { const m = JSON.parse(b); if (['ready','offer','answer','ice'].includes(m.type)) send(clients[from === 'sender' ? 'receiver' : 'sender'], m); } catch {} res.end('ok'); });
    return;
  }
  const name = u.pathname === '/' ? '/sender.html' : u.pathname;
  const allowed = ['/sender.html','/receiver.html','/sender.js','/receiver.js','/viz.js','/style.css','/logo.svg'];
  if (!allowed.includes(name) || (name === '/sender.html' && !local(req))) { res.writeHead(404); return res.end('404'); }
  fs.readFile(path.join(__dirname, 'public', name), (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(name)] || 'application/octet-stream' }); res.end(data);
  });
 });
 return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '0.0.0.0', () => resolve(server)); });
}
if (require.main === module) start().then(() => console.log('Sonora: http://localhost:3000')).catch(console.error);
module.exports = { start };
