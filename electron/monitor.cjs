const { ipcRenderer } = require('electron')
window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('resume').onclick = () => ipcRenderer.send('monitor:resume-paused')
  const button = document.getElementById('exit')
  button.onclick = () => ipcRenderer.send('monitor:confirm-exit')
})
ipcRenderer.on('progress', (_, message, keys, exit, paused) => {
  document.getElementById('resume').hidden = !paused
  document.getElementById('exit').hidden = !exit
  document.getElementById('keys').textContent = keys
  document.getElementById('message').textContent = message
})
