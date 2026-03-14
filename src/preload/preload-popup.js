const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('clipboardAPI', {
  getHistory: () => ipcRenderer.invoke('get-clipboard-history'),
  pasteItem: (index) => ipcRenderer.invoke('paste-item', index),
  removeItem: (index) => ipcRenderer.invoke('remove-item', index),
  reorderItem: (from, to) => ipcRenderer.invoke('reorder-item', from, to),
  tagItem: (index, tag) => ipcRenderer.invoke('tag-item', index, tag),
  untagItem: (index, tag) => ipcRenderer.invoke('untag-item', index, tag),
  closePopup: () => ipcRenderer.send('close-popup'),
  onHistoryUpdated: (callback) => {
    ipcRenderer.on('clipboard-history-updated', (_event, history) => callback(history));
  },

  // Settings
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),

  // Window events
  onWindowResized: (callback) => {
    ipcRenderer.on('window-resized', (_event, data) => callback(data));
  },
  onSettingsUpdated: (callback) => {
    ipcRenderer.on('settings-updated', (_event, settings) => callback(settings));
  }
});
