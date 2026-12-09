# Digital Tie V1

Digital Tie is a self-hosted remote control for a Windows PC. Open its web interface on a phone connected to the same local network to use a trackpad, keyboard, browser controls, media keys, system volume controls, and a live screen preview.

The PC serves the interface and performs the requested input actions. There is no hosted relay or account service in the application. The default setup uses plain HTTP on a trusted LAN, so it is not suitable for an untrusted network or direct Internet exposure.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Requirements](#requirements)
- [Windows host setup](#windows-host-setup)
- [Phone setup](#phone-setup)
- [PWA installation](#pwa-installation)
- [Optional Android wrapper](#optional-android-wrapper)
- [Startup behavior](#startup-behavior)
- [Security and privacy](#security-and-privacy)
- [Troubleshooting](#troubleshooting)
- [Project structure](#project-structure)
- [Testing and development](#testing-and-development)
- [Limitations and roadmap](#limitations-and-roadmap)
- [License and contributions](#license-and-contributions)

## Features

| Feature | Current behavior |
| --- | --- |
| Mouse / trackpad | Relative pointer movement, left/right/middle click, and a scroll strip. |
| Screen preview | Authenticated multipart screen stream, shown alongside the control panes. |
| Keyboard | Text entry, common keys, navigation/function keys, and a physical-style numpad. |
| Press and hold | Pointer holds are released on cancellation/visibility changes. Backspace and the supported repeatable keys use server-authorized repeated key presses while held. |
| Browser tools | Open a URL or search and send browser tab, fullscreen, and scroll shortcuts to the PC. |
| Media | Play/pause, previous, next, and mute/volume-key fallbacks. |
| System volume | Windows Core Audio through PyCaw when available; keyboard fallback is used when supported. Device/API availability can vary. |
| Authentication | Server-side owner password/PIN verification, session cookies, login rate limiting, logout, and password change. |
| Appearance | Light, Dark, and System themes with a responsive phone-oriented interface. |
| PWA assets | Web manifest and a service worker that caches same-origin static assets only. Protected pages and APIs still require the server. |

## Architecture

```mermaid
flowchart LR
  Phone[Phone browser or optional Capacitor WebView] -->|HTTP page, static assets, screen stream| Flask[Windows Flask application]
  Phone <-->|Authenticated Socket.IO input events| Socket[Flask-SocketIO]
  Phone -->|Authenticated REST controls| Flask
  Flask --> Input[PyAutoGUI keyboard and mouse]
  Flask --> Audio[PyCaw / Windows audio]
  Flask --> Capture[MSS + Pillow screen capture]
  Input --> Desktop[Windows desktop]
  Audio --> Desktop
  Capture --> Phone
```

The Flask app serves the login page, dashboard, APIs, and screen stream. Socket.IO carries high-frequency pointer and keyboard events. PyAutoGUI performs input actions on the host desktop. MSS captures the screen and Pillow encodes preview frames. The application is intended for a Windows host; Android and iOS are clients.

## Requirements

### Windows host

- Windows 10 or Windows 11 is the intended host. The current project environment was verified on Windows with Python **3.13.14**; other combinations have not been tested in this release.
- Python 3.13.x and Git.
- A phone and PC on the same Wi-Fi/LAN for the normal setup.
- A desktop session available for PyAutoGUI input and screen capture.

`requirements.txt` pins the direct Python dependencies from the working V1 environment. PyAutoGUI and PyCaw integration are Windows-oriented.

### Optional Android APK build

- Node.js **22 or newer** and npm, as required by the locked Capacitor CLI.
- Android Studio and the Android SDK versions required by the checked-in Gradle project. The current project uses Android Gradle Plugin 8.13.0, Gradle 8.14.3, minimum SDK 24, and compile/target SDK 36.
- An Android device to install and exercise the APK.

A native APK is optional. The phone browser is the normal client. The current Android folder is a thin Capacitor WebView wrapper; it does not add a separate remote-control backend.

## Windows host setup

### 1. Install and verify Python and Git

Install Python 3.13 and Git for Windows. In PowerShell, check:

```powershell
py -3.13 --version
git --version
```

The tested environment reports Python 3.13.14.

### 2. Clone the repository

```powershell
git clone https://github.com/PrinceJoshi312/digital-tie.git
cd digital-tie
```

### 3. Create the virtual environment and install dependencies

```powershell
py -3.13 -m venv venv
.\venv\Scripts\python.exe -m pip install --upgrade pip
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

Using the interpreter path directly avoids PowerShell activation-policy changes.

### 4. Create private authentication configuration

The app has **no default PIN**. It will not start without a valid local `.digital_tie_auth.json` file. Copy the example and replace both placeholders with private values:

```powershell
Copy-Item .digital_tie_auth.example.json .digital_tie_auth.json
notepad .digital_tie_auth.json
```

Choose a unique owner password/PIN. Generate a strong Flask signing key in a local terminal with:

```powershell
.\venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
```

Paste that output into `secret_key`, save the file, and do not share or commit it. The example file is deliberately not a usable credential. The real auth file is ignored by Git. The initial owner PIN is stored locally in this file; after using **Change Password**, the app stores a one-way scrypt password hash instead.

### 5. Optional port configuration

Port 5000 is the default. To change it, copy the safe example and edit `port`:

```powershell
Copy-Item config.example.json config.json
notepad config.json
```

`config.json` is local-only and may contain only the server port. Authentication belongs in `.digital_tie_auth.json`, not `config.json`.

### 6. Start V1

From the project directory:

```powershell
.\venv\Scripts\python.exe app.py
```

Keep the process running. The console prints the current LAN URL. Open `http://127.0.0.1:5000/login` on the PC to check the login page. The app binds to `0.0.0.0` so a phone can reach it; restrict access with Windows Firewall to the trusted Private network profile.

On first access, allow the app through Windows Firewall only for a network profile you trust. Do not allow it on Public networks. Find the PC's Wi-Fi IPv4 address with:

```powershell
ipconfig
```

Use the IPv4 address shown for the connected Wi-Fi adapter. Do not use `127.0.0.1` on the phone.

## Phone setup

1. Connect the phone and PC to the same trusted Wi-Fi/LAN.
2. Find the PC's Wi-Fi IPv4 address with `ipconfig` on the PC.
3. On the phone, open `http://<PC-LAN-IPv4>:5000/login` (or the configured port).
4. Sign in using the owner password/PIN created on the PC.
5. Select Mouse, Keyboard, Browser Tools, or More. Keep the PC awake and its desktop session available while sending input.
6. If the PC's address changes, use its new Wi-Fi IPv4 address in the phone browser.

The remote keyboard and mouse send real input to the PC's focused desktop. Check which PC application has focus before using them.

## PWA installation

The project includes a web manifest and service worker. The service worker caches static same-origin assets only; it does not cache the dashboard, login result, APIs, screen stream, or Socket.IO responses. Offline use cannot authenticate or control the PC.

PWA installation generally requires a secure browser context. The default LAN setup is HTTP, and service-worker/PWA installation can be unavailable on a phone for an HTTP LAN address. If the browser offers **Install app** or **Add to Home Screen**, it can be used, but this path has not been verified across Android/iOS browsers. On iPhone, Safari's **Share → Add to Home Screen** may add a shortcut; that does not provide offline control.

## Optional Android wrapper

The checked-in `android/` directory is the current Capacitor project. Its server URL must point to your PC, not the example address. The private `capacitor.config.json` is not published; start from the sanitized example:

```powershell
npm ci
Copy-Item capacitor.config.example.json capacitor.config.json
notepad capacitor.config.json
```

Replace `192.168.1.10` in `server.url` with the PC's current LAN IPv4 address. Then synchronize and open Android Studio:

```powershell
npx cap sync android
npx cap open android
```

In Android Studio, build a debug APK using **Build → Build Bundle(s) / APK(s) → Build APK(s)**. Install that APK on the phone, keep the PC server running, and sign in normally. This wrapper uses cleartext HTTP to reach the configured LAN URL. Do not use it on an untrusted network.

The checked-in Capacitor/Gradle configuration was inspected, but an APK build and device test were not performed for this release. The legacy `android-app/` prototype is not the supported Capacitor client and is excluded from the current release candidate.

## Startup behavior

For a normal manual start, use the command in [Windows host setup](#6-start-v1). The project does not ship a portable automatic-startup installer. The current machine's Windows Startup entry and Task Scheduler task are local configuration and are not part of this repository. `digital_tie_launcher.vbs` expects the optional per-user task named **Digital Tie V1 Host**; a fresh clone can use the manual Python command above.

## Security and privacy

- Login and authorization are enforced by the Flask server. The PIN is not embedded in the dashboard or stored in browser localStorage.
- Session and one-use dashboard-grant cookies are HttpOnly and SameSite=Strict. They are marked Secure for HTTPS requests (or when `DIGITAL_TIE_COOKIE_SECURE` is enabled). The default LAN deployment is HTTP, so traffic is not encrypted by TLS.
- A successful login authorizes one dashboard load with a 60-second one-use grant. A later dashboard reload/direct load requires the owner to sign in again. Sessions have an eight-hour maximum lifetime and are held in memory; restarting the server invalidates them.
- Failed logins are rate-limited to five attempts per source address in a 15-minute window. This counter is in memory and resets on server restart.
- Logout and password changes revoke the active session. Password changes require the current password, a same-origin request, and a new password of 8–128 characters; the new credential is stored as a scrypt hash.
- Protected REST routes, screen streaming, and Socket.IO require an authenticated server-side session. Socket.IO uses the HttpOnly session cookie and releases held keys when a client disconnects.
- The server listens on all interfaces (`0.0.0.0`) for LAN access. Use a trusted network, allow only the Private firewall profile, and do not configure router port forwarding.
- The default setup is HTTP and does not provide TLS. Anyone able to observe traffic on the LAN may be able to observe it. Do not use an untrusted/shared network for remote control.
- The dashboard loads Font Awesome styles from cdnjs for icons, so a client may contact that CDN. No claim of zero third-party requests is made.
- PyAutoGUI's failsafe is enabled. Moving the host pointer to a screen corner triggers its failsafe behavior.

## Troubleshooting

| Problem | Checks |
| --- | --- |
| Phone cannot reach the PC | Confirm both devices share the same LAN, use the PC Wi-Fi IPv4 address (not `127.0.0.1`), check the configured port, and allow the app only on the trusted Private firewall profile. Guest Wi-Fi/client isolation can block device-to-device traffic. |
| Port 5000 is occupied | Check for another server before starting V1. Stop only a process you have identified as V1; do not terminate unknown processes. Or set a different `port` in local `config.json`. |
| Invalid PIN/password | Use the credential in the local auth file. There is no default PIN. If the password was changed, the old PIN no longer works; do not replace the auth file unless you understand the recovery consequences. |
| Python dependency errors | Confirm `py -3.13 --version`, recreate only a new venv if appropriate, and install from `requirements.txt`. `pip check` can report incompatible installed packages. |
| Screen preview is blank/stale | Keep the server and desktop session active; reload after signing in again. Screen access is server-authenticated and is not available offline. |
| Volume control unavailable | Confirm Windows exposes an active audio endpoint. PyCaw availability varies by device/driver; media volume keys may be used as a fallback. |
| Browser controls seem inactive | Confirm the PC desktop is unlocked and the intended application has focus. Browser actions are sent to the host's desktop session. |
| Android sync/build fails | Confirm Node.js 22+, npm, Android Studio/SDK are installed; verify `capacitor.config.json` uses the PC's current LAN URL; run `npm ci` and `npx cap sync android` before opening the project. |
| PWA does not install or works offline | LAN HTTP may not satisfy secure-context requirements. The service worker deliberately does not cache protected pages or APIs. Use the normal browser URL while the server is online. |
| Server does not start | Confirm `.digital_tie_auth.json` exists and contains a non-empty PIN/password or password hash plus a signing key of at least 32 characters. Check whether the configured port is occupied and read the console traceback. |

## Project structure

```text
Digital Tie V1/
├── app.py                         Flask, REST, Socket.IO, authentication, screen capture
├── digital_tie_launcher.vbs       Optional Task Scheduler entry point
├── requirements.txt               Pinned Python host dependencies
├── config.example.json            Safe optional port example
├── .digital_tie_auth.example.json Safe auth-config placeholders
├── capacitor.config.example.json  Safe native-wrapper URL example
├── package.json / package-lock.json Capacitor tooling dependencies
├── android/                       Capacitor Android wrapper source
├── static/
│   ├── css/style.css              Responsive themes and controls
│   ├── js/main.js                 Authenticated dashboard interactions
│   ├── js/login.js                Login submission
│   ├── js/socket.io.min.js        Local Socket.IO client
│   ├── images/                    App icons and image assets
│   └── manifest.json              PWA metadata
├── templates/                     Login and dashboard HTML
├── tests/test_auth.py              Authentication and control regression tests
├── sw.js                           Static-asset-only service worker
└── www/index.html                  Capacitor webDir fallback page
```

Local-only files such as `venv/`, `.digital_tie_auth.json`, `config.json`, logs, packet traces, and launcher repair backups are excluded by `.gitignore`.

## Testing and development

Run the existing Python tests from the project root:

```powershell
.\venv\Scripts\python.exe -m unittest discover -s tests -v
```

JavaScript syntax check:

```powershell
node --check static/js/main.js
node --check static/js/login.js
```

`npm test` is not configured as a test runner. Python tests cover authentication, route and Socket.IO protections, screen-stream access, repeat-key behavior, and front-end wiring. Android build and physical-device acceptance are separate from these tests.

For local development, edit the Flask templates/static assets and restart the server deliberately. Do not expose debug mode or a development server to the public Internet.

## Limitations and roadmap

- Windows is the supported host platform; macOS/Linux input/audio support is not implemented.
- The app is intended for one host desktop session and a trusted LAN; discovery, multi-monitor selection, TLS setup, and Internet relay are not built in.
- PWA installation over LAN HTTP and the native Android APK have not been validated across devices.
- Volume control depends on the installed Windows audio endpoint and PyCaw compatibility.
- Future work could include safer network discovery, a tested HTTPS deployment path, and expanded device testing.

## License and contributions

Digital Tie is provided under the MIT License; see [license](license). Contributions should include focused tests for behavior changes and avoid committing local credentials, logs, virtual environments, APKs, or machine-specific configuration. For security concerns, report them privately to the repository owner rather than posting credentials or exploit details in a public issue.
