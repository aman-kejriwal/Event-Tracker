
// sidepanel.js - Main logic and tracking engine for the Side Panel

let trackers = [];
let logs = [];
let globalActive = true;
let checkIntervalSeconds = 5;
let alertSoundType = 'chime';
let isSelectionActive = false;
let audioContext = null;

// Initialize the Side Panel
document.addEventListener('DOMContentLoaded', async () => {
  await loadState();
  initUIListeners();
  renderTrackers();
  renderLogs();
});

// Load state from chrome.storage.local
async function loadState() {
  try {
    const data = await chrome.storage.local.get(['trackers', 'logs', 'globalActive', 'checkIntervalSeconds', 'alertSoundType']);

    if (data.trackers) trackers = data.trackers;
    if (data.logs) logs = data.logs;
    if (data.globalActive !== undefined) globalActive = data.globalActive;
    if (data.checkIntervalSeconds !== undefined) checkIntervalSeconds = parseInt(data.checkIntervalSeconds, 10);
    if (data.alertSoundType) alertSoundType = data.alertSoundType;

    // Apply values to UI inputs
    document.getElementById('checkbox-global-active').checked = globalActive;
    document.getElementById('select-interval').value = checkIntervalSeconds;
    document.getElementById('select-sound').value = alertSoundType;

    updateHeaderStatus();
  } catch (e) {
    console.error("Error loading state from storage:", e);
  }
}

// Save state to chrome.storage.local
async function saveState() {
  try {
    await chrome.storage.local.set({
      trackers,
      logs,
      globalActive,
      checkIntervalSeconds,
      alertSoundType
    });
  } catch (e) {
    console.error("Error saving state to storage:", e);
  }
}

// Update the active badge in the header
function updateHeaderStatus() {
  const statusRing = document.querySelector('.pulse-ring');
  const statusText = document.querySelector('.status-text');

  if (globalActive && trackers.some(t => !t.isPaused)) {
    statusRing.className = 'pulse-ring green';
    statusText.textContent = 'Active';
    statusText.style.color = 'var(--text-success)';
  } else if (!globalActive) {
    statusRing.className = 'pulse-ring';
    statusRing.style.backgroundColor = 'var(--text-muted)';
    statusRing.style.boxShadow = 'none';
    statusText.textContent = 'Disabled';
    statusText.style.color = 'var(--text-muted)';
  } else {
    statusRing.className = 'pulse-ring';
    statusRing.style.backgroundColor = 'rgba(0, 240, 255, 0.4)';
    statusRing.style.boxShadow = '0 0 6px var(--neon-cyan)';
    statusText.textContent = 'Standby';
    statusText.style.color = 'var(--neon-cyan)';
  }
}

