// offscreen.js - Background fetch and HTML parsing assistant

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target !== 'offscreen') return;
  
  if (message.type === 'PERFORM_FETCH_CHECK') {
    (async () => {
      try {
        const res = await fetch(message.url, {
          headers: {
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache'
          }
        });
        
        if (!res.ok) {
          sendResponse({ success: false, error: `HTTP ${res.status}` });
          return;
        }
        
        const html = await res.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        const el = doc.querySelector(message.selector);
        
        if (el) {
          const text = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' 
            ? el.value || '' 
            : (el.innerText || el.textContent || '').trim();
          sendResponse({ success: true, text: text });
        } else {
          sendResponse({ success: false, error: 'Element not in page code' });
        }
      } catch (e) {
        sendResponse({ success: false, error: 'Network fetch failed' });
      }
    })();
    return true; // Keep message channel open for async response
  }
});
