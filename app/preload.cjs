const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('care', {
  state: () => ipcRenderer.invoke('state'),
  action: (action, value) => ipcRenderer.invoke('action', action, value),
  onState: callback => ipcRenderer.on('state', (_event, state) => callback(state)),
  onReminder: callback => ipcRenderer.on('reminder', (_event, message) => callback(message))
});
