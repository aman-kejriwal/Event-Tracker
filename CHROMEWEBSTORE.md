# Chrome Web Store Listing — Live Target Tracker

> Last Updated: 2026-05-31

## Store Listing

**Extension Name**  
Live Target Tracker

**Short Description**  
Track changes to any text box, div, or web element at regular intervals with desktop notifications and customizable audio chime alerts.

**Detailed Description**  
Live Target Tracker lets you easily monitor dynamic values, prices, status indicators, text boxes, or any section of a web page and alerts you the second the content changes.

Key Features:
- Visual Element Selector: Simply click a button, hover over the page, and select any text element you want to track.
- Customizable Checking Intervals: Choose how frequently you want to scan for changes (every 5 seconds, 10 seconds, 30 seconds, or 1 minute).
- Audio Chime Alerts: Synthesized audio alerts (chime, success, alert) play immediately when a change is detected.
- Desktop Notifications: System-level notifications slide out to show you the old value and the new value.
- Live Status Dashboard: A modern, beautiful side panel that displays all monitored elements, their active connection status, and a history log of recent modifications.
- Low Resource Design: Uses built-in browser synthesizers for audio, saving CPU and memory footprint.

How to use it:
1. Click the extension icon in your toolbar to open the Live Tracker Side Panel.
2. Navigate to the website you want to monitor.
3. Click "Track New Element" in the Side Panel dashboard.
4. Hover over the element you want to watch (a glowing border will guide you) and click on it.
5. Live Target Tracker will immediately start monitoring that element and alert you when its text content updates!

Privacy & Permissions:
Live Target Tracker operates entirely on your local machine. It does not collect, store, or transmit your personal data, browser history, or website content to any external servers. All settings and track history are stored locally in your browser.

**Category**  
Developer Tools

**Single Purpose**  
Track changes to selected web page elements at regular intervals and alert the user with notifications and sound.

**Primary Language**  
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon | 128×128 PNG | ✅ Ready | icons/icon-128.png |
| Screenshot 1 | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 2 | 1280×800 or 640×400 | ⬜ Not created | |
| Small Promo Tile | 440×280 | ⬜ Not created | |

### Screenshot Notes
- **Screenshot 1**: Showing the Side Panel open alongside a mock web page, highlighting the element selector hover visual (cyan neon outline and tooltip).
- **Screenshot 2**: Showing the active Side Panel containing several tracked cards (active and paused) and the dynamic change logs.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Used to persist the list of monitored elements, user settings (intervals, sounds), and history change logs locally. |
| `sidePanel` | permissions | Used to render the main dashboard interface that stays active to run the 5-second interval timer. |
| `scripting` | permissions | Used to inject the selection outline stylesheet and dynamically query target element text. |
| `tabs` | permissions | Used to query if the monitored web page is open in the browser and target it for text extraction. |
| `notifications` | permissions | Used to display system desktop notifications to the user when element text changes are detected. |
| `<all_urls>` | host_permissions | Allows the extension to check text values on any webpage that the user chooses to monitor. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL**  
https://github.com/amankumar/live-target-tracker/blob/main/PRIVACY.md

## Distribution

**Visibility**: Public  
**Regions**: All regions  
**Pricing**: Free  

## Developer Info

**Publisher Name**  
Aman Kumar

**Contact Email**  
aman.kumar@example.com

**Support URL / Email**  
https://github.com/amankumar/live-target-tracker/issues

**Homepage URL**  
https://github.com/amankumar/live-target-tracker

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-05-31 | Initial launch of Live Target Tracker extension. | Draft |

## Review Notes

### Known Issues / Limitations
- Continuous 5-second tracking requires the Side Panel to remain open. If the Side Panel is closed, the extension checks stop to respect browser execution policies.
