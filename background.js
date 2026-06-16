// background.js - Service worker for Live Target Tracker

// Configure side panel behavior on script load to open panel natively on action click
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => {
    console.error("Error setting panel behavior:", error);
  });
}

// Listen for changes to trackers storage and configuration
chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName === 'local') {
    let configChanged = false;
    if (changes.globalActive) {
      configChanged = true;
    }
    if (changes.checkIntervalSeconds) {
      configChanged = true;
    }
    if (changes.trackers) {
      const oldVal = changes.trackers.oldValue || [];
      const newVal = changes.trackers.newValue || [];
      if (hasConfigChanged(oldVal, newVal)) {
        configChanged = true;
      }
    }
    
    if (configChanged) {
      await startTrackingEngine();
    }
  }
});

// Initialize side panel behavior and tracking engine on startup/installation
chrome.runtime.onInstalled.addListener(async () => {
  try {
    if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    }
  } catch (error) {
    console.error("Error running install initialization:", error);
  }
  await startTrackingEngine();
});

chrome.runtime.onStartup.addListener(async () => {
  try {
    if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    }
  } catch (error) {
    console.error("Error setting panel behavior on startup:", error);
  }
  await startTrackingEngine();
});

// Listen for messages from the side panel
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SHOW_NOTIFICATION') {
    (async () => {
      await showInterestingNotification(message.data);
      sendResponse({ success: true });
    })();
    return true; // Keep message channel open
  }
});

// Show custom interactive notification
async function showInterestingNotification(data) {
  const { trackerId, title, oldValue, newValue, url } = data;
  const notificationId = `tracker_notif_${Date.now()}`;
  
  const cleanOld = oldValue.length > 60 ? oldValue.substring(0, 57) + '...' : oldValue;
  const cleanNew = newValue.length > 60 ? newValue.substring(0, 57) + '...' : newValue;

  // Save mapping of notificationId to tracker/tab info in session storage
  try {
    const sessionData = await chrome.storage.session.get('notificationsMap');
    const notificationsMap = sessionData.notificationsMap || {};
    notificationsMap[notificationId] = { trackerId, url };
    await chrome.storage.session.set({ notificationsMap });
  } catch (e) {
    console.error("Error setting notification map in session storage:", e);
  }

  try {
    chrome.notifications.create(notificationId, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title: `🚨 Live Tracker Change Detected!`,
      message: `Element changed on: ${title}\n\n📉 Old: "${cleanOld}"\n📈 New: "${cleanNew}"`,
      buttons: [
        { title: '🔗 Focus Tab' },
        { title: '⏸ Pause Tracker' }
      ],
      priority: 2
    });
  } catch (error) {
    console.error("Error creating change notification:", error);
  }
}

// Handle notification button clicks
chrome.notifications.onButtonClicked.addListener(async (notificationId, buttonIndex) => {
  try {
    const sessionData = await chrome.storage.session.get('notificationsMap');
    const notificationsMap = sessionData.notificationsMap || {};
    const notificationInfo = notificationsMap[notificationId];
    
    if (!notificationInfo) return;
    
    if (buttonIndex === 0) {
      // Button 0: Focus Tab
      const urlWildcard = notificationInfo.url.split('#')[0];
      const tabs = await chrome.tabs.query({ url: urlWildcard });
      if (tabs.length > 0) {
        const tab = tabs[0];
        await chrome.tabs.update(tab.id, { active: true });
        if (tab.windowId) {
          await chrome.windows.update(tab.windowId, { focused: true });
        }
      } else {
        // Tab not open anymore, open a new one
        await chrome.tabs.create({ url: notificationInfo.url });
      }
    } else if (buttonIndex === 1) {
      // Button 1: Pause Tracker
      const data = await chrome.storage.local.get('trackers');
      const trackers = data.trackers || [];
      const trackerIndex = trackers.findIndex(t => t.id === notificationInfo.trackerId);
      if (trackerIndex !== -1) {
        trackers[trackerIndex].isPaused = true;
        trackers[trackerIndex].status = 'paused';
        trackers[trackerIndex].statusMsg = 'Paused from notification';
        await chrome.storage.local.set({ trackers });
        
        // Show confirmation banner
        try {
          chrome.notifications.create(`paused_${Date.now()}`, {
            type: 'basic',
            iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
            title: `Live Tracker Paused`,
            message: `Monitoring has been paused for: ${trackers[trackerIndex].title}`,
            priority: 1
          });
        } catch (error) {
          console.error("Error creating pause confirmation notification:", error);
        }
      }
    }
    
    // Clean up mapping
    delete notificationsMap[notificationId];
    await chrome.storage.session.set({ notificationsMap });
  } catch (error) {
    console.error("Error handling notification button click:", error);
  }
});

