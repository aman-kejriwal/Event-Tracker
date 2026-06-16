// options.js - Options page logic for Live Tracker

document.addEventListener('DOMContentLoaded', async () => {
  await loadOptions();
  initOptionsListeners();
});

// Load options from chrome.storage.sync
async function loadOptions() {
  try {
    const data = await chrome.storage.sync.get([
      'globalActive',
      'checkIntervalSeconds',
      'alertSoundType'
    ]);

    // Set default values if not set
    if (data.globalActive !== undefined) {
      document.getElementById('global-active').checked = data.globalActive;
    } else {
      document.getElementById('global-active').checked = true;
    }

    if (data.checkIntervalSeconds) {
      document.getElementById('check-interval').value = data.checkIntervalSeconds;
    } else {
      document.getElementById('check-interval').value = 5;
    }

    if (data.alertSoundType) {
      document.getElementById('alert-sound').value = data.alertSoundType;
    } else {
      document.getElementById('alert-sound').value = 'chime';
    }
  } catch (e) {
    console.error('Error loading options:', e);
  }
}

// Save options to chrome.storage.sync
async function saveOptions() {
  try {
    const globalActive = document.getElementById('global-active').checked;
    const checkIntervalSeconds = parseInt(document.getElementById('check-interval').value, 10);
    const alertSoundType = document.getElementById('alert-sound').value;

    await chrome.storage.sync.set({
      globalActive,
      checkIntervalSeconds,
      alertSoundType
    });

    // Also update local storage for sidepanel and background
    await chrome.storage.local.set({
      globalActive,
      checkIntervalSeconds,
      alertSoundType
    });

    showNotification('Options saved successfully!');
  } catch (e) {
    console.error('Error saving options:', e);
    showNotification('Error saving options.');
  }
}

// Initialize options page listeners
function initOptionsListeners() {
  // Global active toggle
  document.getElementById('global-active').addEventListener('change', () => {
    saveOptions();
  });

  // Interval change
  document.getElementById('check-interval').addEventListener('change', () => {
    saveOptions();
  });

  // Sound change
  document.getElementById('alert-sound').addEventListener('change', () => {
    saveOptions();
  });

  // Test sound button
  document.getElementById('btn-test-sound').addEventListener('click', () => {
    const alertSoundType = document.getElementById('alert-sound').value;
    playAlertSound(alertSoundType);
  });

  // Reset button
  document.getElementById('btn-reset').addEventListener('click', async () => {
    if (confirm('Are you sure you want to reset all settings to defaults?')) {
      await chrome.storage.sync.clear();
      await chrome.storage.local.remove(['globalActive', 'checkIntervalSeconds', 'alertSoundType']);
      await loadOptions();
      showNotification('Settings reset to defaults.');
    }
  });
}

// Show notification to user
function showNotification(message) {
  // Create a temporary notification element
  const notification = document.createElement('div');
  notification.className = 'notification';
  notification.textContent = message;
  document.body.appendChild(notification);

  // Remove after 3 seconds
  setTimeout(() => {
    notification.remove();
  }, 3000);
}

// Play alert sound using Web Audio API
function playAlertSound(type = 'chime') {
  if (type === 'silent') return;

  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();

    const now = audioContext.currentTime;

    if (type === 'chime') {
      const osc1 = audioContext.createOscillator();
      const osc2 = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now);
      osc1.frequency.exponentialRampToValueAtTime(880.00, now + 0.12);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(261.63, now);
      osc2.frequency.exponentialRampToValueAtTime(440.00, now + 0.12);

      gainNode.gain.setValueAtTime(0.0, now);
      gainNode.gain.linearRampToValueAtTime(0.12, now + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(audioContext.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.65);
      osc2.stop(now + 0.65);

    } else if (type === 'success') {
      const osc = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880.00, now + 0.09);
      osc.frequency.setValueAtTime(1174.66, now + 0.18);

      gainNode.gain.setValueAtTime(0.0, now);
      gainNode.gain.linearRampToValueAtTime(0.1, now + 0.02);
      gainNode.gain.setValueAtTime(0.1, now + 0.18);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gainNode);
      gainNode.connect(audioContext.destination);

      osc.start(now);
      osc.stop(now + 0.45);

    } else if (type === 'alert') {
      const osc = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      osc.type = 'sawtooth';

      osc.frequency.setValueAtTime(350, now);
      osc.frequency.linearRampToValueAtTime(450, now + 0.1);
      osc.frequency.linearRampToValueAtTime(350, now + 0.2);
      osc.frequency.linearRampToValueAtTime(450, now + 0.3);

      const filter = audioContext.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1000;

      gainNode.gain.setValueAtTime(0.0, now);
      gainNode.gain.linearRampToValueAtTime(0.08, now + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(audioContext.destination);

      osc.start(now);
      osc.stop(now + 0.5);
    }
  } catch (err) {
    console.error("Audio Synthesis Error:", err);
  }
}