// Web Audio API Synthesizer for alerts (no external audio files required)
function playAlertSound(type = 'chime') {
  if (type === 'silent') return;

  try {
    // Lazy initialize AudioContext on user interaction
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }

    // Resume context if suspended (browser security policy)
    if (audioContext.state === 'suspended') {
      audioContext.resume();
    }

    const now = audioContext.currentTime;

    if (type === 'chime') {
      // High-quality synthesizer chiptune chime
      const osc1 = audioContext.createOscillator();
      const osc2 = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now); // C5
      osc1.frequency.exponentialRampToValueAtTime(880.00, now + 0.12); // A5

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(261.63, now); // C4
      osc2.frequency.exponentialRampToValueAtTime(440.00, now + 0.12); // A4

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
      // Two-tone rising upbeat success alert
      const osc = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880.00, now + 0.09); // A5
      osc.frequency.setValueAtTime(1174.66, now + 0.18); // D6

      gainNode.gain.setValueAtTime(0.0, now);
      gainNode.gain.linearRampToValueAtTime(0.1, now + 0.02);
      gainNode.gain.setValueAtTime(0.1, now + 0.18);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gainNode);
      gainNode.connect(audioContext.destination);

      osc.start(now);
      osc.stop(now + 0.45);

    } else if (type === 'alert') {
      // Intense warble alert beep
      const osc = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      osc.type = 'sawtooth';

      // Frequency warble
      osc.frequency.setValueAtTime(350, now);
      osc.frequency.linearRampToValueAtTime(450, now + 0.1);
      osc.frequency.linearRampToValueAtTime(350, now + 0.2);
      osc.frequency.linearRampToValueAtTime(450, now + 0.3);

      // Filter out high-frequency saw harshness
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

// Trigger desktop notification via chrome.notifications by routing it to the background script
function dispatchDesktopNotification(tracker, oldValue, newValue) {
  try {
    chrome.runtime.sendMessage({
      type: 'SHOW_NOTIFICATION',
      data: {
        trackerId: tracker.id,
        title: tracker.title,
        oldValue: oldValue,
        newValue: newValue,
        url: tracker.url
      }
    });
  } catch (e) {
    console.error("Error sending notification message to background:", e);
  }
}

// Initialize all UI elements click and value changes listeners
function initUIListeners() {
  // Global Toggle
  document.getElementById('checkbox-global-active').addEventListener('change', (e) => {
    globalActive = e.target.checked;
    saveState();
    updateHeaderStatus();
    renderTrackers();
  });

  // Interval change
  document.getElementById('select-interval').addEventListener('change', (e) => {
    checkIntervalSeconds = parseInt(e.target.value, 10);
    saveState();
  });

  // Sound change
  document.getElementById('select-sound').addEventListener('change', (e) => {
    alertSoundType = e.target.value;
    saveState();
  });

  // Test sound button
  document.getElementById('btn-test-sound').addEventListener('click', () => {
    playAlertSound(alertSoundType);
  });

  // Track New Element button
  document.getElementById('btn-select').addEventListener('click', activateElementSelector);

  // Cancel selection button
  document.getElementById('btn-cancel-selection').addEventListener('click', deactivateElementSelector);

  // Clear Logs
  document.getElementById('btn-clear-logs').addEventListener('click', () => {
    logs = [];
    saveState();
    renderLogs();
  });

  // Listener for selector responses from content script
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'ELEMENT_SELECTED') {
      addNewTracker(message.data);
      deactivateElementSelector();
      sendResponse({ success: true });
    } else if (message.type === 'SELECTION_CANCELLED') {
      deactivateElementSelector();
      sendResponse({ success: true });
    }
    return true;
  });

  // Listen for storage changes from background script (e.g. pausing tracker from notification)
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local') {
      let stateChanged = false;
      if (changes.trackers) {
        trackers = changes.trackers.newValue || [];
        stateChanged = true;
      }
      if (changes.logs) {
        logs = changes.logs.newValue || [];
        stateChanged = true;

        // Play audio chime alert for changes detected by background process
        const oldLogs = changes.logs.oldValue || [];
        const newLogs = changes.logs.newValue || [];
        if (newLogs.length > 0 && (oldLogs.length === 0 || newLogs[0].time !== oldLogs[0].time || newLogs[0].trackerId !== oldLogs[0].trackerId)) {
          if (newLogs[0].oldValue !== 'None (New Tracker)') {
            playAlertSound(alertSoundType);
          }
        }
      }
      if (changes.globalActive !== undefined) {
        globalActive = changes.globalActive.newValue;
        document.getElementById('checkbox-global-active').checked = globalActive;
        stateChanged = true;
      }
      if (changes.checkIntervalSeconds !== undefined) {
        checkIntervalSeconds = parseInt(changes.checkIntervalSeconds.newValue, 10);
        document.getElementById('select-interval').value = checkIntervalSeconds;
        stateChanged = true;
      }
      if (changes.alertSoundType) {
        alertSoundType = changes.alertSoundType.newValue;
        document.getElementById('select-sound').value = alertSoundType;
        stateChanged = true;
      }

      if (stateChanged) {
        renderTrackers();
        renderLogs();
        updateHeaderStatus();
      }
    }
  });
}

// Activate selection mode on the current active tab
async function activateElementSelector() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab) {
      alert("No active tab found. Please click inside a webpage tab first.");
      return;
    }

    // Restrict extension pages, chrome system pages, or the Chrome Web Store
    if (!tab.url ||
      tab.url.startsWith('chrome://') ||
      tab.url.startsWith('chrome-extension://') ||
      tab.url.includes('chromewebstore.google.com') ||
      tab.url.includes('chrome.google.com/webstore')) {
      alert("Chrome restricts extensions from running on system pages and the Chrome Web Store. Please switch to a regular website (e.g. google.com, wikipedia.org) to start tracking.");
      return;
    }

    isSelectionActive = true;
    document.getElementById('selection-status-box').classList.remove('hidden');
    document.getElementById('btn-select').disabled = true;
    document.getElementById('btn-select').style.opacity = '0.5';

    // Inject CSS to highlight hovered items
    await chrome.scripting.insertCSS({
      target: { tabId: tab.id },
      files: ['content.css']
    });

    // Notify active tab content script to initiate selection hover overlay
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'ACTIVATE_SELECTION' });
    } catch (e) {
      // Content script is not loaded in this tab (e.g. tab was open before extension install)
      // Inject content.js dynamically
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });
      // Retry sending message
      await chrome.tabs.sendMessage(tab.id, { type: 'ACTIVATE_SELECTION' });
    }
  } catch (err) {
    console.error("Error activating selector mode:", err);
    alert("Could not activate selection. Try reloading the target web page first.");
    deactivateElementSelector();
  }
}