// --- Background Tracking Engine ---

let trackingIntervalId = null;
let creatingOffscreen = null;

// Compare if tracking configuration has changed to prevent infinite loops
function hasConfigChanged(oldTrackers, newTrackers) {
  if (!oldTrackers || !newTrackers) return true;
  if (oldTrackers.length !== newTrackers.length) return true;
  
  for (let i = 0; i < oldTrackers.length; i++) {
    const oldT = oldTrackers[i];
    const newT = newTrackers[i];
    if (oldT.id !== newT.id ||
        oldT.isPaused !== newT.isPaused ||
        oldT.refreshMode !== newT.refreshMode ||
        oldT.url !== newT.url ||
        oldT.selector !== newT.selector) {
      return true;
    }
  }
  return false;
}

// Setup or open offscreen document for DOM parsing in service worker context
async function setupOffscreenDocument() {
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT']
    });
    if (contexts.length > 0) return;
  }
  
  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }
  
  try {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['DOM_PARSER'],
      justification: 'Parse HTML to check tracked elements in fetch mode'
    });
    await creatingOffscreen;
  } catch (err) {
    if (!err.message.includes('Only a single offscreen document may be created')) {
      throw err;
    }
  } finally {
    creatingOffscreen = null;
  }
}

// Perform fetch check by routing network requests to the offscreen page
async function performFetchCheckOffscreen(tracker) {
  try {
    await setupOffscreenDocument();
    return await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'PERFORM_FETCH_CHECK',
      url: tracker.url,
      selector: tracker.selector
    });
  } catch (e) {
    console.error("Fetch check error:", e);
    return { success: false, error: 'Background fetch parsing failed' };
  }
}

// Run single element check
async function checkSingleTracker(tracker) {
  let changed = false;
  let oldValue = tracker.lastValue;
  let currentValue = tracker.lastValue;
  let status = tracker.status;
  let statusMsg = tracker.statusMsg;
  
  try {
    if (tracker.refreshMode === 'fetch') {
      const fetchResult = await performFetchCheckOffscreen(tracker);
      if (fetchResult && fetchResult.success) {
        currentValue = fetchResult.text;
        status = 'active';
        statusMsg = 'Active (Fetch)';
        if (currentValue !== oldValue) {
          changed = true;
        }
      } else {
        status = 'offline';
        statusMsg = fetchResult?.error || 'Fetch failed';
      }
    } else {
      // Tab based check
      const urlWildcard = tracker.url.split('#')[0];
      const tabs = await chrome.tabs.query({ url: urlWildcard });
      
      if (tabs.length === 0) {
        return {
          changed: false,
          currentValue: oldValue,
          status: 'offline',
          statusMsg: 'Target tab not open'
        };
      }
      
      const targetTab = tabs[0];
      
      // If 'reload' mode, reload target tab and await load completion
      if (tracker.refreshMode === 'reload') {
        try {
          await chrome.tabs.reload(targetTab.id);
          await new Promise((resolve) => {
            const listener = (tabId, changeInfo) => {
              if (tabId === targetTab.id && changeInfo.status === 'complete') {
                chrome.tabs.onUpdated.removeListener(listener);
                resolve();
              }
            };
            chrome.tabs.onUpdated.addListener(listener);
            setTimeout(() => {
              chrome.tabs.onUpdated.removeListener(listener);
              resolve();
            }, 10000); // 10s fallback timeout
          });
        } catch (e) {
          console.warn("Tab reload failed, querying directly:", e);
        }
      }
      
      // Query content script
      let response;
      try {
        response = await chrome.tabs.sendMessage(targetTab.id, {
          type: 'GET_TEXT',
          selector: tracker.selector
        });
      } catch (e) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: targetTab.id },
            files: ['content.js']
          });
          response = await chrome.tabs.sendMessage(targetTab.id, {
            type: 'GET_TEXT',
            selector: tracker.selector
          });
        } catch (innerErr) {
          return {
            changed: false,
            currentValue: oldValue,
            status: 'offline',
            statusMsg: 'Tab communication error'
          };
        }
      }
      
      if (response && response.success) {
        currentValue = response.text;
        status = 'active';
        statusMsg = 'Active (Tab)';
        if (currentValue !== oldValue) {
          changed = true;
        }
      } else {
        status = 'offline';
        statusMsg = response?.error || 'Element missing';
      }
    }
  } catch (err) {
    status = 'offline';
    statusMsg = 'Check failed';
  }
  
  return {
    changed,
    oldValue,
    newValue: currentValue,
    currentValue,
    status,
    statusMsg
  };
}

