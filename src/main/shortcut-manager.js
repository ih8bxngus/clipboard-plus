const { globalShortcut, clipboard, nativeImage } = require('electron');
const windowManager = require('./window-manager');
const clipboardMonitor = require('./clipboard-monitor');
const win32Focus = require('./win32-focus');
const { execFile } = require('child_process');

let popupShortcutsActive = false;
let popupShortcutTimer = null;

// How long 1-9 quick-paste shortcuts stay active after opening the popup (ms)
const SHORTCUT_TIMEOUT = 4000;

function pasteItem(index) {
  const history = clipboardMonitor.getHistory();
  if (!history || index >= history.length) return;

  const item = history[index];

  // Write item to system clipboard
  if (item.type === 'image') {
    const img = nativeImage.createFromDataURL(item.content);
    clipboard.writeImage(img);
  } else if (item.type === 'html') {
    clipboard.write({ text: item.content, html: item.html });
  } else {
    clipboard.writeText(item.content);
  }

  // Hide popup, then simulate paste into the target app (which never lost focus)
  windowManager.hidePopup();
  unregisterPopupShortcuts();
  simulatePaste();
}

function simulatePaste() {
  // On Windows with the low-level hook, injected keystrokes have LLKHF_INJECTED
  // so the hook ignores them — no need to unregister/re-register anything.
  const platform = process.platform;
  if (platform === 'win32') {
    win32Focus.waitAndPaste();
  } else if (platform === 'darwin') {
    setTimeout(() => {
      execFile('osascript', [
        '-e', 'tell application "System Events" to keystroke "v" using command down'
      ], (err) => { if (err) console.error('Auto-paste failed:', err.message); });
    }, 100);
  } else {
    setTimeout(() => {
      execFile('xdotool', ['key', 'ctrl+v'], (err) => {
        if (err) console.error('Auto-paste failed:', err.message);
      });
    }, 100);
  }
}

// Register temporary global shortcuts for quick-paste while popup is visible.
// These auto-expire after SHORTCUT_TIMEOUT ms so they don't interfere with
// normal typing when the popup is left open in the background.
function registerPopupShortcuts() {
  if (popupShortcutsActive) return;
  popupShortcutsActive = true;

  // Number keys 1-9 for quick paste
  for (let i = 1; i <= 9; i++) {
    globalShortcut.register(String(i), () => pasteItem(i - 1));
  }

  // Escape to close
  globalShortcut.register('Escape', () => {
    windowManager.hidePopup();
    unregisterPopupShortcuts();
  });

  // Auto-expire: unregister after timeout so keys don't interfere with typing
  clearTimeout(popupShortcutTimer);
  popupShortcutTimer = setTimeout(() => {
    unregisterPopupShortcuts();
  }, SHORTCUT_TIMEOUT);
}

function unregisterPopupShortcuts() {
  clearTimeout(popupShortcutTimer);
  popupShortcutTimer = null;

  if (!popupShortcutsActive) return;
  popupShortcutsActive = false;

  for (let i = 1; i <= 9; i++) {
    globalShortcut.unregister(String(i));
  }
  globalShortcut.unregister('Escape');
}

function register() {
  if (process.platform === 'win32' && win32Focus.available) {
    // Use low-level keyboard hook to intercept Ctrl+V (can't use globalShortcut
    // for Ctrl+V because Electron refuses to register OS-reserved shortcuts)
    win32Focus.installCtrlVHook({
      onShowPanel: () => {
        windowManager.showPopup();
        registerPopupShortcuts();
      },
      onPasteAndHide: () => {
        pasteItem(0);
      },
      onHidePanel: () => {
        windowManager.hidePopup();
        unregisterPopupShortcuts();
      },
      isPopupVisible: () => windowManager.isPopupVisible()
    });
  } else {
    // Non-Windows fallback: use Ctrl+Shift+V via Electron globalShortcut
    const hotkey = 'CommandOrControl+Shift+V';
    const success = globalShortcut.register(hotkey, () => {
      if (windowManager.isPopupVisible()) {
        if (popupShortcutsActive) {
          pasteItem(0);
        } else {
          registerPopupShortcuts();
        }
      } else {
        windowManager.togglePopup();
        registerPopupShortcuts();
      }
    });

    if (success) {
      console.log(`Hotkey registered: ${hotkey}`);
    } else {
      console.error(`Failed to register hotkey: ${hotkey}`);
    }
  }
}

function unregisterAll() {
  unregisterPopupShortcuts();
  win32Focus.removeCtrlVHook();
  globalShortcut.unregisterAll();
}

module.exports = { register, unregisterAll, unregisterPopupShortcuts, simulatePaste };
