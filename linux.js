const { spawn, execFile } = require('node:child_process');

function installCapture(ipc, contents, origin) {
  let recorder;
  let generation = 0;
  function stop() {
    generation++;
    recorder?.kill();
    recorder = null;
  }
  contents.on('did-start-navigation', stop);
  contents.on('render-process-gone', stop);
  contents.on('destroyed', stop);
  ipc.on('capture', event => {
    if (event.sender !== contents || event.senderFrame !== contents.mainFrame ||
        contents.getURL() !== origin + '/') return;
    stop();
    const id = generation;
    function ended() {
      if (generation !== id) return;
      stop();
      contents.send('capture-ended');
    }
    execFile('pactl', ['get-default-sink'], { timeout: 4000 }, (error, output) => {
      if (id !== generation) return;
      if (error || !output.trim()) return ended();
      recorder = spawn('parec', ['--device=' + output.trim() + '.monitor',
        '--raw', '--format=s16le', '--rate=48000', '--channels=2', '--latency-msec=25'],
        { stdio: ['ignore', 'pipe', 'inherit'] });
      recorder.once('error', ended);
      recorder.once('close', ended);
      let rest = Buffer.alloc(0);
      recorder.stdout.on('data', chunk => {
        if (generation !== id) return;
        const data = Buffer.concat([rest, chunk]);
        const length = data.length - data.length % 4;
        rest = data.subarray(length);
        if (length) contents.send('pcm', data.subarray(0, length));
      });
    });
  });
}
module.exports = { installCapture };
