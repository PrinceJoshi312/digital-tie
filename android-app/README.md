# Digital Tie Android Companion App 📱

This directory contains the fully configured source code for the **Digital Tie Android Companion App**. It acts as a wrapper around the remote control system, enabling two critical features that cannot be achieved via a standard web browser:

1. **Wake-on-LAN (WoL)**: Sends raw UDP broadcast packets to wake up your sleeping laptop from your phone.
2. **Offline Interface**: Runs locally on your phone so that you can open it, check server status, customize settings/wallpaper, and trigger a wake-up signal even when the laptop web server is down or sleeping.

---

## 🚀 Features

*   **Icelandic Serene Portal**: A gorgeous glassmorphic entrance portal overlaid on a beautiful default wallpaper of a New Zealand landscape (Mount Cook).
*   **Custom Wallpaper**: Change the app background by choosing any image from your phone's gallery (saved locally in browser storage!).
*   **Auto Status Check**: Automatically pings your laptop backend to check if the server is offline or online.
*   **Auto Connection**: Tap "Connect to Remote" to instantly load the full remote dashboard once the laptop is awake.
*   **Failsafe Redirection**: If the laptop is put to sleep or the connection drops during operation, the app automatically handles the network error and redirects back to the portal screen.
*   **Back Button Support**: Standard phone back button support to navigate pages or return to the landing portal.

---

## 🛠️ Connection Setup

When you first launch the app, tap the **Gear Icon** in the top-right corner to open the Settings panel:
1.  **Laptop IP**: Enter the IP address shown on your laptop console (e.g., `192.168.29.30`).
2.  **Server Port**: Default is `5000`.
3.  **MAC Address**: Enter your laptop's MAC Address (physical network address) to enable Wake-on-LAN.
    *   *To find your MAC Address on Windows:* Open Command Prompt and type `getmac` or `ipconfig /all`. Look for the "Physical Address" of your Wi-Fi card (formatted like `AA-BB-CC-DD-EE-FF`).
4.  **Save Settings**: Once saved, the app will start monitoring the connection and is ready to wake/connect.

---

## 📦 How to Build the APK

Since Java and Gradle are required to compile Android apps, follow these simple steps to build the APK file using your computer:

### Method A: Build via Android Studio (Recommended)
1.  Download and install [Android Studio](https://developer.android.com/studio).
2.  Open Android Studio, select **Open**, and navigate to this folder: `C:\Digital_Tie\android-app`.
3.  Let the project load and sync (Android Studio will automatically download the required Android SDK and Gradle versions in the background).
4.  To compile the APK:
    *   Click **Build** in the top menu bar.
    *   Select **Build Bundle(s) / APK(s)** -> **Build APK(s)**.
5.  Once the build completes, a popup in the bottom right corner will show. Click **locate** to find the `app-debug.apk` file.
6.  Transfer this APK to your phone (via USB, email, Google Drive, or WhatsApp) and tap the file to install it!

### Method B: Build using online cloud builders
If you do not want to install Android Studio, you can push this project directory to a private GitHub repository and use a free service like **Expo** or **GitHub Actions** (we have prepared the project with standard Gradle files so any Android workflow can build it with one click!).
