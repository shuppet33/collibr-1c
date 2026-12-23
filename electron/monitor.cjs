const { ipcRenderer } = require('electron')
window.addEventListener('DOMContentLoaded', () => {
  const button = document.getElementById('exit')
  button.onclick = () => ipcRenderer.send('monitor:confirm-exit')
})
ipcRenderer.on('progress', (_, message, keys, exit) => {
  document.getElementById('exit').hidden = !exit
  document.getElementById('keys').textContent = keys
  document.getElementById('message').textContent = message
})
