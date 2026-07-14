# Digital Tie 👔
### Premium Mobile-to-PC Remote Control System

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.12%2B-blue?style=for-the-badge&logo=python&logoColor=white" alt="Python Version" />
  <img src="https://img.shields.io/badge/Flask-3.0%2B-black?style=for-the-badge&logo=flask&logoColor=white" alt="Flask Framework" />
  <img src="https://img.shields.io/badge/Socket.io-4.0%2B-black?style=for-the-badge&logo=socket.io&logoColor=white" alt="Socket.io" />
  <img src="https://img.shields.io/badge/Capacitor-8.0%2B-blue?style=for-the-badge&logo=capacitor&logoColor=white" alt="Capacitor" />
  <img src="https://img.shields.io/badge/Android-Native-green?style=for-the-badge&logo=android&logoColor=white" alt="Android Support" />
  <img src="https://img.shields.io/badge/PWA-Installable-purple?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA Support" />
  <img src="https://img.shields.io/badge/Windows-10%20%2F%2011-blue?style=for-the-badge&logo=windows&logoColor=white" alt="Windows Support" />
  <img src="https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge" alt="License" />
  <img src="https://img.shields.io/github/stars/PrinceJoshi312/digital-tie?style=for-the-badge&color=gold" alt="GitHub Stars" />
  <img src="https://img.shields.io/github/forks/PrinceJoshi312/digital-tie?style=for-the-badge&color=blue" alt="GitHub Forks" />
</p>

---

## 🌟 Introduction & Motivation

**Digital Tie** is a modern cross-platform remote control system that transforms any smartphone into a powerful wireless controller for Windows PCs over a local Wi-Fi network.

### Why Digital Tie?
In a world saturated with commercial remote-control apps that require constant cloud connectivity, subscription sign-ups, and email registration—all while displaying intrusive ads and tracking your inputs—we built a local-first, privacy-respecting alternative. 

Digital Tie is designed for developers, creators, and power users who want:
*   ⚡ **Low Latency & High Speed**: Mouse tracking and keyboard inputs respond in sub-10ms ranges, creating a fluid, desktop-like experience.
*   🔄 **Real-Time Communication**: Uses WebSockets (via Socket.IO) for bi-directional state sync, enabling instant screenshots and system volume adjustments.
*   📱 **Mobile-First Interface**: An elegant glassmorphic dark-mode dashboard tailored specifically for mobile viewports.
*   🤖 **Native Android Support**: Equipped with a Capacitor native wrapper for full-screen integration, system back button support, and auto-connection.
*   🌐 **Installable PWA**: Features standard progressive web app scripts to install directly onto Android and iOS home screens without compiling code.
*   🔒 **Privacy-First (LAN)**: Complete independence from external servers, accounts, or clouds. All network traffic, clicks, keystrokes, and screen frames remain strictly on your local Wi-Fi router.

---

## 📸 Screenshots

*Visualize your remote desktop control setup with our tailored module layout.*

