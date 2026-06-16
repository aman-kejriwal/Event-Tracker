// content.js - Content script for element selection and value retrieval

let isSelecting = false;
let hoveredElement = null;
let overlay = null;
let tooltip = null;

// Generate a unique CSS selector for an element
function getUniqueSelector(el) {
  if (!el || el.nodeType !== Node.ELEMENT_NODE) return '';
  
  // If element has a valid ID, use it (it should be unique)
  if (el.id && typeof el.id === 'string') {
    try {
      // Check if this ID is truly unique in the document
      const query = `#${CSS.escape(el.id)}`;
      if (document.querySelectorAll(query).length === 1) {
        return query;
      }
    } catch (e) {
      console.warn("Error parsing element ID selector:", e);
    }
  }
  
  const path = [];
  let current = el;
  
  while (current && current.nodeType === Node.ELEMENT_NODE) {
    let selector = current.nodeName.toLowerCase();
    
    // Use ID if available and unique
    if (current.id && typeof current.id === 'string') {
      try {
        const idSelector = `#${CSS.escape(current.id)}`;
        if (document.querySelectorAll(idSelector).length === 1) {
          path.unshift(idSelector);
          break; // Stop climbing if we hit a unique ID
        }
      } catch (e) {}
    }
    
    // Add classes if available
    if (current.classList && current.classList.length > 0) {
      const classes = Array.from(current.classList)
        .map(c => {
          try {
            return CSS.escape(c);
          } catch(e) {
            return '';
          }
        })
        .filter(c => c.length > 0)
        .join('.');
      if (classes) {
        selector += `.${classes}`;
      }
    }
    
    // Find index among siblings of same tag name
    let siblings = current.parentNode ? Array.from(current.parentNode.children) : [];
    let sameTagSiblings = siblings.filter(s => s.nodeName === current.nodeName);
    
    if (sameTagSiblings.length > 1) {
      let index = sameTagSiblings.indexOf(current) + 1;
      selector += `:nth-of-type(${index})`;
    }
    
    path.unshift(selector);
    current = current.parentNode;
  }
  
  return path.join(' > ');
}

// Get the text value of an element (handles input, textarea, and regular HTML nodes)
function getElementText(el) {
  if (!el) return '';
  
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    return el.value || '';
  }
  
  // Standard text retrieval
  return el.innerText !== undefined ? el.innerText.trim() : (el.textContent ? el.textContent.trim() : '');
}

// Create overlay and tooltip DOM elements
function createSelectorUI() {
  if (document.getElementById('live-tracker-highlight-overlay')) return;

  overlay = document.createElement('div');
  overlay.id = 'live-tracker-highlight-overlay';
  document.body.appendChild(overlay);

  tooltip = document.createElement('div');
  tooltip.id = 'live-tracker-highlight-tooltip';
  document.body.appendChild(tooltip);
}

// Remove overlay and tooltip DOM elements
function removeSelectorUI() {
  if (overlay && overlay.parentNode) {
    overlay.parentNode.removeChild(overlay);
  }
  if (tooltip && tooltip.parentNode) {
    tooltip.parentNode.removeChild(tooltip);
  }
  overlay = null;
  tooltip = null;
  hoveredElement = null;
}

