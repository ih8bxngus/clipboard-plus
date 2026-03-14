const { app } = require('electron');
const clipboardMonitor = require('./clipboard-monitor');
const trayManager = require('./tray-manager');
const shortcutManager = require('./shortcut-manager');
const ipcHandlers = require('./ipc-handlers');
const settingsStore = require('./settings-store');
const windowManager = require('./window-manager');

// Single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    windowManager.togglePopup();
  });
}

app.on('ready', () => {
  // Register IPC handlers
  ipcHandlers.registerAll();

  // Start clipboard monitoring
  clipboardMonitor.start();

  // Register global hotkey
  shortcutManager.register();

  // Create system tray
  trayManager.create();

  // Create popup window (hidden, persistent)
  windowManager.createPopupWindow();

  // Set login item if configured
  if (settingsStore.get('startOnBoot')) {
    app.setLoginItemSettings({ openAtLogin: true });
  }

  // Push clipboard updates to popup window in real-time
  clipboardMonitor.onChange = (history) => {
    const popup = windowManager.getPopupWindow();
    if (popup && !popup.isDestroyed()) {
      popup.webContents.send('clipboard-history-updated', history);
    }
  };
});

// Keep app running in tray when all windows are closed
app.on('window-all-closed', () => {
  // Do nothing - app lives in the tray
});

app.on('will-quit', () => {
  shortcutManager.unregisterAll();
  clipboardMonitor.stop();
  trayManager.destroy();
});
