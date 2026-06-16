# Live Tracker Chrome Extension

A Chrome extension for tracking user rights and permissions in real-time.

## Features
- Real-time monitoring of user permissions
- Visual dashboard for tracking access rights
- Customizable alerts for permission changes

## Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/your-username/live-tracker-extension.git
   ```
2. Navigate to the project directory:
   ```bash
   cd live-tracker-extension
   ```
3. Load the extension in Chrome:
   - Open Chrome and go to `chrome://extensions`
   - Enable "Developer mode" in the top right
   - Click "Load unpacked" and select the project directory

## Development
### Prerequisites
- Node.js (v16 or higher)
- npm or yarn

### Setup
```bash
# Install dependencies
npm install

# Run linting
npm run lint

# Run tests
npm test
```

### Building for Production
```bash
npm run build
```
The built extension will be in the `dist` directory.

## License
This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Contributing
Please read [CONTRIBUTING.md](CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.