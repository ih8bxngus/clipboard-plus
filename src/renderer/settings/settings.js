const maxSlotsInput = document.getElementById('maxSlots');
const maxSlotsValue = document.getElementById('maxSlotsValue');
const pollInput = document.getElementById('pollInterval');
const pollValue = document.getElementById('pollIntervalValue');
const startOnBootInput = document.getElementById('startOnBoot');
const saveBtn = document.getElementById('saveBtn');
const statusEl = document.getElementById('status');

// Load current settings
window.settingsAPI.getSettings().then((settings) => {
  maxSlotsInput.value = settings.maxSlots;
  maxSlotsValue.textContent = settings.maxSlots;
  pollInput.value = settings.pollInterval;
  pollValue.textContent = settings.pollInterval + 'ms';
  startOnBootInput.checked = settings.startOnBoot;
});

maxSlotsInput.addEventListener('input', () => {
  maxSlotsValue.textContent = maxSlotsInput.value;
});

pollInput.addEventListener('input', () => {
  pollValue.textContent = pollInput.value + 'ms';
});

saveBtn.addEventListener('click', async () => {
  const settings = {
    maxSlots: parseInt(maxSlotsInput.value),
    pollInterval: parseInt(pollInput.value),
    startOnBoot: startOnBootInput.checked
  };

  const result = await window.settingsAPI.saveSettings(settings);
  if (result) {
    statusEl.textContent = 'Saved!';
    setTimeout(() => { statusEl.textContent = ''; }, 2000);
  }
});