// Check all trackers and save updates to storage
async function runAllChecks() {
  const data = await chrome.storage.local.get(['trackers', 'globalActive']);
  const trackers = data.trackers || [];
  const globalActive = data.globalActive !== false;
  
  if (!globalActive || trackers.length === 0) return;
  
  let stateChanged = false;
  const updatedTrackers = [...trackers];
  const logsData = await chrome.storage.local.get('logs');
  let logs = logsData.logs || [];
  
  for (let i = 0; i < updatedTrackers.length; i++) {
    const tracker = updatedTrackers[i];
    if (tracker.isPaused) continue;
    
    const result = await checkSingleTracker(tracker);
    
    tracker.lastChecked = new Date().toLocaleTimeString();
    tracker.lastValue = result.currentValue;
    tracker.statusMsg = result.statusMsg;
    
    if (result.changed) {
      stateChanged = true;
      tracker.status = 'changed';
      
      logs.unshift({
        trackerId: tracker.id,
        title: tracker.title,
        oldValue: result.oldValue,
        newValue: result.newValue,
        time: new Date().toLocaleTimeString()
      });
      if (logs.length > 100) logs.pop();
      
      await showInterestingNotification({
        trackerId: tracker.id,
        title: tracker.title,
        oldValue: result.oldValue,
        newValue: result.newValue,
        url: tracker.url
      });
    } else {
      tracker.status = result.status;
    }
  }
  
  await chrome.storage.local.set({ trackers: updatedTrackers, logs });
}

// Start core background tracking loop
async function startTrackingEngine() {
  if (trackingIntervalId) {
    clearInterval(trackingIntervalId);
    trackingIntervalId = null;
  }
  
  const data = await chrome.storage.local.get(['trackers', 'globalActive', 'checkIntervalSeconds']);
  const trackers = data.trackers || [];
  const globalActive = data.globalActive !== false;
  const intervalSeconds = data.checkIntervalSeconds ? parseInt(data.checkIntervalSeconds, 10) : 5;
  
  if (!globalActive || trackers.length === 0 || trackers.every(t => t.isPaused)) {
    await chrome.alarms.clear('tracker_heartbeat');
    
    // Close offscreen document if no active/unpaused trackers
    if (chrome.runtime.getContexts) {
      const contexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT']
      }).catch(() => []);
      if (contexts && contexts.length > 0) {
        await chrome.offscreen.closeDocument().catch(() => {});
      }
    }
    return;
  }
  
  // Set up interval check loop for high frequency active sessions
  trackingIntervalId = setInterval(async () => {
    await runAllChecks();
  }, intervalSeconds * 1000);
  
  // Set up periodic alarm to wake up background service worker
  const periodInMinutes = Math.max(1, Math.ceil(intervalSeconds / 60));
  await chrome.alarms.create('tracker_heartbeat', {
    periodInMinutes: periodInMinutes
  });
}

// Wake up handler for alarms
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'tracker_heartbeat') {
    await runAllChecks();
    if (!trackingIntervalId) {
      await startTrackingEngine();
    }
  }
});

// Start engine on script initialization
startTrackingEngine();
