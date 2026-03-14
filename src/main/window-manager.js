const { BrowserWindow, screen } = require('electron');
const path = require('path');
const settingsStore = require('./settings-store');

let popupWindow = null;

const SNAP_DISTANCE = 15;
const DEFAULT_WIDTH = 350;
const DEFAULT_HEIGHT = 400;
const MIN_WIDTH = 300;
const MIN_HEIGHT = 200;
const MAX_WIDTH = 600;
const MAX_HEIGHT = 700;
const SETTINGS_THRESHOLD = 450;

function createPopupWindow() {
  if (popupWindow && !popupWindow.isDestroyed()) return popupWindow;

  const saved = settingsStore.get('windowBounds');
  let x, y, width, height;

  if (saved) {
    x = saved.x;
    y = saved.y;
    width = saved.width;
    height = saved.height;
  } else {
    const cursorPoint = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursorPoint);
    const { workArea } = display;
    width = DEFAULT_WIDTH;
    height = DEFAULT_HEIGHT;
    x = cursorPoint.x - Math.floor(width / 2);
    y = cursorPoint.y + 10;
    x = Math.max(workArea.x, Math.min(x, workArea.x + workArea.width - width));
    y = Math.max(workArea.y, Math.min(y, workArea.y + workArea.height - height));
  }

  popupWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    maxWidth: MAX_WIDTH,
    maxHeight: MAX_HEIGHT,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,   // Never steal focus from the target app
    show: false,
    backgroundColor: '#18181c',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload-popup.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  popupWindow.loadFile(path.join(__dirname, '..', 'renderer', 'popup', 'popup.html'));

  const saveBounds = () => {
    if (popupWindow && !popupWindow.isDestroyed()) {
      const bounds = popupWindow.getBounds();
      settingsStore.set('windowBounds', bounds);
    }
  };

  popupWindow.on('moved', () => {
    snapToEdge();
    saveBounds();
  });

  popupWindow.on('resized', () => {
    saveBounds();
    if (popupWindow && !popupWindow.isDestroyed()) {
      const { height: h } = popupWindow.getBounds();
      popupWindow.webContents.send('window-resized', { height: h, showSettings: h >= SETTINGS_THRESHOLD });
    }
  });

  popupWindow.on('closed', () => {
    popupWindow = null;
  });

  return popupWindow;
}

function snapToEdge() {
  if (!popupWindow || popupWindow.isDestroyed()) return;

  const bounds = popupWindow.getBounds();
  const cursorPoint = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const display = screen.getDisplayNearestPoint(cursorPoint);
  const { workArea } = display;

  let snapped = false;

  if (Math.abs(bounds.x - workArea.x) < SNAP_DISTANCE) {
    bounds.x = workArea.x;
    snapped = true;
  }
  if (Math.abs((bounds.x + bounds.width) - (workArea.x + workArea.width)) < SNAP_DISTANCE) {
    bounds.x = workArea.x + workArea.width - bounds.width;
    snapped = true;
  }
  if (Math.abs(bounds.y - workArea.y) < SNAP_DISTANCE) {
    bounds.y = workArea.y;
    snapped = true;
  }
  if (Math.abs((bounds.y + bounds.height) - (workArea.y + workArea.height)) < SNAP_DISTANCE) {
    bounds.y = workArea.y + workArea.height - bounds.height;
    snapped = true;
  }

  if (snapped) {
    popupWindow.setBounds(bounds);
  }
}

// Show popup without stealing focus — target app keeps focus the entire time
function showPopup() {
  if (!popupWindow || popupWindow.isDestroyed()) {
    console.log('[wm] showPopup: no window!');
    return;
  }
  console.log('[wm] showPopup: visible=%s minimized=%s', popupWindow.isVisible(), popupWindow.isMinimized());
  if (popupWindow.isMinimized()) popupWindow.restore();
  popupWindow.showInactive();
}

function togglePopup() {
  if (!popupWindow || popupWindow.isDestroyed()) {
    createPopupWindow();
    popupWindow.once('ready-to-show', () => showPopup());
  } else if (popupWindow.isVisible()) {
    hidePopup();
  } else {
    showPopup();
  }
}

function showPopupExpanded() {
  if (!popupWindow || popupWindow.isDestroyed()) {
    createPopupWindow();
    popupWindow.once('ready-to-show', () => {
      popupWindow.setSize(DEFAULT_WIDTH, MAX_HEIGHT);
      showPopup();
      popupWindow.webContents.send('window-resized', { height: MAX_HEIGHT, showSettings: true });
    });
  } else {
    const bounds = popupWindow.getBounds();
    if (bounds.height < SETTINGS_THRESHOLD) {
      popupWindow.setSize(bounds.width, MAX_HEIGHT);
    }
    showPopup();
  }
}

// Hide popup — target app already has focus, nothing to restore
function hidePopup() {
  if (!popupWindow || popupWindow.isDestroyed() || !popupWindow.isVisible()) {
    console.log('[wm] hidePopup: already hidden or destroyed');
    return;
  }
  console.log('[wm] hidePopup: hiding window');
  popupWindow.hide();
}

function isPopupVisible() {
  return popupWindow && !popupWindow.isDestroyed() && popupWindow.isVisible();
}

function getPopupWindow() { return popupWindow; }

// === Separate, focusable settings window ===
let settingsWindow = null;

function showSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 380,
    height: 420,
    resizable: false,
    alwaysOnTop: true,
    backgroundColor: '#1a1a1e',
    title: 'Clipboard+ Settings',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload-settings.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  settingsWindow.setMenuBarVisibility(false);
  settingsWindow.loadFile(path.join(__dirname, '..', 'renderer', 'settings', 'settings.html'));

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

module.exports = {
  createPopupWindow,
  showPopup,
  togglePopup,
  showPopupExpanded,
  hidePopup,
  isPopupVisible,
  getPopupWindow,
  showSettings
};
