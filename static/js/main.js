document.addEventListener('DOMContentLoaded', () => {
    // TEMPORARY V1 KEY-HOLD DIAGNOSTICS: memory-only, with phone-visible export.
    const keyHoldTraceLines = [];
    const keyHoldTraceLimit = 1500;
    const keyHoldTraceToggle = document.createElement('button');
    keyHoldTraceToggle.type = 'button';
    keyHoldTraceToggle.textContent = 'Key trace';
    keyHoldTraceToggle.setAttribute('aria-expanded', 'false');
    keyHoldTraceToggle.setAttribute('aria-controls', 'key-hold-trace-panel');
    Object.assign(keyHoldTraceToggle.style, {
        position: 'fixed', right: '10px', bottom: '78px', zIndex: '30002',
        padding: '8px 11px', border: '1px solid #d88947', borderRadius: '8px',
        color: '#fff', background: '#35271f', font: '600 13px system-ui',
        boxShadow: '0 2px 10px rgba(0,0,0,.25)'
    });
    const keyHoldTracePanel = document.createElement('section');
    keyHoldTracePanel.id = 'key-hold-trace-panel';
    keyHoldTracePanel.setAttribute('aria-label', 'Temporary keyboard diagnostics');
    Object.assign(keyHoldTracePanel.style, {
        display: 'none', position: 'fixed', right: '10px', bottom: '122px', zIndex: '30001',
        width: 'min(92vw, 680px)', height: 'min(42vh, 360px)', boxSizing: 'border-box',
        padding: '10px', border: '1px solid #d88947', borderRadius: '10px',
        color: '#eff5fa', background: 'rgba(14, 22, 34, .97)',
        boxShadow: '0 8px 28px rgba(0,0,0,.4)', font: '12px system-ui'
    });
    const keyHoldTraceToolbar = document.createElement('div');
    Object.assign(keyHoldTraceToolbar.style, { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' });
    const keyHoldTraceTitle = document.createElement('strong');
    keyHoldTraceTitle.textContent = 'Temporary key-hold trace';
    const keyHoldTraceDownload = document.createElement('button');
    keyHoldTraceDownload.type = 'button';
    keyHoldTraceDownload.textContent = 'Download';
    const keyHoldTraceClose = document.createElement('button');
    keyHoldTraceClose.type = 'button';
    keyHoldTraceClose.textContent = 'Close';
    for (const button of [keyHoldTraceDownload, keyHoldTraceClose]) {
        Object.assign(button.style, {
            marginLeft: button === keyHoldTraceDownload ? 'auto' : '0', padding: '5px 8px',
            border: '1px solid #708397', borderRadius: '6px', color: '#eff5fa', background: '#27394c',
            font: '600 12px system-ui'
        });
    }
    const keyHoldTraceOutput = document.createElement('pre');
    Object.assign(keyHoldTraceOutput.style, {
        height: 'calc(100% - 38px)', margin: '0', overflow: 'auto', whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere', color: '#e9f1f8', font: '11px/1.4 ui-monospace, monospace'
    });
    keyHoldTraceToolbar.append(keyHoldTraceTitle, keyHoldTraceDownload, keyHoldTraceClose);
    keyHoldTracePanel.append(keyHoldTraceToolbar, keyHoldTraceOutput);
    document.body.append(keyHoldTraceToggle, keyHoldTracePanel);
    function renderKeyHoldTrace() {
        keyHoldTraceOutput.textContent = keyHoldTraceLines.join('\n');
        keyHoldTraceOutput.scrollTop = keyHoldTraceOutput.scrollHeight;
        keyHoldTraceToggle.textContent = `Key trace (${keyHoldTraceLines.length})`;
    }
    function traceKeyHold(stage, details = {}) {
        const line = `${performance.now().toFixed(1)}ms ${stage}${Object.keys(details).length ? ` ${JSON.stringify(details)}` : ''}`;
        keyHoldTraceLines.push(line);
        if (keyHoldTraceLines.length > keyHoldTraceLimit) keyHoldTraceLines.shift();
        console.info('[TEMP key-hold trace]', line);
        if (keyHoldTracePanel.style.display !== 'none') renderKeyHoldTrace();
    }
    keyHoldTraceToggle.addEventListener('click', () => {
        const open = keyHoldTracePanel.style.display === 'none';
        keyHoldTracePanel.style.display = open ? 'block' : 'none';
        keyHoldTraceToggle.setAttribute('aria-expanded', String(open));
        if (open) renderKeyHoldTrace();
    });
    keyHoldTraceClose.addEventListener('click', () => {
        keyHoldTracePanel.style.display = 'none';
        keyHoldTraceToggle.setAttribute('aria-expanded', 'false');
    });
    keyHoldTraceDownload.addEventListener('click', () => {
        const blob = new Blob([keyHoldTraceLines.join('\n')], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `digital-tie-key-hold-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
        link.click();
        URL.revokeObjectURL(url);
    });

    // TEMPORARY V1 NUMPAD DIAGNOSTICS — remove this block after the phone trace.
    // Records are kept in memory and can be exported from remote DevTools with:
    // copy(window.__DT_V1_NUMPAD_DIAGNOSTICS__.export())
    const numpadDiagnostics = [];
    const numpadDiagnosticLimit = 4000;
    function diagnosticElementName(element) {
        if (!(element instanceof Element)) return String(element || '');
        const classes = typeof element.className === 'string'
            ? element.className.trim().replace(/\s+/g, '.')
            : '';
        return `${element.id ? `#${element.id}` : element.tagName.toLowerCase()}${classes ? `.${classes}` : ''}`;
    }
    function diagnosticSnapshot(pointerIdOverride = undefined) {
        const sheet = document.getElementById('sheet-numpad');
        const pointerId = pointerIdOverride !== undefined
            ? pointerIdOverride
            : (numpadPointerGesture && numpadPointerGesture.pointerId);
        let hasPointerCapture = null;
        if (sheet && pointerId !== null && pointerId !== undefined && sheet.hasPointerCapture) {
            try { hasPointerCapture = sheet.hasPointerCapture(pointerId); } catch (_) { /* Pointer may already be inactive. */ }
        }
        const activePane = document.querySelector('.view-pane.active');
        return {
            numpad: sheet ? {
                open: sheet.classList.contains('is-open'),
                closing: sheet.classList.contains('is-closing'),
                hidden: sheet.getAttribute('aria-hidden') === 'true',
                inert: Boolean(sheet.inert),
                pointerEvents: getComputedStyle(sheet).pointerEvents
            } : null,
            activePane: activePane ? activePane.id : (document.body.dataset.view || null),
            pointerCapture: { pointerId, active: hasPointerCapture }
        };
    }
    function logNumpadDiagnostic(type, event = null, details = {}) {
        const target = event && event.target;
        const currentTarget = event && event.currentTarget;
        const hasCoordinates = event && Number.isFinite(event.clientX) && Number.isFinite(event.clientY);
        let hitTarget = null;
        if (hasCoordinates) {
            const hit = document.elementFromPoint(event.clientX, event.clientY);
            hitTarget = diagnosticElementName(hit);
        }
        const pointerId = event && Number.isFinite(event.pointerId) ? event.pointerId : null;
        const snapshot = diagnosticSnapshot(pointerId === null ? undefined : pointerId);
        const record = {
            timestamp: performance.now(),
            type,
            pointerId,
            pointerType: event && event.pointerType || null,
            target: diagnosticElementName(target),
            currentTarget: diagnosticElementName(currentTarget),
            detail: event && event.type === 'click' ? event.detail : null,
            defaultPrevented: event ? event.defaultPrevented : null,
            cancelable: event ? event.cancelable : null,
            coordinates: hasCoordinates ? { x: event.clientX, y: event.clientY } : null,
            elementFromPoint: hitTarget,
            ...snapshot,
            stateBeforeDispatch: snapshot,
            ...details
        };
        numpadDiagnostics.push(record);
        if (numpadDiagnostics.length > numpadDiagnosticLimit) numpadDiagnostics.shift();
        // Capture-phase logging is passive. Fill post-dispatch values without
        // preventing, stopping, focusing, or otherwise changing the event.
        if (event) queueMicrotask(() => {
            record.defaultPreventedAfterDispatch = event.defaultPrevented;
            record.stateAfterDispatch = diagnosticSnapshot(pointerId === null ? undefined : pointerId);
        });
        return record;
    }
    window.__DT_V1_NUMPAD_DIAGNOSTICS__ = {
        clear() { numpadDiagnostics.length = 0; },
        export() { return JSON.stringify(numpadDiagnostics, null, 2); },
        records: numpadDiagnostics
    };
    // END TEMPORARY V1 NUMPAD DIAGNOSTICS.

    // --- State Variables ---
    let socketConnected = false;
    let volumeThrottling = false;
    let socket = null;
    
    // --- DOM Elements ---
    const statusDot = document.getElementById('status-dot');
    const statusIndicator = document.getElementById('status-indicator');
    const footerStatusLabel = document.getElementById('footer-status-label');
    
    const themeSelect = document.getElementById('theme-select');

    // Theme preference is presentation-only; authentication remains server-side.
    const themePreferenceKey = 'digital-tie-theme';
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    function applyTheme(mode) {
        const resolved = mode === 'system' ? (systemTheme.matches ? 'dark' : 'light') : mode;
        document.documentElement.dataset.theme = resolved;
        if (themeSelect) themeSelect.value = mode;
    }
    let savedTheme = 'system';
    try {
        const storedTheme = localStorage.getItem(themePreferenceKey);
        if (['system', 'light', 'dark'].includes(storedTheme)) savedTheme = storedTheme;
    } catch (_) { /* Continue with the system preference when storage is unavailable. */ }
    applyTheme(savedTheme);
    themeSelect.addEventListener('change', () => {
        savedTheme = themeSelect.value;
        try { localStorage.setItem(themePreferenceKey, savedTheme); } catch (_) { /* Theme still applies for this page. */ }
        applyTheme(savedTheme);
    });
    const onSystemThemeChange = () => { if (savedTheme === 'system') applyTheme('system'); };
    if (systemTheme.addEventListener) systemTheme.addEventListener('change', onSystemThemeChange);
    else if (systemTheme.addListener) systemTheme.addListener(onSystemThemeChange);
    
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabPanes = document.querySelectorAll('.view-pane');
    const bottomNavigation = document.querySelector('.bottom-navigation');
    const remoteMain = document.querySelector('.remote-main');
    const changePasswordForm = document.getElementById('change-password-form');
    const changePasswordMessage = document.getElementById('change-password-message');
    const changePasswordButton = document.getElementById('btn-change-password');
    const mouseSensitivityInput = document.getElementById('mouse-sensitivity');
    const mouseSensitivityValue = document.getElementById('mouse-sensitivity-value');
    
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
    const screenStage = document.getElementById('screen-stage');
    const opacityButtons = document.querySelectorAll('.opacity-btn');
    const controlSheets = document.querySelectorAll('.control-sheet');
    // The current template includes this backdrop before the sheets. Restore it
    // if an older cached dashboard document is still paired with this script.
    let sheetBackdrop = document.getElementById('sheet-backdrop');
    if (!sheetBackdrop) {
        sheetBackdrop = document.createElement('div');
        sheetBackdrop.id = 'sheet-backdrop';
        sheetBackdrop.className = 'sheet-backdrop';
        const firstControlSheet = document.querySelector('.control-sheet');
        if (firstControlSheet && firstControlSheet.parentNode) {
            firstControlSheet.parentNode.insertBefore(sheetBackdrop, firstControlSheet);
        } else {
            document.body.appendChild(sheetBackdrop);
        }
    }
    const moreConnectionState = document.getElementById('more-connection-state');
    const btnScreenFullscreen = document.getElementById('btn-screen-fullscreen');
    const btnScreenExitFullscreen = document.getElementById('btn-screen-exit-fullscreen');
    const btnScreenPopout = document.getElementById('btn-screen-popout');
    
    const btnMouseLeft = document.getElementById('btn-mouse-left');
    const btnMouseRight = document.getElementById('btn-mouse-right');
    const scrollStrip = document.getElementById('scroll-strip');
    const scrollIndicator = scrollStrip.querySelector('.scroll-indicator');
    const scrollSensitivityInput = document.getElementById('scroll-sensitivity');
    const scrollSensitivityValue = document.getElementById('scroll-sensitivity-value');
    
    const keyboardTextInput = document.getElementById('keyboard-text-input');
    const btnSendText = document.getElementById('btn-send-text');
    const shortcutBtns = document.querySelectorAll('.shortcut-btn');

    // --- Screen-first navigation and focused control sheets ---
    let returnView = 'tab-mouse';
    let sheetOpener = null;
    let numpadCloseTimer = null;
    let numpadReturnTimer = null;
    let numpadPointerGesture = null;
    let heldKeyboardPointer = null;
    let suppressedKeyboardClickButton = null;
    let suppressedKeyboardClickTimer = null;
    const keyboardHoldDelay = 150;
    const keyboardRepeatInitialDelay = 400;
    const keyboardRepeatInterval = 75;
    const controlledRepeatKeys = new Set([
        'backspace', 'space', 'enter', 'esc', 'tab', 'delete', 'insert', 'home', 'end', 'pageup', 'pagedown',
        'up', 'down', 'left', 'right',
        'num0', 'num1', 'num2', 'num3', 'num4', 'num5', 'num6', 'num7', 'num8', 'num9',
        'decimal', 'divide', 'multiply', 'subtract', 'add',
        'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12'
    ]);
    let navigationSwipe = null;
    const numpadCloseDuration = 360;
    const numpadSheet = document.getElementById('sheet-numpad');

    function getShortcutPayload(button) {
        const keyAttr = button.getAttribute('data-key');
        const modAttr = button.getAttribute('data-mod');
        const key = keyAttr === 'escape' ? 'esc' : keyAttr;
        const modifiers = [];
        if (['win', 'alt', 'ctrl', 'shift'].includes(modAttr)) modifiers.push(modAttr);
        return { key, modifiers };
    }

    function clearSuppressedKeyboardClick() {
        if (suppressedKeyboardClickTimer) {
            clearTimeout(suppressedKeyboardClickTimer);
            suppressedKeyboardClickTimer = null;
        }
        suppressedKeyboardClickButton = null;
    }

    function stopKeyboardRepeat(held) {
        if (held.repeatTimer !== null) {
            clearTimeout(held.repeatTimer);
            held.repeatTimer = null;
        }
        if (held.repeatInterval !== null) {
            clearInterval(held.repeatInterval);
            held.repeatInterval = null;
        }
    }

    function startKeyboardRepeat(held) {
        if (held.payload.modifiers.length || !controlledRepeatKeys.has(held.payload.key)) return;
        held.repeatTimer = window.setTimeout(() => {
            held.repeatTimer = null;
            const repeatWhileHeld = () => {
                if (heldKeyboardPointer !== held || !socketConnected || !socket) {
                    stopKeyboardRepeat(held);
                    return;
                }
                socket.emit('key_repeat', held.payload);
                held.repeatCount += 1;
                if (held.repeatCount === 1) {
                    traceKeyHold('first key_repeat emitted', { key: held.payload.key });
                }
            };
            repeatWhileHeld();
            if (heldKeyboardPointer === held && socketConnected && socket) {
                held.repeatInterval = window.setInterval(repeatWhileHeld, keyboardRepeatInterval);
            }
        }, keyboardRepeatInitialDelay);
        traceKeyHold('controlled repeat scheduled', {
            key: held.payload.key,
            initialDelayMs: keyboardRepeatInitialDelay,
            intervalMs: keyboardRepeatInterval
        });
    }

    function releaseHeldKeyboardKey(event = null, sendRelease = true, suppressClick = false, suppressAnyClick = false) {
        const held = heldKeyboardPointer;
        if (event && event.type && event.type.startsWith('pointer')) {
            traceKeyHold('release event', {
                type: event.type,
                pointerId: event.pointerId,
                pointerType: event.pointerType,
                held: Boolean(held),
                keyDownSent: Boolean(held && held.keyDownSent),
                captured: Boolean(held && held.button.hasPointerCapture && held.button.hasPointerCapture(held.pointerId))
            });
        }
        if (!held) return;
        if (event && event.pointerId !== undefined && event.pointerId !== held.pointerId) return;
        if (held.timer) {
            clearTimeout(held.timer);
            held.timer = null;
        }
        stopKeyboardRepeat(held);
        heldKeyboardPointer = null;
        if (held.keyDownSent) {
            if (sendRelease && socketConnected && socket) {
                socket.emit('key_up', held.payload);
                traceKeyHold('key_up emitted', { key: held.payload.key });
            }
            if (held.repeatCount) {
                traceKeyHold('controlled repeat stopped', { key: held.payload.key, repeats: held.repeatCount });
            }
            if (suppressClick || suppressAnyClick) {
                clearSuppressedKeyboardClick();
                suppressedKeyboardClickButton = held.button;
                suppressedKeyboardClickTimer = window.setTimeout(clearSuppressedKeyboardClick, 0);
            }
        } else if (suppressAnyClick) {
            clearSuppressedKeyboardClick();
            suppressedKeyboardClickButton = held.button;
            suppressedKeyboardClickTimer = window.setTimeout(clearSuppressedKeyboardClick, 0);
        }
        held.button.classList.remove('is-key-held');
        held.button.setAttribute('aria-pressed', 'false');
        if (held.button.hasPointerCapture && held.button.hasPointerCapture(held.pointerId)) {
            try { held.button.releasePointerCapture(held.pointerId); } catch (_) { /* Capture may already be released. */ }
        }
    }

    function startHeldKeyboardKey(event, button) {
        traceKeyHold('pointerdown', {
            pointerId: event.pointerId,
            pointerType: event.pointerType,
            isPrimary: event.isPrimary,
            button: event.button,
            socketConnected
        });
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0) || heldKeyboardPointer) {
            traceKeyHold('pointerdown ignored', { reason: 'non-primary, non-left mouse, or another key is held' });
            return;
        }
        const payload = getShortcutPayload(button);
        if (!payload.key) return;
        const held = {
            pointerId: event.pointerId,
            button,
            payload,
            timer: null,
            keyDownSent: false,
            repeatTimer: null,
            repeatInterval: null,
            repeatCount: 0
        };
        heldKeyboardPointer = held;
        button.setAttribute('aria-pressed', 'false');
        if (button.setPointerCapture) {
            try { button.setPointerCapture(event.pointerId); } catch (_) { /* Pointer events may still arrive on the button. */ }
        }
        traceKeyHold('hold timer started', {
            key: payload.key,
            captured: Boolean(button.hasPointerCapture && button.hasPointerCapture(event.pointerId)),
            delayMs: keyboardHoldDelay
        });
        held.timer = window.setTimeout(() => {
            held.timer = null;
            if (heldKeyboardPointer !== held || !socketConnected || !socket) {
                traceKeyHold('threshold reached; key_down not emitted', {
                    key: payload.key,
                    stillHeld: heldKeyboardPointer === held,
                    socketExists: Boolean(socket),
                    socketConnected
                });
                return;
            }
            held.keyDownSent = true;
            button.classList.add('is-key-held');
            button.setAttribute('aria-pressed', 'true');
            socket.emit('key_down', payload);
            traceKeyHold('key_down emitted', { key: payload.key, modifiers: payload.modifiers });
            startKeyboardRepeat(held);
        }, keyboardHoldDelay);
    }

    function finishNumpadClose() {
        if (numpadCloseTimer) {
            clearTimeout(numpadCloseTimer);
            numpadCloseTimer = null;
        }
        if (numpadSheet.classList.contains('is-closing')) numpadSheet.classList.remove('is-closing');
        logNumpadDiagnostic('Numpad animation cleanup completion', null, { via: 'animationend-or-fallback' });
    }

    function resetNumpadDrag(animateReturn = false) {
        if (numpadReturnTimer) {
            clearTimeout(numpadReturnTimer);
            numpadReturnTimer = null;
        }
        const wasDragging = numpadSheet.classList.contains('is-dragging');
        const activeGesture = numpadPointerGesture;
        numpadPointerGesture = null;
        if (activeGesture && numpadSheet.hasPointerCapture(activeGesture.pointerId)) {
            try { numpadSheet.releasePointerCapture(activeGesture.pointerId); }
            catch (_) { /* The browser may already have released this pointer. */ }
        }
        numpadSheet.classList.remove('is-dragging', 'is-drag-returning');
        numpadSheet.style.removeProperty('--numpad-drag-y');
        if (animateReturn && wasDragging) {
            numpadSheet.classList.add('is-drag-returning');
            numpadReturnTimer = window.setTimeout(() => {
                numpadSheet.classList.remove('is-drag-returning');
                numpadReturnTimer = null;
            }, 220);
        }
    }

    function setInert(element, inert) {
        if (!element) return;
        element.inert = inert;
        if (inert) element.setAttribute('inert', '');
        else element.removeAttribute('inert');
    }

    function setActiveView(viewId, keepNumpadActive = false) {
        const previousPane = document.querySelector('.view-pane.active');
        if (document.body.dataset.view !== viewId) releaseHeldKeyboardKey(null, true, false, true);
        logNumpadDiagnostic('pane activation start', null, {
            requestedPane: viewId,
            activePaneBefore: previousPane ? previousPane.id : (document.body.dataset.view || null)
        });
        tabPanes.forEach(pane => {
            const active = pane.id === viewId;
            pane.classList.toggle('active', active);
            pane.setAttribute('aria-hidden', String(!active));
            setInert(pane, !active);
        });
        document.body.dataset.view = viewId;
        if (!keepNumpadActive) {
            tabButtons.forEach(button => button.classList.toggle('active', button.dataset.tab === viewId));
        }
        const activePane = document.querySelector('.view-pane.active');
        logNumpadDiagnostic('pane activation complete', null, {
            requestedPane: viewId,
            activePaneBefore: previousPane ? previousPane.id : null,
            activePaneAfter: activePane ? activePane.id : (document.body.dataset.view || null)
        });
    }

    function openSheet(sheetId, fromNumpadNavigation = false, opener = null) {
        const sheet = document.getElementById(sheetId);
        if (!sheet) return;
        releaseHeldKeyboardKey(null, true, false, true);
        resetNumpadDrag(false);

        if (numpadCloseTimer) {
            clearTimeout(numpadCloseTimer);
            numpadCloseTimer = null;
            const closingNumpad = document.getElementById('sheet-numpad');
            closingNumpad.classList.remove('is-closing');
            if (sheet !== closingNumpad) {
                closingNumpad.classList.remove('is-open');
                closingNumpad.setAttribute('aria-hidden', 'true');
                setInert(closingNumpad, true);
            }
        }

        if (!document.body.classList.contains('panel-open')) {
            returnView = document.body.dataset.view || 'tab-mouse';
            const activeElement = opener || document.activeElement;
            sheetOpener = activeElement instanceof HTMLElement && activeElement !== document.body
                ? activeElement
                : null;
        }

        // Activate and focus the destination first. This moves focus out of
        // the opener before its containing pane is made hidden and inert.
        sheet.classList.add('is-open');
        setInert(sheet, false);
        sheet.setAttribute('aria-hidden', 'false');
        sheetBackdrop.classList.add('is-open');
        document.body.classList.add('panel-open');

        const initialFocus = sheet.querySelector('[data-sheet-close]') || sheet;
        if (initialFocus === sheet && !sheet.hasAttribute('tabindex')) sheet.setAttribute('tabindex', '-1');
        initialFocus.focus({ preventScroll: true });

        // A control sheet is the only active control surface while open. The
        // screen stays visible, but background controls become noninteractive.
        tabPanes.forEach(pane => {
            pane.classList.remove('active');
            pane.setAttribute('aria-hidden', 'true');
            setInert(pane, true);
        });
        setInert(screenStage, true);
        setInert(bottomNavigation, true);

        controlSheets.forEach(panel => {
            if (panel === sheet) return;
            panel.classList.remove('is-open');
            panel.setAttribute('aria-hidden', 'true');
            setInert(panel, true);
        });

        if (fromNumpadNavigation) {
            tabButtons.forEach(button => button.classList.toggle('active', button.dataset.sheetOpen === sheetId));
        }
    }

    function closeSheet(event = null) {
        logNumpadDiagnostic('closeSheet invocation', event, { sourceEvent: event ? event.type : null });
        releaseHeldKeyboardKey(null, true, false, true);
        resetNumpadDrag(false);
        const fallbackOpener = Array.from(tabButtons).find(button => button.dataset.tab === returnView);
        const focusTarget = sheetOpener && sheetOpener.isConnected ? sheetOpener : fallbackOpener;
        const numpad = document.getElementById('sheet-numpad');
        const animateNumpadClose = numpad.classList.contains('is-open')
            && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // Restore the destination before moving focus out of the modal. Only
        // after focus has left may the sheets receive aria-hidden/inert again.
        setActiveView(returnView || 'tab-mouse');
        setInert(screenStage, false);
        setInert(bottomNavigation, false);
        sheetBackdrop.classList.remove('is-open');
        document.body.classList.remove('panel-open');
        if (focusTarget && !focusTarget.closest('[inert]')) focusTarget.focus({ preventScroll: true });

        controlSheets.forEach(panel => {
            if (panel === numpad && animateNumpadClose) {
                panel.classList.remove('is-open');
                panel.classList.add('is-closing');
                panel.setAttribute('aria-hidden', 'true');
                setInert(panel, true);
                return;
            }
            panel.classList.remove('is-open');
            panel.classList.remove('is-closing');
            panel.setAttribute('aria-hidden', 'true');
            setInert(panel, true);
        });
        if (animateNumpadClose) {
            numpadCloseTimer = window.setTimeout(() => {
                finishNumpadClose();
            }, numpadCloseDuration + 100);
        }
        sheetOpener = null;
        logNumpadDiagnostic('closeSheet cleanup completion', event, { sourceEvent: event ? event.type : null });
    }

    // Apply the initial hidden/inert state after DOMContentLoaded so no
    // inactive pane or sheet can remain in keyboard navigation.
    controlSheets.forEach(panel => {
        panel.classList.remove('is-open');
        panel.setAttribute('aria-hidden', 'true');
        setInert(panel, true);
    });
    setActiveView(document.body.dataset.view || 'tab-mouse');

    tabButtons.forEach(button => button.addEventListener('click', event => {
        if (button.dataset.sheetOpen) {
            openSheet(button.dataset.sheetOpen, true, button);
            return;
        }
        if (button.dataset.tab === 'tab-keyboard' || button.dataset.tab === 'tab-more') {
            logNumpadDiagnostic(`${button.dataset.tab === 'tab-keyboard' ? 'Keyboard' : 'More'} click`, event, {
                activePaneBefore: (document.querySelector('.view-pane.active') || {}).id || document.body.dataset.view || null
            });
        }
        if (document.body.classList.contains('panel-open')) closeSheet(event);
        setActiveView(button.dataset.tab || 'tab-mouse');
    }));
    function navigationGestureStartsOnControl(target) {
        if (!(target instanceof Element)) return true;
        if (target.closest('button, a, input, textarea, select, [role="button"], [contenteditable="true"], #trackpad-area, #scroll-strip, .screen-stage, .control-sheet, .sheet-content')) return true;
        let element = target;
        while (element && element !== remoteMain) {
            const style = getComputedStyle(element);
            if (/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 2) return true;
            element = element.parentElement;
        }
        return false;
    }
    if (remoteMain) {
        remoteMain.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.pointerType !== 'touch' || document.body.classList.contains('panel-open')) return;
            if (navigationGestureStartsOnControl(event.target)) return;
            navigationSwipe = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, axis: null };
        }, { passive: true });
        remoteMain.addEventListener('pointermove', event => {
            const gesture = navigationSwipe;
            if (!gesture || gesture.pointerId !== event.pointerId) return;
            const dx = event.clientX - gesture.startX;
            const dy = event.clientY - gesture.startY;
            if (!gesture.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 12) {
                gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'horizontal' : 'vertical';
                if (gesture.axis === 'vertical') navigationSwipe = null;
            }
        }, { passive: true });
        remoteMain.addEventListener('pointerup', event => {
            const gesture = navigationSwipe;
            if (!gesture || gesture.pointerId !== event.pointerId) return;
            navigationSwipe = null;
            const dx = event.clientX - gesture.startX;
            const dy = event.clientY - gesture.startY;
            if (Math.abs(dx) < 64 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;
            const orderedTabs = Array.from(tabButtons).filter(button => button.dataset.tab).map(button => button.dataset.tab);
            const currentIndex = orderedTabs.indexOf(document.body.dataset.view);
            if (currentIndex < 0) return;
            const nextIndex = Math.max(0, Math.min(orderedTabs.length - 1, currentIndex + (dx < 0 ? 1 : -1)));
            if (nextIndex !== currentIndex) setActiveView(orderedTabs[nextIndex]);
        }, { passive: true });
        remoteMain.addEventListener('pointercancel', event => {
            if (navigationSwipe && navigationSwipe.pointerId === event.pointerId) navigationSwipe = null;
        }, { passive: true });
    }
    document.querySelectorAll('[data-sheet-open]').forEach(button => {
        if (button.classList.contains('tab-btn')) return;
        button.addEventListener('click', () => openSheet(button.dataset.sheetOpen, false, button));
    });
    document.querySelectorAll('[data-sheet-close]').forEach(button => button.addEventListener('click', closeSheet));
    sheetBackdrop.addEventListener('click', closeSheet);
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && document.body.classList.contains('panel-open')) closeSheet(event); });
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'click'].forEach(type => {
        numpadSheet.addEventListener(type, event => logNumpadDiagnostic(`Numpad ${type}`, event), { capture: true, passive: true });
    });
    numpadSheet.addEventListener('animationend', event => {
        logNumpadDiagnostic('Numpad animationend', event, { animationName: event.animationName });
        if (event.target === numpadSheet && event.animationName === 'numpad-shutter-close') finishNumpadClose();
    });

    // Drag from the Numpad grabber/header surface. Keys and scrollable content
    // keep their normal click and scrolling behavior.
    numpadSheet.addEventListener('pointerdown', event => {
        if (!numpadSheet.classList.contains('is-open') || numpadSheet.classList.contains('is-closing')) return;
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
        const target = event.target;
        if (!(target instanceof Element) || target.closest('button, input, textarea, select, a, [role="button"]')) return;
        if (!target.closest('.sheet-grabber, .sheet-heading')) return;

        numpadPointerGesture = { pointerId: event.pointerId, startY: event.clientY, deltaY: 0, dragging: false };
        try { numpadSheet.setPointerCapture(event.pointerId); }
        catch (_) { numpadPointerGesture = null; }
    });
    numpadSheet.addEventListener('pointermove', event => {
        const gesture = numpadPointerGesture;
        if (!gesture || gesture.pointerId !== event.pointerId) return;
        gesture.deltaY = event.clientY - gesture.startY;
        if (gesture.deltaY > 8 && !gesture.dragging) {
            gesture.dragging = true;
            numpadSheet.classList.remove('is-drag-returning');
            numpadSheet.classList.add('is-dragging');
        }
        if (!gesture.dragging) return;
        numpadSheet.style.setProperty('--numpad-drag-y', `${Math.max(0, gesture.deltaY)}px`);
        event.preventDefault();
    });
    numpadSheet.addEventListener('pointerup', event => {
        const gesture = numpadPointerGesture;
        if (!gesture || gesture.pointerId !== event.pointerId) return;
        const dismissThreshold = Math.max(72, numpadSheet.getBoundingClientRect().height * 0.25);
        const shouldDismiss = gesture.deltaY >= dismissThreshold;
        resetNumpadDrag(shouldDismiss ? false : true);
        if (shouldDismiss) closeSheet(event);
    });
    const cancelNumpadDrag = event => {
        if (numpadPointerGesture && numpadPointerGesture.pointerId === event.pointerId) resetNumpadDrag(true);
    };
    numpadSheet.addEventListener('pointercancel', cancelNumpadDrag);
    numpadSheet.addEventListener('lostpointercapture', cancelNumpadDrag);

    document.querySelectorAll('[data-return-screen]').forEach(button => button.addEventListener('click', event => {
        screenStage.classList.remove('screen-floating');
        exitScreenFullscreen();
        if (document.body.classList.contains('panel-open')) closeSheet(event);
    }));

    let floatingBeforeFullscreen = false;
    let orientationLocked = false;
    function isScreenFullscreen() {
        return document.fullscreenElement === screenStage || screenStage.classList.contains('screen-expanded');
    }

    function syncScreenFullscreenState() {
        const active = isScreenFullscreen();
        document.body.classList.toggle('screen-fullscreen-active', active);
        btnScreenFullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
        if (!active) {
            if (orientationLocked && window.screen && window.screen.orientation && window.screen.orientation.unlock) {
                try { window.screen.orientation.unlock(); } catch (_) { /* Orientation lock may already have been released. */ }
            }
            orientationLocked = false;
            if (floatingBeforeFullscreen) screenStage.classList.add('screen-floating');
            floatingBeforeFullscreen = false;
        }
    }

    async function enterScreenFullscreen() {
        floatingBeforeFullscreen = screenStage.classList.contains('screen-floating');
        screenStage.classList.remove('screen-floating');
        if (screenStage.requestFullscreen) {
            try {
                await screenStage.requestFullscreen();
                // Orientation locking is attempted only after the user-initiated
                // fullscreen request has succeeded.
                const orientation = window.screen && window.screen.orientation;
                if (orientation && orientation.lock) {
                    try {
                        await orientation.lock('landscape');
                        orientationLocked = document.fullscreenElement === screenStage;
                        if (!orientationLocked && orientation.unlock) orientation.unlock();
                    } catch (_) { /* Fullscreen remains useful when locking is unsupported or denied. */ }
                }
                return;
            } catch (_) { /* Fall back to an expanded in-page viewer. */ }
        }
        screenStage.classList.add('screen-expanded');
        syncScreenFullscreenState();
    }

    async function exitScreenFullscreen() {
        if (document.fullscreenElement === screenStage && document.exitFullscreen) {
            try { await document.exitFullscreen(); } catch (_) { /* The fullscreenchange handler restores state where possible. */ }
        }
        screenStage.classList.remove('screen-expanded');
        syncScreenFullscreenState();
    }

    btnScreenFullscreen.addEventListener('click', () => {
        if (isScreenFullscreen()) exitScreenFullscreen();
        else enterScreenFullscreen();
    });
    btnScreenExitFullscreen.addEventListener('click', exitScreenFullscreen);
    document.addEventListener('fullscreenchange', syncScreenFullscreenState);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && screenStage.classList.contains('screen-expanded')) exitScreenFullscreen();
    });
    btnScreenPopout.addEventListener('click', () => {
        screenStage.classList.toggle('screen-floating');
    });

    // --- Screen Share Opacity Toggles ---
    opacityButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            opacityButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const opacity = parseFloat(btn.getAttribute('data-opacity'));
            screenStreamImg.style.opacity = opacity;
            updateScreenStream();
            updateScreenStream();
        });
    });

    function updateScreenStream() {
        const activeOpacityBtn = document.querySelector('.opacity-btn.active');
        const currentOpacity = activeOpacityBtn ? parseFloat(activeOpacityBtn.getAttribute('data-opacity')) : 0.3;
        screenStreamImg.style.opacity = currentOpacity;
        if (currentOpacity > 0) {
            if (screenPlaceholder) screenPlaceholder.style.display = 'none';
            screenStreamImg.style.display = 'block';
            if (!screenStreamImg.getAttribute('src')) screenStreamImg.src = '/api/screen_stream';
        } else {
            screenStreamImg.src = '';
            if (screenPlaceholder) screenPlaceholder.style.display = 'flex';
            screenStreamImg.style.display = 'none';
        }
    }

    function connectSocket() {
        if (socket) return;
        updateConnectionStatus('connecting');
        socket = io();
        socket.on('connect', () => {
            updateConnectionStatus('connected');
            fetchStatus();
        });
        socket.on('disconnect', () => {
            releaseHeldKeyboardKey(null, false, false, true);
            updateConnectionStatus('reconnecting');
        });
        socket.on('connect_error', () => {
            updateConnectionStatus('reconnecting');
            location.replace('/login?expired=1');
        });
        if (socket.io) {
            socket.io.on('reconnect_attempt', () => updateConnectionStatus('reconnecting'));
            socket.io.on('reconnect', () => updateConnectionStatus('connected'));
            socket.io.on('reconnect_error', () => updateConnectionStatus('reconnecting'));
            socket.io.on('reconnect_failed', () => updateConnectionStatus('disconnected'));
        }
    }

    function updateConnectionStatus(state) {
        const labels = {
            connecting: 'Connecting',
            reconnecting: 'Reconnecting',
            connected: 'Connected',
            disconnected: 'Disconnected'
        };
        const label = labels[state] || labels.disconnected;
        const dotState = state === 'connected' ? 'online' : (state === 'disconnected' ? 'offline' : 'connecting');
        socketConnected = state === 'connected';
        statusDot.className = `dot ${dotState}`;
        statusDot.setAttribute('aria-label', label);
        statusIndicator.title = label;
        statusIndicator.setAttribute('aria-label', `Connection status: ${label}`);
        footerStatusLabel.textContent = label;
        footerStatusLabel.style.color = state === 'connected' ? 'var(--success)' : (state === 'disconnected' ? 'var(--danger)' : '#b7791f');
        moreConnectionState.textContent = label;
    }

    // --- API Request Helper ---
    async function apiRequest(endpoint, data = {}) {
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data)
            });
            
            if (response.status === 401) {
                // Security PIN has expired or is invalid
                location.replace('/login?expired=1');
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
        try {
            const response = await fetch('/api/status', { credentials: 'same-origin' });
            
            if (response.status === 401) {
                location.replace('/login?expired=1');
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

    async function logout() {
        try {
            await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
        } finally {
            if (socket) socket.disconnect();
            location.replace('/login');
        }
    }
    document.getElementById('btn-more-logout').addEventListener('click', logout);

    document.querySelectorAll('[data-toggle-password]').forEach(button => {
        button.addEventListener('click', () => {
            const input = document.getElementById(button.dataset.togglePassword);
            if (!input) return;
            const showing = input.type === 'password';
            input.type = showing ? 'text' : 'password';
            button.setAttribute('aria-label', `${showing ? 'Hide' : 'Show'} ${input.labels && input.labels[0] ? input.labels[0].textContent.toLowerCase() : 'password'}`);
            button.setAttribute('aria-pressed', String(showing));
        });
    });

    if (changePasswordForm) {
        changePasswordForm.addEventListener('submit', async event => {
            event.preventDefault();
            const currentPassword = document.getElementById('current-password');
            const newPassword = document.getElementById('new-password');
            const confirmPassword = document.getElementById('confirm-password');
            changePasswordMessage.textContent = '';
            if (newPassword.value !== confirmPassword.value) {
                changePasswordMessage.textContent = 'New passwords do not match.';
                confirmPassword.focus();
                return;
            }
            changePasswordButton.disabled = true;
            try {
                const response = await fetch('/api/change-password', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        current_password: currentPassword.value,
                        new_password: newPassword.value,
                        confirm_password: confirmPassword.value
                    })
                });
                const result = await response.json();
                if (response.ok && result.success) {
                    changePasswordForm.reset();
                    location.replace('/login?password_changed=1');
                    return;
                }
                changePasswordMessage.textContent = result.error || 'Unable to update password right now.';
            } catch (_) {
                changePasswordMessage.textContent = 'Unable to update password right now. Check the connection and try again.';
            } finally {
                changePasswordButton.disabled = false;
            }
        });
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
    const mouseSensitivityStorageKey = 'digital-tie-mouse-sensitivity';
    let mouseSensitivity = 1.8;
    try {
        const storedSensitivity = Number(localStorage.getItem(mouseSensitivityStorageKey));
        if (Number.isFinite(storedSensitivity) && storedSensitivity >= 1 && storedSensitivity <= 2.5) mouseSensitivity = storedSensitivity;
    } catch (_) { /* Use the local default when browser storage is unavailable. */ }
    if (mouseSensitivityInput) {
        mouseSensitivityInput.value = String(mouseSensitivity);
        if (mouseSensitivityValue) mouseSensitivityValue.textContent = `${mouseSensitivity.toFixed(1)}×`;
        mouseSensitivityInput.addEventListener('input', () => {
            mouseSensitivity = Math.max(1, Math.min(2.5, Number(mouseSensitivityInput.value) || 1.8));
            if (mouseSensitivityValue) mouseSensitivityValue.textContent = `${mouseSensitivity.toFixed(1)}×`;
            try { localStorage.setItem(mouseSensitivityStorageKey, String(mouseSensitivity)); } catch (_) { /* The adjustment still applies for this page. */ }
        });
    }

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
    document.getElementById('btn-mouse-middle').addEventListener('click', () => {
        if (socketConnected && socket) socket.emit('mouse_click', { button: 'middle' });
    });

    // Scroll Strip: pointer events unify touch and mouse input. Deltas are
    // accumulated and sent at most once every 32ms over the authenticated event.
    let scrollPointerId = null;
    let lastScrollY = 0;
    let pendingScrollDelta = 0;
    let scrollFlushTimer = null;
    // Older or customized dashboard markup may omit this optional UI control.
    // Keep the established sensitivity default and bind only when it exists.
    let scrollSensitivity = scrollSensitivityInput ? (Number(scrollSensitivityInput.value) || 1.7) : 1.7;
    if (scrollSensitivityInput) {
        scrollSensitivityInput.addEventListener('input', () => {
            scrollSensitivity = Number(scrollSensitivityInput.value) || 1.7;
            if (scrollSensitivityValue) {
                scrollSensitivityValue.value = `${scrollSensitivity.toFixed(1)}×`;
                scrollSensitivityValue.textContent = `${scrollSensitivity.toFixed(1)}×`;
            }
        });
    }

    function flushScrollDelta() {
        if (scrollFlushTimer) clearTimeout(scrollFlushTimer);
        scrollFlushTimer = null;
        const dy = Math.round(pendingScrollDelta);
        pendingScrollDelta = 0;
        if (dy && socketConnected && socket) socket.emit('mouse_scroll', { dy });
    }

    function endScrollPointer(event) {
        if (scrollPointerId === null || (event && event.pointerId !== scrollPointerId)) return;
        const activePointer = scrollPointerId;
        scrollPointerId = null;
        flushScrollDelta();
        scrollIndicator.style.opacity = '0';
        scrollStrip.classList.remove('is-scrolling');
        if (event && scrollStrip.hasPointerCapture && scrollStrip.hasPointerCapture(activePointer)) {
            try { scrollStrip.releasePointerCapture(activePointer); } catch (_) { /* Capture may already be released. */ }
        }
    }

    scrollStrip.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        scrollPointerId = event.pointerId;
        lastScrollY = event.clientY;
        pendingScrollDelta = 0;
        scrollStrip.classList.add('is-scrolling');
        scrollIndicator.style.opacity = '1';
        positionScrollIndicator(event);
        if (scrollStrip.setPointerCapture) {
            try { scrollStrip.setPointerCapture(event.pointerId); } catch (_) { /* Continue with the strip's pointer events. */ }
        }
        event.preventDefault();
    });

    scrollStrip.addEventListener('pointermove', event => {
        if (event.pointerId !== scrollPointerId) return;
        event.preventDefault();
        const delta = event.clientY - lastScrollY;
        // Finger up means remote page down; PyAutoGUI uses negative dy for down.
        pendingScrollDelta += delta * scrollSensitivity;
        lastScrollY = event.clientY;
        positionScrollIndicator(event);
        if (!scrollFlushTimer) scrollFlushTimer = setTimeout(flushScrollDelta, 32);
    });

    scrollStrip.addEventListener('pointerup', endScrollPointer);
    scrollStrip.addEventListener('pointercancel', endScrollPointer);
    scrollStrip.addEventListener('lostpointercapture', endScrollPointer);
    scrollStrip.addEventListener('wheel', event => {
        event.preventDefault();
        pendingScrollDelta += -event.deltaY * scrollSensitivity;
        positionScrollIndicator({ clientY: event.clientY });
        if (!scrollFlushTimer) scrollFlushTimer = setTimeout(flushScrollDelta, 32);
    }, { passive: false });

    function positionScrollIndicator(pointer) {
        const rect = scrollStrip.getBoundingClientRect();
        let relativeY = pointer.clientY - rect.top;
        const indicatorHeight = scrollIndicator.offsetHeight || 36;
        relativeY = Math.max(0, Math.min(relativeY - indicatorHeight / 2, rect.height - indicatorHeight));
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

    const supportedShortcutKeys = new Set([
        'space', 'enter', 'esc', 'backspace', 'shift', 'ctrl', 'alt', 'win', 'capslock',
        'up', 'down', 'left', 'right', 'tab', 'delete', 'insert', 'home', 'end', 'pageup', 'pagedown',
        'numlock', 'divide', 'multiply', 'subtract', 'add', 'num0', 'num1', 'num2', 'num3', 'num4',
        'num5', 'num6', 'num7', 'num8', 'num9', 'decimal',
        'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'd'
    ]);

    shortcutBtns.forEach(btn => {
        btn.setAttribute('aria-pressed', 'false');
        btn.addEventListener('pointerdown', event => startHeldKeyboardKey(event, btn));
        btn.addEventListener('pointerup', event => releaseHeldKeyboardKey(event, true, true));
        btn.addEventListener('pointercancel', event => releaseHeldKeyboardKey(event, true, false, true));
        btn.addEventListener('lostpointercapture', event => releaseHeldKeyboardKey(event, true, true));
        btn.addEventListener('contextmenu', event => event.preventDefault());
        btn.addEventListener('click', event => {
            const { key, modifiers } = getShortcutPayload(btn);

            traceKeyHold('click handler fired', {
                key,
                socketExists: Boolean(socket),
                socketConnected
            });

            if (event.detail !== 0 && suppressedKeyboardClickButton === btn) {
                clearSuppressedKeyboardClick();
                traceKeyHold('click suppressed after held key release', { key });
                return;
            }
            
            if (socketConnected && socket && key) {
                if (!supportedShortcutKeys.has(key)) {
                    traceKeyHold('key_press not emitted: unsupported mapped key', { key });
                    return;
                }
                socket.emit('key_press', { key: key, modifiers: modifiers });
                traceKeyHold('key_press emitted', { key });
            } else {
                traceKeyHold('key_press not emitted: socket unavailable or disconnected', { key });
            }
        });
    });

    window.addEventListener('blur', () => {
        releaseHeldKeyboardKey(null, true, false, true);
        navigationSwipe = null;
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) releaseHeldKeyboardKey(null, true, false, true);
    });
    window.addEventListener('pagehide', () => releaseHeldKeyboardKey(null, true, false, true));

    document.body.dataset.view = 'tab-mouse';
    connectSocket();
    fetchStatus();
    updateScreenStream();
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
