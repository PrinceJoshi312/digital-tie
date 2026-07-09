# Digital Tie 👔
### Premium Mobile-to-Laptop Remote Control System

Digital Tie is a premium, web-based, low-latency remote control system that allows you to control your laptop's volume, media, browser, mouse (trackpad), and keyboard directly from any mobile web browser on your local Wi-Fi network. Built with **Python** on the backend and modern **HTML5, CSS3, and ES6 Javascript** on the frontend, it features a glassmorphic dark-mode UI, PWA support (installable on your phone's home screen), and secure PIN-based authentication.

---

## 📸 Architecture Diagram

```mermaid
graph TD
    subgraph Mobile Device
        UI[Mobile Browser / PWA Client] -->|HTTP Requests| API[REST Endpoints]
        UI -->|WebSockets| WS_Handlers[Real-Time Socket Events]
    end

    subgraph Laptop Server: Python
        Flask[Flask Web Server] --> API
        FlaskIO[Flask-SocketIO] --> WS_Handlers
        
        API -->|Audio Control| PyCaw[PyCaw & OLE COM]
        API -->|Browser Automation| WebBrowser[Webbrowser Library]
        
        WS_Handlers -->|Keystroke & Mouse Emulation| PyAutoGUI[PyAutoGUI Driver]
        WS_Handlers -->|Low-Latency Video Capture| MSS[MSS Screen Grab]
        
        PyCaw -->|Master Sound| OS_Audio[OS Audio Driver]
        PyAutoGUI -->|System Input| OS_Input[OS Mouse/Keyboard]
        MSS -->|Crop & Thumbnail| PIL[Pillow Image Compression]
    end

    style UI fill:#6c5ce7,stroke:#5849c4,stroke-width:2px,color:#fff
    style Flask fill:#202124,stroke:#3c4043,stroke-width:2px,color:#fff
    style FlaskIO fill:#202124,stroke:#3c4043,stroke-width:2px,color:#fff
```

---

## 🌟 Key Features & Implementation Details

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

---

## 🛠️ Technology Stack

### Backend (Laptop Server)
*   **Python 3.12+**: Core backend runtime.
*   **Flask**: Light REST web server serving the frontend and static assets.
*   **Flask-SocketIO / Socket.IO (v4)**: Low-latency WebSocket protocol handling continuous mouse and keyboard input events.
*   **PyAutoGUI**: System-level mouse cursor movement, clicks, and keystroke emulation.
*   **PyCaw / comtypes**: Windows Core Audio API wrapper to manage master volume and mute controls.
*   **mss**: Ultra-fast screenshot engine used for the screen share video stream.
*   **Pillow (PIL)**: Lightweight image processing to resize and compress screen grab frames.

### Frontend (Mobile Client)
*   **HTML5 / Semantic HTML**: Structural framework.
*   **Vanilla CSS3**: Design system featuring:
    *   Glassmorphic overlay cards (`backdrop-filter: blur()`).
    *   Touch-friendly ranges, sliders, and button layouts.
    *   Responsive design capped at a mobile standard `480px` width.
    *   Glow animations and active scale-down feedbacks on button presses.
*   **Vanilla JavaScript (ES6)**: Functional controllers handling Touch events, WebSocket event emission, throttled range input adjustments, and Service Worker caching.

---

## ⚙️ Setup & Installation

### Prerequisites
*   A laptop running **Windows** (tested on Windows 10/11).
*   **Python 3.12+** installed on the laptop.
*   Both the laptop and the mobile phone connected to the **same Wi-Fi network**.

### 1. Initialize the Project & Virtual Environment
Open a terminal (e.g. PowerShell) in the project root directory and run:

```powershell
# Create the virtual environment
python -m venv venv

# Activate the virtual environment
.\venv\Scripts\activate

# Install the required packages
pip install flask flask-socketio pyautogui pycaw comtypes pillow mss
```

### 2. Start the Server
Run the Flask server with the following command:

```powershell
python app.py
```

Upon launching, the server will output your network details and the security PIN in the terminal:
```text
==================================================
DIGITAL TIE REMOTE SERVER RUNNING!
To control your laptop from your phone, connect to:
--> http://192.168.29.30:5000 <--
Your Security PIN is:   0000   <-- Enter this on your phone
Make sure both devices are on the same Wi-Fi network.
==================================================
```

### 3. Customising Configuration (PIN & Port)
By default, the server runs on port `5000` and uses `0000` as the security PIN. To configure your own credentials privately:
1. Create a file named `config.json` in the root folder of the project.
2. Paste the following JSON structure and enter your desired values:
   ```json
   {
     "pin": "0000",
     "port": 5000
   }
   ```
   *Replace `"0000"` with your custom 4-digit PIN, and `5000` with your preferred port number.*
3. On startup, the Python backend will dynamically load this configuration. `config.json` is automatically ignored in `.gitignore`, preventing your password from being leaked to GitHub.

### 4. Connect Your Phone
1. Open the web browser on your phone and navigate to the connection URL (e.g. `http://192.168.29.30:5000`).
2. The browser will load the login screen. Type the **Security PIN** displayed on your laptop terminal (or loaded from your `config.json`).
3. The dashboard will connect and show a green **Connected** status.

---

## 📲 Install as a Web App (PWA) on Mobile

Digital Tie implements a Progressive Web App (PWA) architecture. You can install it on your mobile home screen to open it in an app-like standalone window without browser navigation search bars:

### On Android (Chrome / Firefox / Edge):
1. Load `http://<your-laptop-ip>:5000` in Chrome.
2. Tap the browser's three-dot menu in the top-right corner.
3. Select **Add to Home Screen** or **Install App**.

### On iOS / iPhone (Safari):
1. Load `http://<your-laptop-ip>:5000` in Safari.
2. Tap the **Share** button (box with an up-arrow icon) at the bottom.
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add** in the top-right corner.

---

## 🖥️ Silent Windows Autostart

To run the Digital Tie server automatically in the background when your laptop turns on, without displaying any command prompt window, choose one of the following methods:

### Method A: Windows Startup Folder (Easiest)
1. Press `Win + R` to open the Run dialog.
2. Type **`shell:startup`** and press **Enter** to open the startup directory.
3. Copy the file [digital_tie_launcher.vbs](file:///C:/Users/HP/OneDrive/Desktop/Digital_Tie/digital_tie_launcher.vbs) from the project directory.
4. Right-click inside the Windows Startup folder and select **Paste shortcut**.

### Method B: Windows Registry Run Key (Cleanest)
You can register the script in the user registry so it starts silently on login without shortcut files. Run the following command in Command Prompt:

```cmd
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "DigitalTieRemote" /t REG_SZ /d "wscript.exe \"C:\Users\HP\OneDrive\Desktop\Digital_Tie\digital_tie_launcher.vbs\"" /f
```

---

## 🛡️ Failsafe & Abort
To prevent runaway scripts or stuck cursor situations:
Move your physical laptop mouse cursor to any of the **four corners of the screen**. PyAutoGUI is configured with `FAILSAFE = True`, which immediately aborts execution of all remote emulated cursor inputs and button presses.
