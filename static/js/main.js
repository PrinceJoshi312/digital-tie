document.addEventListener('DOMContentLoaded', () => {
    // --- State Variables ---
    let socketConnected = false;
    let volumeThrottling = false;
    let authPin = localStorage.getItem('auth_pin') || '';
    let socket = null;
    
    // --- DOM Elements ---
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    const footerStatusLabel = document.getElementById('footer-status-label');
    
    // PIN Authentication DOM
    const pinOverlay = document.getElementById('pin-overlay');
    const pinDigitInput = document.getElementById('pin-digit-input');
    const pinError = document.getElementById('pin-error');
    const btnSubmitPin = document.getElementById('btn-submit-pin');
    
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');
    
    const volumeSlider = document.getElementById('volume-slider');
    const volumeVal = document.getElementById('volume-val');
    const btnVolDown = document.getElementById('btn-vol-down');
    const btnVolUp = document.getElementById('btn-vol-up');
    const btnMute = document.getElementById('btn-mute');
    
    const btnMediaPrev = document.getElementById('btn-media-prev');
    const btnMediaPlay = document.getElementById('btn-media-play');
    const btnMediaNext = document.getElementById('btn-media-next');
    
    const browserUrlInput = document.getElementById('browser-url-input');
    const btnBrowserOpen = document.getElementById('btn-browser-open');
    const quickLinkBtns = document.querySelectorAll('.quick-link-btn');
    const browserControlBtns = document.querySelectorAll('.control-btn');
    
    const trackpadArea = document.getElementById('trackpad-area');
    const screenStreamImg = document.getElementById('screen-stream-img');
    const screenPlaceholder = document.getElementById('screen-placeholder');
    const opacityButtons = document.querySelectorAll('.opacity-btn');
    
    const btnMouseLeft = document.getElementById('btn-mouse-left');
    const btnMouseRight = document.getElementById('btn-mouse-right');
    const scrollStrip = document.getElementById('scroll-strip');
    const scrollIndicator = scrollStrip.querySelector('.scroll-indicator');
    
    const keyboardTextInput = document.getElementById('keyboard-text-input');
    const btnSendText = document.getElementById('btn-send-text');
    const shortcutBtns = document.querySelectorAll('.shortcut-btn');

    // --- Tab Navigation Logic ---
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');
            
            // Toggle buttons
            tabButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            // Toggle panes
            tabPanes.forEach(pane => {
                if (pane.id === targetTab) {
                    pane.classList.add('active');
                } else {
                    pane.classList.remove('active');
                }
            });

            // Start/Stop screen streaming dynamically to save server CPU/battery
            if (targetTab === 'tab-trackpad' && authPin) {
                const activeOpacityBtn = document.querySelector('.opacity-btn.active');
                const currentOpacity = activeOpacityBtn ? parseFloat(activeOpacityBtn.getAttribute('data-opacity')) : 0.3;
                if (currentOpacity > 0) {
                    screenStreamImg.src = `/api/screen_stream?pin=${authPin}`;
                    if (screenPlaceholder) screenPlaceholder.style.display = 'none';
                    screenStreamImg.style.display = 'block';
                } else {
                    screenStreamImg.src = '';
                    if (screenPlaceholder) screenPlaceholder.style.display = 'flex';
                    screenStreamImg.style.display = 'none';
                }
            } else {
                screenStreamImg.src = ''; // Instantly closes connection to save bandwidth/CPU
                if (screenPlaceholder) screenPlaceholder.style.display = 'flex';
                screenStreamImg.style.display = 'none';
            }
        });
    });

    // --- Screen Share Opacity Toggles ---
    opacityButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            opacityButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const opacity = parseFloat(btn.getAttribute('data-opacity'));
            screenStreamImg.style.opacity = opacity;
            
            if (opacity === 0) {
                screenStreamImg.src = ''; // Disconnect stream to save CPU
                if (screenPlaceholder) screenPlaceholder.style.display = 'flex';
                screenStreamImg.style.display = 'none';
            } else if (authPin) {
                if (screenPlaceholder) screenPlaceholder.style.display = 'none';
                screenStreamImg.style.display = 'block';
                // Connect stream if it was disconnected
                if (!screenStreamImg.src || screenStreamImg.src === window.location.href || screenStreamImg.src.includes('about:blank')) {
                    screenStreamImg.src = `/api/screen_stream?pin=${authPin}`;
                }
            }
        });
    });

    function startStreamIfTrackpadActive() {
        const activeTabBtn = document.querySelector('.tab-btn.active');
        if (activeTabBtn && activeTabBtn.getAttribute('data-tab') === 'tab-trackpad' && authPin) {
            const activeOpacityBtn = document.querySelector('.opacity-btn.active');
            const currentOpacity = activeOpacityBtn ? parseFloat(activeOpacityBtn.getAttribute('data-opacity')) : 0.3;
            if (currentOpacity > 0) {
                screenStreamImg.src = `/api/screen_stream?pin=${authPin}`;
                if (screenPlaceholder) screenPlaceholder.style.display = 'none';
                screenStreamImg.style.display = 'block';
            } else {
                screenStreamImg.src = '';
                if (screenPlaceholder) screenPlaceholder.style.display = 'flex';
                screenStreamImg.style.display = 'none';
            }
        } else {
            screenStreamImg.src = '';
            if (screenPlaceholder) screenPlaceholder.style.display = 'flex';
            screenStreamImg.style.display = 'none';
        }
    }

    // --- Authentication Flow ---
    async function checkAuth(pin) {
        if (!pin) return false;
        try {
            const response = await fetch('/api/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pin: pin })
            });
            return response.status === 200;
        } catch (e) {
            console.error("Auth check failed:", e);
            return false;
        }
    }

    async function initApp() {
        if (authPin) {
            const isValid = await checkAuth(authPin);
            if (isValid) {
                pinOverlay.classList.add('hidden');
                connectSocket();
                fetchStatus();
                startStreamIfTrackpadActive();
                return;
            } else {
                localStorage.removeItem('auth_pin');
                authPin = '';
            }
        }
        pinOverlay.classList.remove('hidden');
    }

    function connectSocket() {
        if (socket) return;
        
        // Pass the auth pin during connection
        socket = io({ auth: { pin: authPin } });
        
        socket.on('connect', () => {
            updateConnectionStatus(true);
            fetchStatus();
        });

        socket.on('disconnect', () => {
            updateConnectionStatus(false);
        });
        
        socket.on('connect_error', (err) => {
            console.error("Connection error:", err);
            updateConnectionStatus(false);
            if (err.message === "xhr poll error" || err.message === "Invalid PIN") {
                // If the socket connection failed because the server PIN changed or session invalid
                localStorage.removeItem('auth_pin');
                location.reload();
            }
        });
    }

    btnSubmitPin.addEventListener('click', async () => {
        const pinVal = pinDigitInput.value.trim();
        if (pinVal.length !== 4) {
            pinError.textContent = 'Please enter a 4-digit PIN.';
            return;
        }
        
        pinError.textContent = 'Verifying PIN...';
        const isValid = await checkAuth(pinVal);
        if (isValid) {
            authPin = pinVal;
            localStorage.setItem('auth_pin', authPin);
            pinOverlay.classList.add('hidden');
            connectSocket();
            startStreamIfTrackpadActive();
        } else {
            pinError.textContent = 'Invalid security PIN. Check your laptop terminal.';
            pinDigitInput.value = '';
            pinDigitInput.focus();
        }
    });

    pinDigitInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            btnSubmitPin.click();
        }
    });

    function updateConnectionStatus(connected) {
        socketConnected = connected;
        if (connected) {
            statusDot.className = 'dot online';
            statusText.textContent = 'Connected';
            footerStatusLabel.textContent = 'Online';
            footerStatusLabel.style.color = 'var(--success)';
        } else {
            statusDot.className = 'dot offline';
            statusText.textContent = 'Disconnected';
            footerStatusLabel.textContent = 'Offline';
            footerStatusLabel.style.color = 'var(--danger)';
        }
    }

    // --- API Request Helper ---
    async function apiRequest(endpoint, data = {}) {
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': authPin
                },
                body: JSON.stringify(data)
            });
            
            if (response.status === 401) {
                // Security PIN has expired or is invalid
                localStorage.removeItem('auth_pin');
                location.reload();
                return null;
            }
            
            const result = await response.json();
            return result;
        } catch (error) {
            console.error(`API Request Failed to ${endpoint}:`, error);
            return null;
        }
    }

    // Fetch initial status from server
    async function fetchStatus() {
        if (!authPin) return;
        try {
            const response = await fetch('/api/status', {
                headers: { 'Authorization': authPin }
            });
            
            if (response.status === 401) {
                localStorage.removeItem('auth_pin');
                location.reload();
                return;
            }
            
            const data = await response.json();
            if (data && data.status === 'online') {
                updateVolumeUI(data.volume, data.muted);
            }
        } catch (error) {
            console.error("Error fetching system status:", error);
        }
    }

    // --- Volume Controls ---
    function updateVolumeUI(volume, muted) {
        volumeSlider.value = volume;
        volumeVal.textContent = `${volume}%`;
        
        if (muted) {
            btnMute.innerHTML = '<i class="fa-solid fa-volume-high"></i> Unmute System';
            btnMute.className = 'btn btn-primary btn-full';
            volumeVal.classList.add('muted-badge');
        } else {
            btnMute.innerHTML = '<i class="fa-solid fa-volume-xmark"></i> Mute System';
            btnMute.className = 'btn btn-secondary btn-full';
            volumeVal.classList.remove('muted-badge');
        }
    }

    // Handle slider change (throttled to avoid clogging API)
    volumeSlider.addEventListener('input', () => {
        volumeVal.textContent = `${volumeSlider.value}%`;
        
        if (!volumeThrottling) {
            volumeThrottling = true;
            setTimeout(async () => {
                const res = await apiRequest('/api/volume', {
                    action: 'set',
                    value: volumeSlider.value
                });
                if (res && res.success) {
                    updateVolumeUI(res.volume, res.muted);
                }
                volumeThrottling = false;
            }, 100);
        }
    });

    btnVolDown.addEventListener('click', async () => {
        const val = Math.max(0, parseInt(volumeSlider.value) - 5);
        const res = await apiRequest('/api/volume', { action: 'set', value: val });
        if (res && res.success) updateVolumeUI(res.volume, res.muted);
    });

    btnVolUp.addEventListener('click', async () => {
        const val = Math.min(100, parseInt(volumeSlider.value) + 5);
        const res = await apiRequest('/api/volume', { action: 'set', value: val });
        if (res && res.success) updateVolumeUI(res.volume, res.muted);
    });

    btnMute.addEventListener('click', async () => {
        const res = await apiRequest('/api/volume', { action: 'toggle_mute' });
        if (res && res.success) {
            updateVolumeUI(res.volume, res.muted);
        }
    });

    // --- Media Play/Pause/Prev/Next ---
    btnMediaPlay.addEventListener('click', () => {
        apiRequest('/api/media', { action: 'play_pause' });
        const icon = btnMediaPlay.querySelector('i');
        if (icon.classList.contains('fa-play')) {
            icon.className = 'fa-solid fa-pause';
        } else {
            icon.className = 'fa-solid fa-play';
        }
    });

    btnMediaPrev.addEventListener('click', () => apiRequest('/api/media', { action: 'prev' }));
    btnMediaNext.addEventListener('click', () => apiRequest('/api/media', { action: 'next' }));

    // --- Browser Controls ---
    btnBrowserOpen.addEventListener('click', () => {
        const url = browserUrlInput.value.trim();
        apiRequest('/api/browser', { action: 'open', url: url });
        browserUrlInput.value = '';
    });

    browserUrlInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const url = browserUrlInput.value.trim();
            apiRequest('/api/browser', { action: 'open', url: url });
            browserUrlInput.value = '';
            browserUrlInput.blur();
        }
    });

    quickLinkBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const url = btn.getAttribute('data-url');
            apiRequest('/api/browser', { action: 'open', url: url });
        });
    });

    browserControlBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const action = btn.getAttribute('data-action');
            apiRequest('/api/browser', { action: action });
        });
    });

    // --- Trackpad (Mouse Emulation) Logic ---
    let lastX = 0;
    let lastY = 0;
    let isDragging = false;
    let hasMoved = false;
    let tapStartTime = 0;
    let lastTapTime = 0;
    const doubleTapDelay = 300;
    let tapTimeout = null;
    const mouseSensitivity = 1.3;

    trackpadArea.addEventListener('touchstart', (e) => {
        const touch = e.touches[0];
        lastX = touch.clientX;
        lastY = touch.clientY;
        isDragging = true;
        hasMoved = false;
        tapStartTime = Date.now();
        
        createTouchPointer(touch.clientX - trackpadArea.getBoundingClientRect().left, 
                           touch.clientY - trackpadArea.getBoundingClientRect().top);
    });

    trackpadArea.addEventListener('touchmove', (e) => {
        if (!isDragging) return;
        e.preventDefault();

        const touch = e.touches[0];
        const dx = touch.clientX - lastX;
        const dy = touch.clientY - lastY;
        
        if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
            hasMoved = true;
        }

        if (socketConnected && socket) {
            socket.emit('mouse_move', { dx: dx, dy: dy, sensitivity: mouseSensitivity });
        }

        lastX = touch.clientX;
        lastY = touch.clientY;
    });

    trackpadArea.addEventListener('touchend', (e) => {
        isDragging = false;
        const tapDuration = Date.now() - tapStartTime;
        
        if (!hasMoved && tapDuration < 200) {
            const now = Date.now();
            if (now - lastTapTime < doubleTapDelay) {
                clearTimeout(tapTimeout);
                if (socketConnected && socket) {
                    socket.emit('mouse_click', { button: 'double' });
                }
                lastTapTime = 0;
            } else {
                lastTapTime = now;
                tapTimeout = setTimeout(() => {
                    if (socketConnected && socket) {
                        socket.emit('mouse_click', { button: 'left' });
                    }
                }, doubleTapDelay);
            }
        }
    });

    btnMouseLeft.addEventListener('click', () => {
        if (socketConnected && socket) socket.emit('mouse_click', { button: 'left' });
    });

    btnMouseRight.addEventListener('click', () => {
        if (socketConnected && socket) socket.emit('mouse_click', { button: 'right' });
    });

    // Scroll Strip Logic
    let lastScrollY = 0;
    scrollStrip.addEventListener('touchstart', (e) => {
        const touch = e.touches[0];
        lastScrollY = touch.clientY;
        scrollIndicator.style.opacity = '1';
        positionScrollIndicator(touch);
    });

    scrollStrip.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        const dy = touch.clientY - lastScrollY;
        
        positionScrollIndicator(touch);
        
        const scrollAmount = -dy * 1.5;
        
        if (socketConnected && socket && Math.abs(scrollAmount) > 0.5) {
            socket.emit('mouse_scroll', { dy: scrollAmount });
        }
        
        lastScrollY = touch.clientY;
    });

    scrollStrip.addEventListener('touchend', () => {
        scrollIndicator.style.opacity = '0';
    });

    function positionScrollIndicator(touch) {
        const rect = scrollStrip.getBoundingClientRect();
        let relativeY = touch.clientY - rect.top;
        relativeY = Math.max(0, Math.min(relativeY, rect.height - 6));
        scrollIndicator.style.top = `${relativeY}px`;
    }

    function createTouchPointer(x, y) {
        const ptr = document.createElement('div');
        ptr.className = 'touch-pointer';
        ptr.style.left = `${x}px`;
        ptr.style.top = `${y}px`;
        trackpadArea.appendChild(ptr);
        
        setTimeout(() => ptr.remove(), 300);
    }

    // --- Remote Typing and Keyboard Input ---
    btnSendText.addEventListener('click', () => {
        const text = keyboardTextInput.value;
        if (text && socketConnected && socket) {
            socket.emit('text_input', { text: text });
            keyboardTextInput.value = '';
            keyboardTextInput.blur();
        }
    });

    shortcutBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const keyAttr = btn.getAttribute('data-key');
            const modAttr = btn.getAttribute('data-mod');
            
            let key = '';
            let modifiers = [];
            
            if (keyAttr === 'space') key = 'space';
            else if (keyAttr === 'enter') key = 'enter';
            else if (keyAttr === 'escape') key = 'esc';
            else if (keyAttr === 'backspace') key = 'backspace';
            else key = keyAttr;
            
            if (modAttr) {
                if (modAttr === 'win') modifiers.push('win');
                else if (modAttr === 'alt') modifiers.push('alt');
                else if (modAttr === 'ctrl') modifiers.push('ctrl');
                else if (modAttr === 'shift') modifiers.push('shift');
            }
            
            if (socketConnected && socket && key) {
                socket.emit('key_press', { key: key, modifiers: modifiers });
            }
        });
    });

    // Run Auth Initialization
    initApp();
});

// --- Register Service Worker for PWA ---
if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
        try {
            const registration = await navigator.serviceWorker.register('/sw.js');
            console.log('[PWA] Service Worker registered:', registration.scope);
        } catch (err) {
            console.error('[PWA] Service Worker registration failed:', err);
        }
    });
}