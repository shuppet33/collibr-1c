const { contextBridge, ipcRenderer } = require('electron')
const commands = [
  'snapshot',
  'openTest',
  'windows',
  'target',
  'createProfile',
  'selectProfile',
  'deleteProfile',
  'record',
  'probe',
  'parse',
  'read',
  'waiting',
  'resolve',
  'rule',
  'deleteUnmatched',
  'linkAlias',
  'setProductName',
  'replacement',
  'stock',
  'catalog',
  'transfer',
  'settings',
  'scenario',
  'start',
  'resume',
  'confirmExit',
  'pause',
  'stop',
]
const api = {}
for (const name of commands) api[name] = (value) => ipcRenderer.invoke('collibr:' + name, value)
api.subscribe = (listener) => {
  const receive = (_, state) => listener(state)
  ipcRenderer.on('collibr:state', receive)
  return () => ipcRenderer.removeListener('collibr:state', receive)
}
contextBridge.exposeInMainWorld('collibr', api)
