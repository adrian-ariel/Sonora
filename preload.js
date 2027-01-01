const { contextBridge, ipcRenderer } = require('electron');

if (process.platform === 'linux' && process.isMainFrame) {
  contextBridge.exposeInMainWorld('linuxAudio', {
    start(onSamples, onEnd) {
      ipcRenderer.removeAllListeners('pcm');
      ipcRenderer.removeAllListeners('capture-ended');
      ipcRenderer.on('pcm', (_, data) => onSamples(data));
      ipcRenderer.once('capture-ended', () => {
        ipcRenderer.removeAllListeners('pcm');
        onEnd();
      });
      ipcRenderer.send('capture');
    }
  });
}
