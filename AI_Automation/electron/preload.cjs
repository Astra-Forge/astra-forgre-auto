const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appBridge', {
  startRecording: (payload) => ipcRenderer.invoke('workflow:start-recording', payload),
  stopRecording: () => ipcRenderer.invoke('workflow:stop-recording'),
  replayWorkflow: () => ipcRenderer.invoke('workflow:replay'),
  exportWorkflow: () => ipcRenderer.invoke('workflow:export'),
  updateMetadata: (payload) => ipcRenderer.invoke('workflow:update-metadata', payload),
  renameWorkflow: (name) => ipcRenderer.send('workflow:rename', name),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  onWorkflowUpdate: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('workflow:update', listener);
    return () => ipcRenderer.removeListener('workflow:update', listener);
  },
});