// Cancel selection mode
async function deactivateElementSelector() {
  isSelectionActive = false;
  document.getElementById('selection-status-box').classList.add('hidden');
  document.getElementById('btn-select').disabled = false;
  document.getElementById('btn-select').style.opacity = '1';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && !tab.url.startsWith('chrome://')) {
      await chrome.tabs.sendMessage(tab.id, { type: 'DEACTIVATE_SELECTION' }).catch(() => { });
    }
  } catch (e) {
    // Swallowing connection/script errors on cleanup
  }
}

// Add a newly selected tracker item
function addNewTracker(data) {
  const newTracker = {
    id: 'tracker_' + Date.now(),
    title: data.title,
    url: data.url,
    selector: data.selector,
    lastValue: data.text,
    lastChecked: new Date().toLocaleTimeString(),
    status: 'active',
    statusMsg: 'Tracking started',
    isPaused: false,
    refreshMode: 'none'
  };

  trackers.unshift(newTracker);
  saveState();
  renderTrackers();
  updateHeaderStatus();
  playAlertSound('success');

  addLogEntry({
    trackerId: newTracker.id,
    title: newTracker.title,
    oldValue: 'None (New Tracker)',
    newValue: data.text || '[Empty/Blank Text]',
    time: new Date().toLocaleTimeString()
  });
}

// Add change entry to logs
function addLogEntry(entry) {
  logs.unshift(entry);
  // Cap at 100 entries
  if (logs.length > 100) {
    logs.pop();
  }
  saveState();
  renderLogs();
}

// Render the elements trackers list
function renderTrackers() {
  const container = document.getElementById('tracker-list-container');
  const countBadge = document.getElementById('tracker-count');

  // Clear container
  const items = container.querySelectorAll('.tracker-card');
  items.forEach(i => i.remove());

  countBadge.textContent = trackers.length;

  if (trackers.length === 0) {
    document.getElementById('empty-state').classList.remove('hidden');
    return;
  }

  document.getElementById('empty-state').classList.add('hidden');

  trackers.forEach(tracker => {
    const card = document.createElement('div');
    card.className = `tracker-card ${tracker.isPaused ? 'paused' : ''} ${tracker.status === 'changed' ? 'changed' : ''}`;
    card.id = tracker.id;

    // Status text mapping
    let statusClass = 'active';
    let statusText = 'Tracking';

    if (tracker.isPaused) {
      statusClass = 'paused-badge';
      statusText = 'Paused';
    } else if (tracker.status === 'offline') {
      statusClass = 'offline';
      statusText = tracker.statusMsg || 'Offline';
    } else if (tracker.refreshMode === 'fetch') {
      statusText = 'Fetch active';
    } else if (tracker.refreshMode === 'reload') {
      statusText = 'Reload active';
    }

    card.innerHTML = `
      <div class="card-top">
        <div class="card-info">
          <div class="card-title" title="${tracker.title}">${tracker.title}</div>
          <a href="${tracker.url}" target="_blank" class="card-url" title="${tracker.url}">${tracker.url}</a>
        </div>
        <span class="card-status ${statusClass}">${statusText}</span>
      </div>
      
      <div class="card-meta">
        <span class="card-selector" title="${tracker.selector}">Selector: ${tracker.selector}</span>
        <span class="card-time">Checked: ${tracker.lastChecked || 'Never'}</span>
      </div>
      
      <div class="card-mode-row">
        <label>Refresh Mode:</label>
        <div class="card-select-wrapper">
          <select class="select-refresh-mode">
            <option value="none" ${tracker.refreshMode === 'none' || !tracker.refreshMode ? 'selected' : ''}>No Refresh</option>
            <option value="reload" ${tracker.refreshMode === 'reload' ? 'selected' : ''}>Reload Tab</option>
            <option value="fetch" ${tracker.refreshMode === 'fetch' ? 'selected' : ''}>Silent Fetch</option>
          </select>
        </div>
      </div>
      
      <div class="card-value-box">
        <span class="value-label">Current Text Content:</span>
        <span class="value-content">${escapeHTML(tracker.lastValue) || '<em style="color:var(--text-muted)">[Empty Text]</em>'}</span>
      </div>
      
      <div class="card-actions">
        <button class="btn-card btn-toggle" title="${tracker.isPaused ? 'Resume Tracking' : 'Pause Tracking'}">
          ${tracker.isPaused ? '▶' : '⏸'}
        </button>
        <button class="btn-card btn-delete" title="Remove Tracker">🗑</button>
      </div>
    `;

    // Card control listeners
    card.querySelector('.btn-toggle').addEventListener('click', () => toggleTracker(tracker.id));
    card.querySelector('.btn-delete').addEventListener('click', () => deleteTracker(tracker.id));

    // Handle refresh mode changes
    const selectRefresh = card.querySelector('.select-refresh-mode');
    selectRefresh.addEventListener('change', (e) => {
      tracker.refreshMode = e.target.value;
      tracker.status = 'active';
      tracker.statusMsg = tracker.refreshMode === 'fetch' ? 'Fetch Mode Active' : (tracker.refreshMode === 'reload' ? 'Reload Mode Active' : 'Active monitoring');
      saveState();
      updateTrackerCardUI(tracker);
    });

    container.appendChild(card);
  });
}

