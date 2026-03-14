const { clipboard, nativeImage } = require('electron');
const settingsStore = require('./settings-store');

class ClipboardMonitor {
  constructor() {
    this.history = [];
    this.lastText = '';
    this.lastImageHash = '';
    this.pollTimer = null;
    this.onChange = null;
  }

  start() {
    this._checkClipboard();
    const interval = settingsStore.get('pollInterval');
    this.pollTimer = setInterval(() => this._checkClipboard(), interval);
  }

  stop() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  _checkClipboard() {
    const maxSlots = settingsStore.get('maxSlots');
    const formats = clipboard.availableFormats();

    // Check for image
    if (formats.some(f => f.startsWith('image/'))) {
      const img = clipboard.readImage();
      if (!img.isEmpty()) {
        const dataUrl = img.toDataURL();
        const hash = dataUrl.slice(0, 200);
        if (hash !== this.lastImageHash) {
          this.lastImageHash = hash;
          this.lastText = '';
          this._addEntry({
            type: 'image',
            content: dataUrl,
            preview: '[Image]',
            timestamp: Date.now()
          }, maxSlots);
          return;
        }
      }
    }

    // Check for text/html
    const html = clipboard.readHTML();
    const text = clipboard.readText();

    if (text && text !== this.lastText) {
      this.lastText = text;
      this.lastImageHash = '';
      this._addEntry({
        type: html ? 'html' : 'text',
        content: text,
        html: html || null,
        preview: text.substring(0, 100),
        timestamp: Date.now()
      }, maxSlots);
    }
  }

  _addEntry(entry, maxSlots) {
    // Every entry gets a tags array
    entry.tags = [];

    // Deduplicate: remove existing identical entry so it moves to top
    // but preserve its tags
    let existingTags = [];
    this.history = this.history.filter(h => {
      if (h.type !== 'image' && entry.type !== 'image' && h.content === entry.content) {
        existingTags = h.tags || [];
        return false;
      }
      return true;
    });

    entry.tags = existingTags;
    this.history.unshift(entry);

    if (this.history.length > maxSlots) {
      this.history = this.history.slice(0, maxSlots);
    }

    if (this.onChange) this.onChange(this.history);
  }

  getHistory() {
    return this.history;
  }

  clearHistory() {
    this.history = [];
    this.lastText = '';
    this.lastImageHash = '';
    if (this.onChange) this.onChange(this.history);
  }

  removeEntry(index) {
    this.history.splice(index, 1);
    if (this.onChange) this.onChange(this.history);
  }

  reorderEntry(fromIndex, toIndex) {
    if (fromIndex < 0 || fromIndex >= this.history.length) return;
    if (toIndex < 0 || toIndex >= this.history.length) return;
    const [item] = this.history.splice(fromIndex, 1);
    this.history.splice(toIndex, 0, item);
    if (this.onChange) this.onChange(this.history);
  }

  addTag(index, tag) {
    const item = this.history[index];
    if (!item) return;
    if (!item.tags) item.tags = [];
    const normalized = tag.trim().toLowerCase();
    if (normalized && !item.tags.includes(normalized)) {
      item.tags.push(normalized);
      if (this.onChange) this.onChange(this.history);
    }
  }

  removeTag(index, tag) {
    const item = this.history[index];
    if (!item || !item.tags) return;
    item.tags = item.tags.filter(t => t !== tag);
    if (this.onChange) this.onChange(this.history);
  }
}

module.exports = new ClipboardMonitor();