| Hero Screenshot | Dashboard |
| :---: | :---: |
| ![Hero Screenshot](https://raw.githubusercontent.com/PrinceJoshi312/digital-tie/main/assets/screenshots/hero.png) | ![Dashboard](https://raw.githubusercontent.com/PrinceJoshi312/digital-tie/main/assets/screenshots/dashboard.png) |

| Trackpad & Mouse | Media Controls |
| :---: | :---: |
| ![Trackpad](https://raw.githubusercontent.com/PrinceJoshi312/digital-tie/main/assets/screenshots/trackpad.png) | ![Media Controls](https://raw.githubusercontent.com/PrinceJoshi312/digital-tie/main/assets/screenshots/media.png) |

| Keyboard & Input | Android App Portal |
| :---: | :---: |
| ![Keyboard](https://raw.githubusercontent.com/PrinceJoshi312/digital-tie/main/assets/screenshots/keyboard.png) | ![Android App](https://raw.githubusercontent.com/PrinceJoshi312/digital-tie/main/assets/screenshots/android_app.png) |

| Real-Time Screen Sharing |
| :---: |
| ![Screen Sharing](https://raw.githubusercontent.com/PrinceJoshi312/digital-tie/main/assets/screenshots/screen_sharing.png) |

---

## ❓ Why Choose Digital Tie?

How does Digital Tie compare against existing remote solutions? Here is a breakdown of key differentiators:

| Feature Comparison | Digital Tie | Unified Remote | KDE Connect | Bluetooth Remotes |
| :--- | :---: | :---: | :---: | :---: |
| **Open Source** | **Yes (MIT)** | No | Yes (GPL) | No |
| **No Account Required** | **Yes** | No | Yes | Yes |
| **Local Only (No Cloud)** | **Yes** | Yes / Optional Cloud | Yes | Yes (Bluetooth range) |
| **Zero Telemetry / Ads** | **Yes** | No (Heavy Ads / Paywalls) | Yes | Yes |
| **No Heavy Client Install** | **Yes (PWA Option)** | No (Requires client app) | No (Requires desktop pkg) | No (Requires pairing/hardware) |
| **Real-Time Screen Share** | **Yes (Socket.IO)** | Paid Extra | No | No |
| **Customization** | **Easy (HTML/JS/Python)** | Complex | Complex | None |

*   **Browser-Based & Lightweight**: No need to install complex clients; open a local URL on any modern mobile browser.
*   **Privacy-First & Local-Only**: Digital Tie does not talk to external servers. No telemetry, no logs, and no input data ever leaves your router.
*   **No Accounts / Paywalls**: No subscription warnings, no registration, and no ads. Just scan, enter your PIN, and start controlling.
*   **Extensible**: Written in pure Python on the backend and standard Javascript on the frontend, making it trivial to add custom remote buttons, custom hotkeys, or macros.

---

## 🏗️ Architecture

Digital Tie uses a unified codebase where both the **Native Android App (Capacitor)** wrapper and the **PWA Web App** run on top of the exact same Python-Flask backend APIs.

```mermaid
graph TD
    subgraph Client ["Client Device (Smartphone)"]
        direction TB
        AndroidApp["Android App (Capacitor wrapper)"] -->|Loads viewport| WebView["System WebView Container"]
        PWA["Progressive Web App"] -->|Loads URL| Browser["Mobile Browser (Chrome/Safari)"]
        WebView -->|Interactions| WebUI["Glassmorphic UI (HTML/CSS/JS)"]
        Browser -->|Interactions| WebUI
    end

    subgraph Server ["Laptop Server (Windows PC)"]
        direction TB
        Flask["Flask Server (WSGI)"] -->|Serves Web Assets| WebUI
        FlaskIO["Flask-SocketIO Server"] <==>|Bi-directional WebSockets| WebUI
        
        FlaskIO -->|Mouse/Keys Emulation| PAG["PyAutoGUI Driver"]
        FlaskIO -->|Ultra-Fast Capture| MSS["MSS Screen Grab Engine"]
        
        Flask -->|REST APIs| REST["REST Endpoints"]
        REST -->|Audio Engine| PyCaw["PyCaw (Core Audio API)"]
        REST -->|Browser Ops| WB["Webbrowser API"]
    end

    subgraph OS ["Operating System & Hardware"]
        PAG -->|Keystrokes / Clicks| WinAPI["Windows OS APIs"]
        MSS -->|Buffer Capture| WinAPI
        PyCaw -->|COM Interfaces| WinAPI
        WinAPI -->|Hardware Direct Control| Desktop["System Inputs & Audio Output"]
    end

    classDef clientStyle fill:#1e1e2e,stroke:#cba6f7,stroke-width:2px,color:#cdd6f4;
    classDef serverStyle fill:#181825,stroke:#89b4fa,stroke-width:2px,color:#cdd6f4;
    classDef osStyle fill:#11111b,stroke:#f38ba8,stroke-width:2px,color:#cdd6f4;
    class Client clientStyle;
    class Server serverStyle;
    class OS osStyle;
```

> [!NOTE]  
> **Unified Backend Architecture**: Both standard web clients and the native Android wrapper hit the same endpoints. The Flask server serves static assets and processes REST APIs while the Socket.IO server processes high-frequency coordinate events, resulting in zero latency gaps between platforms.

---

## 📂 Project Structure

Below is the directory tree of the Digital Tie workspace:

```text
Digital_Tie/
├── android/                 # Native Android project generated by Capacitor
├── android-app/             # Android companion app source (with settings, Wake-on-LAN UI)
├── app.py                   # Main Flask application and server entrypoint
├── capacitor.config.json    # Capacitor configuration file
├── config.json              # Optional server settings (port, PIN, etc.)
├── package.json             # Node dependencies and project definition
├── static/                  # Static assets served by the Flask backend
│   ├── css/                 # Glassmorphic stylesheets
│   ├── images/              # Icon sets and images for PWA manifest
│   ├── js/                  # Socket.io client and main frontend JS
│   └── manifest.json        # PWA configuration metadata
├── sw.js                    # Service Worker script for offline asset caching
├── templates/               # HTML template files
│   └── index.html           # Main remote control web interface
└── README.md                # Project documentation
```

### Directory Breakdown
*   **`android/`**: Contains the native Gradle project files mapped by Capacitor. Android Studio uses this directory to build and deploy the WebView APK wrapper.
*   **`android-app/`**: A native Android companion project equipped with settings (to store custom IPs and MAC addresses) and a custom Wake-on-LAN UDP engine.
*   **`static/`**: Houses all asset files served to client browsers, including styles (`css/style.css`), libraries, and icons.
*   **`static/manifest.json`**: Provides PWA config criteria like theme colors and shortcuts.
*   **`templates/index.html`**: The single-page app template built using glassmorphism styling.
*   **`app.py`**: The server coordinator. Bootstraps Flask, initiates Flask-SocketIO, configures system dependencies, and listens on port `5000` (or your configured port).
*   **`sw.js`**: The service worker, running on the client browser. It caches the static assets (`index.html`, styles, client scripts) locally to ensure instant loads.

---

## 📋 Features & Status Matrix

| Feature | Status | Technology Behind It | Description |
| :--- | :---: | :--- | :--- |
| **Virtual Trackpad** | ✅ | HTML5 Touch API & PyAutoGUI | Slide finger to move cursor, tap to click, double tap, scroll strip. |
| **Screen Sharing** | ✅ | `mss` & Pillow & Multipart HTTP | Real-time viewport preview of laptop desktop on the trackpad. |
| **System Volume** | ✅ | PyCaw & Windows Core Audio APIs | Drag slider to adjust host volume; includes dynamic COM thread init. |
| **Media Controls** | ✅ | PyAutoGUI Keyboard Emulation | Toggle Play/Pause, Next Track, Previous Track, Volume Mute fallbacks. |
| **Browser Control** | ✅ | Python Webbrowser & Keystroke Hotkeys | Launch links, google queries, trigger F11, close/switch browser tabs. |
| **Keyboard Typing** | ✅ | PyAutoGUI write buffer strings | Type text in mobile textarea and pipe it straight to active cursor. |
| **PIN Authentication**| ✅ | Session Tokens & `localStorage` | Authenticates connections to prevent unauthorized LAN control. |
| **PWA Installability**| ✅ | HTML5 Service Workers & Web App Manifest| Launch without browser address bars directly from home screen. |
| **Android App** | ✅ | Capacitor WebView Wrapper | Lightweight standalone wrapper with back button support. |
| **Offline Assets** | ✅ | Service Worker Cache API | Core styling, fonts, and script interfaces load with zero latency. |

<details>
<summary>🔍 Click to Expand Technical Implementation Details</summary>

### 🖱️ 1. Virtual Trackpad (Mouse Emulation)
*   **Touch Movements**: Moves the laptop mouse pointer smoothly by listening to HTML5 Touch API events (`touchstart`, `touchmove`, `touchend`) and computing relative drag offsets (`dx`/`dy`).
*   **Tap Gestures**: Emulates a standard left-click on a single quick tap, and a double-click on a rapid double-tap.
*   **Dedicated Click Buttons**: Features physical Left Click and Right Click buttons at the bottom of the trackpad to guarantee click events on all mobile browser engines.
*   **Scroll Zone Strip**: Features a tactile vertical scroll strip on the right side of the trackpad to scroll pages or documents up/down.

### 🖥️ 2. Real-Time Screen Sharing
*   **Low-Latency Performance**: Powered by `mss` (Multi-System Screenshot library) which captures the screen in under 15ms.
*   **Resource Optimization**: Screenshots are resized using Pillow (`Image.thumbnail`) and compressed to a low-bitrate JPEG format to conserve bandwidth.
*   **Smart Socket Lifecycle Management**: The screen stream connection (`/api/screen_stream`) is **only active when you are viewing the Trackpad tab**. The moment you switch tabs, lock your phone, or close the page, the HTTP multipart connection terminates. The server detects the disconnect and instantly halts screenshot capture, bringing screen-sharing CPU usage to **0%**.
*   **Adjustable Opacity Controls**: Buttons at the top of the trackpad card allow you to toggle the screen share between **Full Screen** (90% opacity), **Dim Screen** (30% opacity watermark for better swipe visibility), and **Off** (stops the capture engine).

### 🔊 3. System Volume & Media
*   **Direct Windows Audio API Integration**: Uses `pycaw` to communicate directly with the Windows Endpoint Volume interface, enabling precise slider adjustments and master mute toggling.
*   **Flask Multi-Threading COM Fix**: Resolves common Windows COM errors in web frameworks by dynamically calling `comtypes.CoInitialize()` at the beginning of each audio request thread.
*   **Input Throttling**: The volume slider is throttled to send a maximum of 1 request per 100ms as you drag, preventing server request bottlenecks.
*   **Fail-Safe Keyboard Emulation**: If the system's audio drivers fail to load or interact with `pycaw`, the server automatically falls back to emulating multimedia keys (`volumeup`, `volumedown`, `volumemute`).

### 🌐 4. Browser Automation & Operations
*   **Open & Search**: Type a URL or keyword and press Open. The server automatically prefixes `https://` or converts the search query into a Google Search URL, opening it in your laptop's default browser.
*   **Quick Launcher Links**: Pre-configured buttons to launch YouTube, Netflix, Spotify, and Google.
*   **Tab Management Shortcuts**: Remote buttons to trigger `Ctrl+T` (New Tab), `Ctrl+W` (Close Tab), `Ctrl+Tab` (Next Tab), `Ctrl+Shift+Tab` (Previous Tab), F11 (Toggle Fullscreen), and page scrolls.

### ⌨️ 5. Remote Keyboard & OS Shortcuts
*   **Text Typing**: Enter text into the textarea and press Send Text. The server writes the entire string onto your laptop cursor using PyAutoGUI.
*   **Hotkeys**: Remote buttons to simulate essential Windows operations, such as **Show Desktop** (`Win+D`) and **Switch App** (`Alt+Tab`).

### 🔒 6. PIN Access Security
*   To prevent unauthorized users on your local network (roommates, family, shared Wi-Fi) from controlling your laptop, all REST and WebSocket connections are blocked by default.
*   The server uses a static or randomly generated PIN. The client must authenticate against `/api/auth` to receive access.
*   The validated PIN is stored in the mobile browser's `localStorage` so you do not have to type it on every connection, unless the server is restarted.
</details>

---

## 🤖 Android App Wrapper (Capacitor)

Digital Tie features a dedicated Android companion application wrapper built using **Capacitor**. 

### Key Advantages
*   **Immersive Display**: Launches in native full-screen mode, hiding browser address search bars (zero browser chrome layout).
*   **System Integration**: Handles Android back-button navigations seamlessly, allowing users to return to screens or settings.
*   **Wake-on-Lan (WoL) Integration**: Equipped with settings and custom UDP socket scripts to wake up sleeping laptops on demand.
*   **Persistent Configuration**: Saves custom Server IP Addresses and MAC coordinates locally.

### Native Android Deployment & Build
To build the APK file locally on your system:

#### 1. Setup Dependencies & Sync
Navigate to the root directory and synchronize Capacitor configuration:
```bash
# Install NPM packages
npm install

# Synchronize resources and copy web layouts to the Android assets directory
npx cap sync
```

#### 2. Build via Android Studio (Recommended)
```bash
# Open the Android project in Android Studio
npx cap open android
```
1.  Let Android Studio load and sync files (it will download Gradle and Android SDK configurations in the background).
2.  In the top menu, go to **Build** > **Build Bundle(s) / APK(s)** > **Build APK(s)**.
3.  Once compiled, a notification will appear. Click **Locate** to copy `app-debug.apk` to your phone.

#### 3. Online Cloud Builder Fallback
If you do not want to install Android Studio, you can push the project directory to a private GitHub repository and hook it up to services like Expo Application Services (EAS) or GitHub Actions workflows configured for Gradle builds.

---

## ⚙️ Setup & Installation

Follow the installation guide for your preferred client platform and backend setup:

### Prerequisites
*   A laptop running **Windows 10/11**.
*   **Python 3.12+** installed on the laptop.
*   Both the laptop and phone connected to the **same Wi-Fi router**.

---

### 💻 Windows Host Server Setup

1. **Clone the repository**:
   ```bash
   git clone https://github.com/PrinceJoshi312/digital-tie.git
   cd digital-tie
   ```

2. **Initialize Python Virtual Environment**:
   ```powershell
   # Create the virtual environment
   python -m venv venv

   # Activate the virtual environment
   .\venv\Scripts\activate

   # Install server requirements
   pip install flask flask-socketio pyautogui pycaw comtypes pillow mss
   ```

3. **Launch the Server**:
   ```powershell
   python app.py
   ```
   *The server console will output your network IP details and your temporary security PIN.*

---

### 📱 Android Native App Setup

1. Sync Capacitor assets to compile the source code:
   ```bash
   npm install
   npx cap sync
   ```
2. Follow the [Android App Wrapper Build instructions](#native-android-deployment--build) to compile and install the `.apk` on your mobile device.
3. Open the app on your phone, tap the **Gear Icon** (Settings) in the top-right corner:
   *   **Server IP**: Enter the IP shown in the host server terminal (e.g. `192.168.29.30`).
   *   **Port**: Default is `5000`.
   *   **MAC Address**: Input your host PC physical network address (obtain by typing `getmac` in Windows cmd) to activate Wake-on-LAN.
   *   Tap **Save Settings**.

---

### 🌐 Installable PWA Setup

If you prefer not to build the native Android app, you can install the lightweight PWA:

*   **On Android (Chrome / Edge / Firefox)**:
    1. Navigate to the server URL (e.g. `http://192.168.29.30:5000`) on your mobile browser.
    2. Tap the browser's three-dot menu in the top-right corner.
    3. Choose **Add to Home Screen** or **Install App**.
*   **On iOS / iPhone (Safari)**:
    1. Open `http://<your-laptop-ip>:5000` in Safari.
    2. Tap the **Share** button (box with an up-arrow icon) at the bottom.
    3. Select **Add to Home Screen** from the list, then tap **Add**.

---

### 🛠️ Developer Mode

To run a development instance of Digital Tie with active monitoring tools:

1. Enable flask debug configuration inside `app.py` or through env definitions:
   ```powershell
   $env:FLASK_ENV="development"
   python app.py
   ```
2. Modify files inside the `static/` and `templates/` folders.
3. Test your UI code responsive changes in the browser using Chrome DevTools (toggle Device Emulation to Mobile).
4. Run `npx cap copy` to push modified web templates straight to the Android build folder without full rebuild syncs.

---

## 🔧 Configuration Options

Configure Digital Tie by editing `config.json` in the project root:

```json
{
  "pin": "0000",
  "port": 5000
}
```

### Parameter Explanations
*   **`pin`**: A 4-digit code required to validate incoming connections. By default, it is set to `"0000"`. You can change this to any alphanumeric string.
*   **`port`**: The network port the server listens on (defaults to `5000`). If port 5000 is occupied, update this to another port (e.g., `8080`).
*   **Server IP**: The local IPv4 address of your laptop on the router. Run `ipconfig` on your Windows terminal to verify this address.

> [!TIP]
> The `config.json` file is ignored by Git in `.gitignore` to prevent you from accidentally committing your private access PIN to GitHub.

---

## 🔒 Security Architecture

Digital Tie is built for complete physical and cryptographic security within your home network:

*   **LAN Isolation Only**: The Flask web server binds exclusively to your local interface. Without explicit router port-forwarding, the remote controller cannot be seen or reached from the public internet.
*   **PIN Authentication**: All API requests and Socket connections verify the client's token against the PIN specified in `config.json` or generated at server startup. Unauthorized requests receive a `403 Forbidden` response.
*   **No Cloud Servers**: Unlike commercial products, Digital Tie does not route your inputs, clicks, or screenshots through external relay servers. Communication is point-to-peer (phone to PC).
*   **Zero Telemetry & Analytics**: Absolutely no usage data, tracking logs, or system diagnostics are gathered or sent.
*   **Input Failsafe Mechanism**: Move the physical laptop mouse cursor to any of the four corners of the screen. PyAutoGUI is configured with `FAILSAFE = True`, which immediately aborts all simulated scripts or remote keystrokes.

---

## ⚡ Performance Optimizations

Digital Tie is highly optimized to run smoothly on low-power hardware (such as laptops on battery saver):

*   **Low-Latency WebSockets**: Mouse movements and scroll actions are piped over WebSockets (via Socket.IO), yielding responsive cursor tracking under 10ms.
*   **MSS Screen Capture**: Screen captures avoid heavy Win32 window handles by directly accessing physical monitor buffers via the `mss` library, taking under 15ms.
*   **JPEG Downsampling**: Screenshot frames are scaled down dynamically using Pillow (`Image.thumbnail`) to a maximum width of 480px, and compressed into low-bitrate JPEGs, preserving bandwidth.
*   **Zero Idle CPU Usage**: The server stops screen capture immediately when you switch tabs, lock your device, or close the page. The backend detects the socket closure and immediately stops the capture routine, dropping the server screen-share CPU load to **0%**.
*   **Offline Asset Caching**: `sw.js` intercepts browser requests, caching stylesheets, icons, and Socket.IO client files locally. The interface loads instantly even on weak Wi-Fi networks.

---

## 🚀 Future Roadmap

- [ ] **Auto Device Discovery**: Integrate SSDP/mDNS multicast so the phone app finds the PC server IP automatically.
- [ ] **Multi-Monitor Support**: Switch between multiple screens connected to the host laptop.
- [ ] **Bidirectional File Transfer**: Drag-and-drop file browser to transfer files from mobile storage to PC and vice-versa.
- [ ] **Clipboard Sync**: Shared clipboard to instantly share copied text between phone and laptop.
- [ ] **Voice Control**: Execute macro commands using speech-to-text input.
- [ ] **Google Play Store Release**: Publish the companion app as a certified developer APK.
- [ ] **Cross-Platform Host Support**: Add native API handlers for macOS (AppleScript) and Linux (X11 / Wayland tools).
- [ ] **Wake-on-LAN Dashboard Integration**: Embed waking triggers directly on the front-end dashboard interface.
- [ ] **System State Commands**: Remote shutdown, restart, sleep, and hibernate buttons.
- [ ] **Dynamic Theme Selection**: Switch between Glassmorphism Dark, Serene Blue, and Light Mode themes.
- [ ] **Gesture Customization**: Custom trackpad gesture binds (pinch-to-zoom, three-finger drag, etc.).

---

## 💬 Frequently Asked Questions (FAQ)

### Can I use Digital Tie over the internet?
No. Digital Tie is designed to run exclusively on your local area network (LAN) to protect your inputs and keep response times low. If you need to access it remotely, you should set up a secure virtual private network (VPN) like Tailscale or WireGuard.

### Does it work on Linux or macOS?
Currently, the host server only supports Windows. We use Windows-specific libraries like `pycaw` to handle audio. Support for macOS and Linux hosts is planned for a future release (see [Roadmap](#-future-roadmap)).

### Can multiple mobile devices connect simultaneously?
Yes! The Socket.IO server handles multiple connection sockets concurrently. Note that running multiple screen-shares simultaneously will increase host CPU usage.

### Why does the screen-sharing feed stop?
To save battery and CPU cycles on both the laptop and phone, screen sharing is automatically terminated when you navigate away from the Trackpad tab, lock your phone, or minimize the browser/app. It resumes instantly when you return to the Trackpad.

### How do I change the security PIN?
Simply create a `config.json` file in the project root and define your custom PIN. See the [Configuration Options](#-configuration-options) section for details.

---

## 🖥️ Silent Autostart on Windows

To run Digital Tie silently in the background when your laptop boots up (without showing a command prompt window), select one of the following methods:

### Method A: Windows Startup Folder (Easiest)
1. Press `Win + R` to open the Run dialog.
2. Type `shell:startup` and press **Enter** to open the startup folder.
3. Copy the launcher file [digital_tie_launcher.vbs](file:///C:/Digital_Tie/digital_tie_launcher.vbs) from the project directory.
4. Right-click inside the Windows Startup folder and select **Paste Shortcut**.

### Method B: Windows Registry Key
You can register the script in the user registry so it starts silently on login without shortcut files. Run the following command in Command Prompt:

```cmd
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "DigitalTieRemote" /t REG_SZ /d "wscript.exe \"C:\Digital_Tie\digital_tie_launcher.vbs\"" /f
```

---

## 🤝 Contributing

We welcome contributions to Digital Tie! Whether you are fixing bugs, proposing new features, or improving documentation, here is how you can help:

1.  **Fork the Project**: Click the Fork button at the top of the repository.
2.  **Create a Feature Branch**:
    ```bash
    git checkout -b feature/amazing-feature
    ```
3.  **Commit Changes**: Ensure your commits follow clear, concise messages.
    ```bash
    git commit -m "feat: add multi-monitor toggle capabilities"
    ```
4.  **Push and Open a Pull Request**: Push to your branch and submit a PR back to the main repository.

For major modifications, please open an issue first to discuss what you would like to change.

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

---

<p align="center">
  Made with ❤️ by Prince Joshi and the Open Source Community.
</p>
