document.addEventListener('DOMContentLoaded', () => {
    // --- State & Constants ---
    let laptopIp = localStorage.getItem('laptop_ip') || '192.168.29.30';
    let laptopPort = localStorage.getItem('laptop_port') || '5000';
    let laptopMac = localStorage.getItem('laptop_mac') || '';
    let isServerOnline = false;
    let checkInterval = null;

    // --- DOM Elements ---
    const wallpaperContainer = document.getElementById('wallpaper-container');
    const settingsTrigger = document.getElementById('settings-trigger');
    const settingsPanel = document.getElementById('settings-panel');
    const settingsClose = document.getElementById('settings-close');
    
    const inputIp = document.getElementById('input-ip');
    const inputPort = document.getElementById('input-port');
    const inputMac = document.getElementById('input-mac');
    const inputWallpaper = document.getElementById('input-wallpaper');
    const btnResetWallpaper = document.getElementById('btn-reset-wallpaper');
    const btnSaveSettings = document.getElementById('btn-save-settings');
    
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    const btnConnect = document.getElementById('btn-connect');
    const btnWake = document.getElementById('btn-wake');
    const toast = document.getElementById('toast');

    // --- Load Saved Settings & Wallpaper ---
    function initialize() {
        inputIp.value = laptopIp;
        inputPort.value = laptopPort;
        inputMac.value = laptopMac;
        
        applySavedWallpaper();
        testConnection();
        
        // Poll connection status every 5 seconds
        checkInterval = setInterval(testConnection, 5000);
    }

    function applySavedWallpaper() {
        const savedWallpaper = localStorage.getItem('custom_wallpaper');
        if (savedWallpaper) {
            wallpaperContainer.style.backgroundImage = `url(${savedWallpaper})`;
            btnResetWallpaper.style.display = 'block';
        } else {
            wallpaperContainer.style.backgroundImage = "url('nz_landscape.jpg')";
            btnResetWallpaper.style.display = 'none';
        }
    }

    // --- Show Toast Notification ---
    function showToast(message, duration = 3000) {
        toast.textContent = message;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, duration);
    }

    // --- Test Connection to Laptop Flask Server ---
    async function testConnection() {
        const url = `http://${laptopIp}:${laptopPort}/api/status`;
        
        // Set short timeout of 2 seconds for server check
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        
        try {
            statusDot.className = 'dot checking';
            statusText.textContent = 'Checking server connection...';
            
            // Check if server is online. We do a simple fetch check.
            // Note: Since this is loaded locally as file://, it is cross-origin,
            // but the Flask server allows CORS allowed origins "*", so it works!
            const response = await fetch(url, { 
                method: 'GET',
                signal: controller.signal,
                mode: 'cors'
            });
            
            clearTimeout(timeoutId);
            
            if (response.ok || response.status === 401) {
                // Status 200 (ok) or 401 (unauthorized pin required, meaning server is online!)
                isServerOnline = true;
                statusDot.className = 'dot online';
                statusText.textContent = 'Laptop Online & Connected';
                btnConnect.classList.remove('btn-secondary');
                btnConnect.classList.add('btn-primary');
            } else {
                throw new Error('Connection failed');
            }
        } catch (e) {
            clearTimeout(timeoutId);
            isServerOnline = false;
            statusDot.className = 'dot offline';
            statusText.textContent = 'Laptop Offline (Asleep or Disconnected)';
            btnConnect.classList.remove('btn-primary');
            btnConnect.classList.add('btn-secondary');
        }
    }

    // --- Actions ---
    
    // Connect WebView to server
    btnConnect.addEventListener('click', () => {
        if (!isServerOnline) {
            showToast('Laptop server is currently offline. Trying to connect anyway...');
        }
        
        // Navigate WebView to Laptop URL
        const targetUrl = `http://${laptopIp}:${laptopPort}/`;
        
        // If running inside Android WebView, load URL
        window.location.href = targetUrl;
    });

    // Send Wake-on-LAN magic packet
    btnWake.addEventListener('click', () => {
        if (!laptopMac) {
            showToast('Please set your laptop MAC Address in Settings first.');
            openSettings();
            return;
        }

        showToast('Sending Wake-on-LAN magic packet...');
        
        // Check if running inside Android and interface is registered
        if (window.AndroidInterface && typeof window.AndroidInterface.wakeLaptop === 'function') {
            try {
                // Send WoL via Java Native Interface
                window.AndroidInterface.wakeLaptop(laptopMac, laptopIp);
                showToast('Wake signal sent! Laptop waking up...');
            } catch (err) {
                console.error("Native WoL error:", err);
                showToast('Failed to trigger native Wake-on-LAN: ' + err.message);
            }
        } else {
            showToast('Waking simulated (Native Android bridge missing in browser)');
        }

        // Poll connection status rapidly after sending wake packet (every 2s for 16s)
        let attempts = 0;
        const quickPoll = setInterval(async () => {
            await testConnection();
            attempts++;
            if (isServerOnline) {
                clearInterval(quickPoll);
                showToast('Laptop woke up successfully!');
            } else if (attempts >= 8) {
                clearInterval(quickPoll);
                showToast('Laptop did not wake up. Check network or WoL BIOS settings.');
            }
        }, 2000);
    });

    // --- Settings Panel Controls ---
    function openSettings() {
        settingsPanel.classList.add('open');
    }
    
    function closeSettings() {
        settingsPanel.classList.remove('open');
    }

    settingsTrigger.addEventListener('click', openSettings);
    settingsClose.addEventListener('click', closeSettings);

    // Reset custom wallpaper
    btnResetWallpaper.addEventListener('click', () => {
        localStorage.removeItem('custom_wallpaper');
        applySavedWallpaper();
        showToast('Wallpaper reset to default.');
    });

    // Save Settings
    btnSaveSettings.addEventListener('click', () => {
        const ip = inputIp.value.trim();
        const port = inputPort.value.trim();
        const mac = inputMac.value.trim().toUpperCase().replace(/[-]/g, ':'); // Format MAC

        if (!ip) {
            showToast('Please enter an IP Address.');
            return;
        }
        if (!port) {
            showToast('Please enter a Port.');
            return;
        }

        // Validate MAC format if provided
        if (mac && !/^([0-9A-F]{2}[:-]){5}([0-9A-F]{2})$/.test(mac) && !/^[0-9A-F]{12}$/.test(mac)) {
            showToast('Invalid MAC Address format. Use AA:BB:CC:DD:EE:FF.');
            return;
        }

        // Save connection values
        laptopIp = ip;
        laptopPort = port;
        laptopMac = mac;
        
        localStorage.setItem('laptop_ip', laptopIp);
        localStorage.setItem('laptop_port', laptopPort);
        localStorage.setItem('laptop_mac', laptopMac);

        // Save Wallpaper if selected
        const file = inputWallpaper.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const dataUrl = e.target.result;
                try {
                    localStorage.setItem('custom_wallpaper', dataUrl);
                    applySavedWallpaper();
                    showToast('Settings & Wallpaper Saved successfully!');
                } catch (quotaError) {
                    showToast('Wallpaper image is too large! Try a smaller image.');
                }
            };
            reader.readAsDataURL(file);
        } else {
            showToast('Settings saved successfully!');
        }

        closeSettings();
        testConnection();
    });

    // Initialise app
    initialize();
});
