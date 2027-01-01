const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

test('captura o monitor da saída e envia apenas quadros estéreo completos', t => {
  const cp = require('node:child_process');
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.kill = t.mock.fn();
  t.mock.method(cp, 'execFile', (cmd, args, opts, cb) => cb(null, 'speakers\n'));
  t.mock.method(cp, 'spawn', (cmd, args) => {
    assert.equal(cmd, 'parec');
    assert.ok(args.includes('--device=speakers.monitor'));
    return child;
  });
  const ipc = new EventEmitter();
  const win = new EventEmitter();
  win.mainFrame = {};
  win.getURL = () => 'http://127.0.0.1:3210/';
  win.send = t.mock.fn();
  require('../linux').installCapture(ipc, win, 'http://127.0.0.1:3210');
  ipc.emit('capture', { sender: win, senderFrame: {} });
  assert.equal(cp.spawn.mock.callCount(), 0);
  ipc.emit('capture', { sender: win, senderFrame: win.mainFrame });
  child.stdout.emit('data', Buffer.from([1, 2, 3]));
  child.stdout.emit('data', Buffer.from([4, 5]));
  assert.deepEqual(win.send.mock.calls[0].arguments, ['pcm', Buffer.from([1, 2, 3, 4])]);
  win.emit('destroyed');
  assert.equal(child.kill.mock.callCount(), 1);
});