// Render change logs list
function renderLogs() {
  const container = document.getElementById('log-list');
  container.innerHTML = '';

  if (logs.length === 0) {
    container.innerHTML = `
      <div id="empty-logs" class="empty-state-logs">
        <p>No change events recorded yet</p>
      </div>
    `;
    return;
  }

  logs.forEach(log => {
    const item = document.createElement('div');
    item.className = 'log-item text-change';

    // Clean strings to fit layout
    const oldVal = log.oldValue.length > 60 ? log.oldValue.substring(0, 57) + '...' : log.oldValue;
    const newVal = log.newValue.length > 60 ? log.newValue.substring(0, 57) + '...' : log.newValue;

    item.innerHTML = `
      <div class="log-header">
        <span class="log-title" title="${log.title}">${log.title}</span>
        <span class="log-time">${log.time}</span>
      </div>
      <div class="log-body">
        Changed from <em>"${escapeHTML(oldVal)}"</em> to <em>"${escapeHTML(newVal)}"</em>
      </div>
    `;
    container.appendChild(item);
  });
}

// Toggle tracker active/paused status
function toggleTracker(id) {
  const tracker = trackers.find(t => t.id === id);
  if (tracker) {
    tracker.isPaused = !tracker.isPaused;
    tracker.status = tracker.isPaused ? 'paused' : 'active';
    tracker.lastChecked = new Date().toLocaleTimeString();
    saveState();
    renderTrackers();
    updateHeaderStatus();
  }
}

// Remove a tracker item
function deleteTracker(id) {
  trackers = trackers.filter(t => t.id !== id);
  saveState();
  renderTrackers();
  updateHeaderStatus();
}


// Perform lightweight single-card DOM updates instead of heavy full lists re-render
function updateTrackerCardUI(tracker) {
  const card = document.getElementById(tracker.id);
  if (!card) return;

  // Re-apply states classes
  card.className = `tracker-card ${tracker.isPaused ? 'paused' : ''} ${tracker.status === 'changed' ? 'changed' : ''}`;

  // Update status badge
  const badge = card.querySelector('.card-status');
  if (badge) {
    badge.className = 'card-status';
    if (tracker.isPaused) {
      badge.classList.add('paused-badge');
      badge.textContent = 'Paused';
    } else if (tracker.status === 'offline') {
      badge.classList.add('offline');
      badge.textContent = tracker.statusMsg || 'Offline';
    } else {
      badge.classList.add('active');
      badge.textContent = tracker.refreshMode === 'fetch' ? 'Fetch active' : (tracker.refreshMode === 'reload' ? 'Reload active' : 'Tracking');
    }
  }

  // Update last checked time
  const timeSpan = card.querySelector('.card-time');
  if (timeSpan) {
    timeSpan.textContent = `Checked: ${tracker.lastChecked}`;
  }

  // Update text box content
  const valContent = card.querySelector('.value-content');
  if (valContent) {
    valContent.innerHTML = escapeHTML(tracker.lastValue) || '<em style="color:var(--text-muted)">[Empty Text]</em>';
  }

  updateHeaderStatus();
}

// Helper to escape HTML characters safely
function escapeHTML(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
