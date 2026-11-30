'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('voxMikoDesktop', {
  windowControl: (action) => {
    if (['minimize', 'maximize', 'close'].includes(action)) ipcRenderer.send('window:control', action);
  },
  onMaximized: (callback) => {
    const listener = (_event, maximized) => callback(Boolean(maximized));
    ipcRenderer.on('window:maximized', listener);
    return () => ipcRenderer.removeListener('window:maximized', listener);
  },
  getVersion: () => ipcRenderer.invoke('app:version'),
  openMikoWindow: () => ipcRenderer.send('miko:open'),
  mikoWindowControl: (action) => {
    if (['minimize', 'close'].includes(action)) ipcRenderer.send('miko:window-control', action);
  },
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('update:progress', listener);
    return () => ipcRenderer.removeListener('update:progress', listener);
  },
  exportPreset: (payload) => ipcRenderer.invoke('preset:save', payload),
  importPreset: () => ipcRenderer.invoke('preset:open'),
  saveRecording: (bytes, suggestedName) => ipcRenderer.invoke('recording:save', bytes, suggestedName),
});

