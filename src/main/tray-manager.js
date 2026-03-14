const { Tray, Menu, app } = require('electron');
const path = require('path');
const windowManager = require('./window-manager');
const clipboardMonitor = require('./clipboard-monitor');

let tray = null;

function create() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');
  tray = new Tray(iconPath);
  tray.setToolTip('Clipboard+');

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show Clipboard', click: () => windowManager.togglePopup() },
    { label: 'Settings', click: () => windowManager.showSettings() },
    { type: 'separator' },
    { label: 'Clear History', click: () => clipboardMonitor.clearHistory() },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => windowManager.togglePopup());
}

function destroy() {
  if (tray) {
    tray.destroy();
    tray = null;
  }
}

module.exports = { create, destroy };
