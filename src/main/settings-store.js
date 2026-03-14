const Store = require('electron-store');

const store = new Store({
  schema: {
    maxSlots: { type: 'number', minimum: 5, maximum: 10, default: 10 },
    hotkey: { type: 'string', default: 'CommandOrControl+Shift+V' },
    pollInterval: { type: 'number', minimum: 200, maximum: 2000, default: 500 },
    startOnBoot: { type: 'boolean', default: false },
    windowBounds: {
      type: ['object', 'null'],
      properties: {
        x: { type: 'number' },
        y: { type: 'number' },
        width: { type: 'number' },
        height: { type: 'number' }
      },
      default: null
    }
  },
  defaults: {
    maxSlots: 10,
    hotkey: 'CommandOrControl+Shift+V',
    pollInterval: 500,
    startOnBoot: false,
    windowBounds: null
  }
});

module.exports = store;
