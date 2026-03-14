// === Clipboard List ===
const listEl = document.getElementById('clipboard-list');
const emptyEl = document.getElementById('empty-state');
const settingsEl = document.getElementById('settings-section');
let selectedIndex = 0;
let currentHistory = [];

// --- Drag-and-drop state ---
let dragFromIndex = null;

function renderHistory(history) {
  currentHistory = history;
  listEl.innerHTML = '';
  emptyEl.style.display = history.length === 0 ? 'flex' : 'none';
  listEl.style.display = history.length === 0 ? 'none' : 'block';

  history.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'clip-item' + (index === selectedIndex ? ' selected' : '');
    li.draggable = true;
    li.dataset.index = index;

    // Drag handle
    const dragHandle = document.createElement('span');
    dragHandle.className = 'drag-handle';
    dragHandle.textContent = '\u2261'; // ≡ hamburger icon

    // Index badge
    const indexBadge = document.createElement('span');
    indexBadge.className = 'index-badge';
    indexBadge.textContent = index + 1;

    // Type badge
    const typeBadge = document.createElement('span');
    typeBadge.className = 'type-badge ' + item.type;
    typeBadge.textContent = item.type;

    // Content column (preview + tags)
    const clipContent = document.createElement('div');
    clipContent.className = 'clip-content';

    const preview = document.createElement('span');
    preview.className = 'preview';
    if (item.type === 'image') {
      const img = document.createElement('img');
      img.src = item.content;
      preview.appendChild(img);
    } else {
      preview.textContent = item.preview;
    }
    clipContent.appendChild(preview);

    // Actions (remove)
    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const removeBtn = document.createElement('span');
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = '\u00d7';
    removeBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const updated = await window.clipboardAPI.removeItem(index);
      renderHistory(updated);
    });
    actions.appendChild(removeBtn);

    li.appendChild(dragHandle);
    li.appendChild(indexBadge);
    li.appendChild(typeBadge);
    li.appendChild(clipContent);
    li.appendChild(actions);

    // Click to paste
    li.addEventListener('click', (e) => {
      if (e.target.closest('.remove-btn')) return;
      window.clipboardAPI.pasteItem(index);
    });

    // --- Drag events ---
    li.addEventListener('dragstart', (e) => {
      dragFromIndex = index;
      li.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(index));
    });

    li.addEventListener('dragend', () => {
      li.classList.remove('dragging');
      dragFromIndex = null;
      // Clean up all drag-over states
      document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    });

    li.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      // Show indicator
      document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
      if (dragFromIndex !== null && dragFromIndex !== index) {
        li.classList.add('drag-over');
      }
    });

    li.addEventListener('dragleave', () => {
      li.classList.remove('drag-over');
    });

    li.addEventListener('drop', async (e) => {
      e.preventDefault();
      li.classList.remove('drag-over');
      if (dragFromIndex !== null && dragFromIndex !== index) {
        const updated = await window.clipboardAPI.reorderItem(dragFromIndex, index);
        dragFromIndex = null;
        renderHistory(updated);
      }
    });

    listEl.appendChild(li);
  });
}

function updateSelection() {
  document.querySelectorAll('.clip-item').forEach((el, i) => {
    el.classList.toggle('selected', i === selectedIndex);
  });
  const selected = document.querySelector('.clip-item.selected');
  if (selected) selected.scrollIntoView({ block: 'nearest' });
}

// Keyboard shortcuts (1-9, Escape) are handled via globalShortcut in the main
// process since the popup is non-focusable and won't receive keyboard events.

// Initial load
window.clipboardAPI.getHistory().then(renderHistory);

// Live updates
window.clipboardAPI.onHistoryUpdated((history) => {
  selectedIndex = 0;
  renderHistory(history);
});

// === Minimize button ===
document.getElementById('minimize-btn').addEventListener('click', () => {
  window.clipboardAPI.closePopup();
});

// === Settings section (shown when window is tall enough) ===
const maxSlotsInput = document.getElementById('maxSlots');
const maxSlotsValue = document.getElementById('maxSlotsValue');
const pollInput = document.getElementById('pollInterval');
const pollValue = document.getElementById('pollIntervalValue');
const startOnBootInput = document.getElementById('startOnBoot');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');

let settingsLoaded = false;
async function loadSettings() {
  if (settingsLoaded) return;
  const settings = await window.clipboardAPI.getSettings();
  maxSlotsInput.value = settings.maxSlots;
  maxSlotsValue.textContent = settings.maxSlots;
  pollInput.value = settings.pollInterval;
  pollValue.textContent = settings.pollInterval + 'ms';
  startOnBootInput.checked = settings.startOnBoot;
  settingsLoaded = true;
}

maxSlotsInput.addEventListener('input', () => {
  maxSlotsValue.textContent = maxSlotsInput.value;
});

pollInput.addEventListener('input', () => {
  pollValue.textContent = pollInput.value + 'ms';
});

// Hotkey input is read-only in the popup (window is non-focusable).
// Use the Settings window from the system tray to change the hotkey.

saveBtn.addEventListener('click', async () => {
  const settings = {
    maxSlots: parseInt(maxSlotsInput.value),
    pollInterval: parseInt(pollInput.value),
    startOnBoot: startOnBootInput.checked
  };
  const result = await window.clipboardAPI.saveSettings(settings);
  if (result) {
    statusEl.textContent = 'Saved!';
    settingsLoaded = false;
    setTimeout(() => { statusEl.textContent = ''; }, 2000);
  }
});

function updateSettingsVisibility(showSettings) {
  if (showSettings) {
    settingsEl.classList.add('visible');
    loadSettings();
  } else {
    settingsEl.classList.remove('visible');
  }
}

window.clipboardAPI.onWindowResized((data) => {
  updateSettingsVisibility(data.showSettings);
});

updateSettingsVisibility(window.innerHeight >= 430);

const resizeObserver = new ResizeObserver(() => {
  updateSettingsVisibility(window.innerHeight >= 430);
});
resizeObserver.observe(document.body);

// Refresh displayed settings when changed from the settings window
window.clipboardAPI.onSettingsUpdated(() => {
  settingsLoaded = false;
  loadSettings();
});
