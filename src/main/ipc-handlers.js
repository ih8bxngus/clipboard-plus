const { ipcMain, clipboard, nativeImage, app } = require('electron');
const clipboardMonitor = require('./clipboard-monitor');
const settingsStore = require('./settings-store');
const shortcutManager = require('./shortcut-manager');
const windowManager = require('./window-manager');

// Write any clipboard history item to the system clipboard
function writeItemToClipboard(item) {
  if (!item) return;
  if (item.type === 'image') {
    const img = nativeImage.createFromDataURL(item.content);
    clipboard.writeImage(img);
  } else if (item.type === 'html') {
    clipboard.write({ text: item.content, html: item.html });
  } else {
    clipboard.writeText(item.content);
  }
}

// After any reorder/remove, sync item #1 to the system clipboard
function syncTopItemToClipboard() {
  const history = clipboardMonitor.getHistory();
  if (history.length > 0) {
    writeItemToClipboard(history[0]);
  }
}

function registerAll() {
  // Get clipboard history
  ipcMain.handle('get-clipboard-history', () => {
    return clipboardMonitor.getHistory();
  });

  // Paste a specific item: write to clipboard, hide popup, simulate Ctrl+V
  ipcMain.handle('paste-item', (_event, index) => {
    const history = clipboardMonitor.getHistory();
    const item = history[index];
    if (!item) return false;

    writeItemToClipboard(item);

    // Target app never lost focus (popup is non-focusable), just hide and paste
    windowManager.hidePopup();
    shortcutManager.unregisterPopupShortcuts();
    shortcutManager.simulatePaste();

    return true;
  });

  // Remove a single item — also clear system clipboard if it matches
  ipcMain.handle('remove-item', (_event, index) => {
    const history = clipboardMonitor.getHistory();
    const item = history[index];

    if (item) {
      // Clear system clipboard if the deleted item is what's currently on it
      const currentText = clipboard.readText();
      if (item.type !== 'image' && item.content === currentText) {
        clipboard.clear();
        clipboardMonitor.lastText = '';
      }
      if (item.type === 'image') {
        clipboard.clear();
        clipboardMonitor.lastImageHash = '';
      }
    }

    clipboardMonitor.removeEntry(index);
    return clipboardMonitor.getHistory();
  });

  // Reorder clipboard items (drag-and-drop) — auto-copy new #1 to system clipboard
  ipcMain.handle('reorder-item', (_event, fromIndex, toIndex) => {
    clipboardMonitor.reorderEntry(fromIndex, toIndex);
    syncTopItemToClipboard();
    return clipboardMonitor.getHistory();
  });

  // Tag an item
  ipcMain.handle('tag-item', (_event, index, tag) => {
    clipboardMonitor.addTag(index, tag);
    return clipboardMonitor.getHistory();
  });

  // Remove a tag from an item
  ipcMain.handle('untag-item', (_event, index, tag) => {
    clipboardMonitor.removeTag(index, tag);
    return clipboardMonitor.getHistory();
  });

  // Close/hide popup
  ipcMain.on('close-popup', () => {
    windowManager.hidePopup();
    shortcutManager.unregisterPopupShortcuts();
  });

  // Get settings
  ipcMain.handle('get-settings', () => {
    return {
      maxSlots: settingsStore.get('maxSlots'),
      hotkey: settingsStore.get('hotkey'),
      pollInterval: settingsStore.get('pollInterval'),
      startOnBoot: settingsStore.get('startOnBoot')
    };
  });

  // Save settings
  ipcMain.handle('save-settings', (_event, newSettings) => {
    if (newSettings.maxSlots !== undefined) {
      settingsStore.set('maxSlots', newSettings.maxSlots);
    }
    if (newSettings.pollInterval !== undefined) {
      settingsStore.set('pollInterval', newSettings.pollInterval);
      clipboardMonitor.stop();
      clipboardMonitor.start();
    }
    if (newSettings.startOnBoot !== undefined) {
      settingsStore.set('startOnBoot', newSettings.startOnBoot);
      app.setLoginItemSettings({ openAtLogin: newSettings.startOnBoot });
    }
    // Notify the popup so it can refresh displayed settings
    const popup = windowManager.getPopupWindow();
    if (popup && !popup.isDestroyed()) {
      popup.webContents.send('settings-updated', newSettings);
    }
    return true;
  });
}

module.exports = { registerAll };