// Position overlay and tooltip around a target element
function positionOverlay(el) {
  if (!el || !overlay || !tooltip) return;
  
  const rect = el.getBoundingClientRect();
  const scrollX = window.scrollX || window.pageXOffset;
  const scrollY = window.scrollY || window.pageYOffset;
  
  // Highlight box dimensions
  overlay.style.top = `${rect.top + scrollY}px`;
  overlay.style.left = `${rect.left + scrollX}px`;
  overlay.style.width = `${rect.width}px`;
  overlay.style.height = `${rect.height}px`;
  
  // Tooltip tag info
  const tagName = el.tagName.toLowerCase();
  const className = el.className ? `.${Array.from(el.classList).join('.')}` : '';
  const displayClass = className.length > 20 ? className.substring(0, 17) + '...' : className;
  
  tooltip.innerHTML = `<span class="live-tracker-tooltip-tag">&lt;${tagName}${displayClass}&gt;</span> Click to Track <span class="live-tracker-tooltip-shortcut">ESC to cancel</span>`;
  
  // Tooltip position: place above the element by default, or below if not enough room
  const tooltipRect = tooltip.getBoundingClientRect();
  let tooltipTop = rect.top + scrollY - tooltipRect.height - 8;
  
  if (rect.top < tooltipRect.height + 15) {
    // Put below
    tooltipTop = rect.bottom + scrollY + 8;
  }
  
  const tooltipLeft = Math.max(10, rect.left + scrollX + (rect.width / 2) - (tooltipRect.width / 2));
  
  tooltip.style.top = `${tooltipTop}px`;
  tooltip.style.left = `${tooltipLeft}px`;
}

// Event Listeners for Selector Mode
function handleMouseOver(e) {
  // Prevent highlighting extension UI itself
  if (e.target.id === 'live-tracker-highlight-overlay' || e.target.id === 'live-tracker-highlight-tooltip') {
    return;
  }
  
  hoveredElement = e.target;
  positionOverlay(hoveredElement);
}

function handleMouseClick(e) {
  // Ignore clicks on highlight/tooltip
  if (e.target.id === 'live-tracker-highlight-overlay' || e.target.id === 'live-tracker-highlight-tooltip') {
    return;
  }
  
  e.preventDefault();
  e.stopPropagation();
  
  if (hoveredElement) {
    const selector = getUniqueSelector(hoveredElement);
    const text = getElementText(hoveredElement);
    
    // Notify sidepanel about selected element
    chrome.runtime.sendMessage({
      type: 'ELEMENT_SELECTED',
      data: {
        selector: selector,
        text: text,
        url: window.location.href,
        title: document.title || window.location.hostname
      }
    });
  }
  
  deactivateSelectionMode();
}

function handleKeyDown(e) {
  if (e.key === 'Escape') {
    deactivateSelectionMode();
    // Notify sidepanel that selection was cancelled
    chrome.runtime.sendMessage({ type: 'SELECTION_CANCELLED' });
  }
}

function handleScrollOrResize() {
  if (hoveredElement) {
    positionOverlay(hoveredElement);
  }
}

// Activate / Deactivate Selection Mode
function activateSelectionMode() {
  if (isSelecting) return;
  isSelecting = true;
  
  createSelectorUI();
  
  // Use capturing phase to intercept click actions on the page
  window.addEventListener('mouseover', handleMouseOver, true);
  window.addEventListener('click', handleMouseClick, true);
  window.addEventListener('keydown', handleKeyDown, true);
  window.addEventListener('scroll', handleScrollOrResize, true);
  window.addEventListener('resize', handleScrollOrResize, true);
}

function deactivateSelectionMode() {
  if (!isSelecting) return;
  isSelecting = false;
  
  window.removeEventListener('mouseover', handleMouseOver, true);
  window.removeEventListener('click', handleMouseClick, true);
  window.removeEventListener('keydown', handleKeyDown, true);
  window.removeEventListener('scroll', handleScrollOrResize, true);
  window.removeEventListener('resize', handleScrollOrResize, true);
  
  removeSelectorUI();
}

// Listen for messages from the Side Panel
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'ACTIVATE_SELECTION') {
    activateSelectionMode();
    sendResponse({ success: true });
  } else if (message.type === 'DEACTIVATE_SELECTION') {
    deactivateSelectionMode();
    sendResponse({ success: true });
  } else if (message.type === 'GET_TEXT') {
    try {
      const el = document.querySelector(message.selector);
      if (el) {
        const text = getElementText(el);
        sendResponse({ success: true, text: text });
      } else {
        sendResponse({ success: false, error: 'Element not found' });
      }
    } catch (e) {
      sendResponse({ success: false, error: e.message });
    }
  }
  return true; // Keep message channel open for asynchronous responses
});
