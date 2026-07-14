import os
import socket
import webbrowser
import logging
import random
import io
import mss
import json
from functools import wraps
from flask import Flask, render_template, jsonify, request, send_from_directory, Response
from flask_socketio import SocketIO, emit
from PIL import Image
import pyautogui

# Initialize PyAutoGUI safeguards
pyautogui.FAILSAFE = True  # Move mouse to any corner to abort execution
pyautogui.PAUSE = 0.05      # Small pause between GUI actions

# Try to import pycaw for Windows volume control
HAS_PYCAW = False
try:
    from ctypes import cast, POINTER
    from comtypes import CLSCTX_ALL
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    HAS_PYCAW = True
except Exception as e:
    print(f"Warning: Could not import pycaw. System volume control might fall back to keys. Error: {e}")

# Load configuration from config.json (excluded from Git tracking)
SERVER_PIN = "0000"  # Default fallback PIN
PORT = 5000         # Default fallback Port
LAST_KNOWN_VOLUME = 50  # Global variable to track estimated volume for keypress fallback


config_file_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'config.json')
if os.path.exists(config_file_path):
    try:
        with open(config_file_path, 'r') as f:
            config = json.load(f)
            SERVER_PIN = str(config.get('pin', SERVER_PIN))
            PORT = int(config.get('port', PORT))
    except Exception as e:
        print(f"Warning: Failed to load config.json, using defaults. Error: {e}")

app = Flask(__name__, template_folder='templates', static_folder='static')
app.config['SECRET_KEY'] = 'digital_tie_secret_key'
socketio = SocketIO(app, cors_allowed_origins="*")

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# --- Authentication Decorator ---

from flask import send_from_directory

@app.route('/sw.js')
def service_worker():
    return send_from_directory('.', 'sw.js', mimetype='application/javascript')



def require_pin(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        pin = request.headers.get('Authorization')
        if not pin and request.is_json:
            pin = request.json.get('pin')
            
        if pin != SERVER_PIN:
            logger.warning(f"Unauthorized API request blocked from IP: {request.remote_addr}")
            return jsonify({'success': False, 'error': 'Unauthorized: Invalid PIN'}), 401
        return f(*args, **kwargs)
    return decorated_function

# --- Helper Functions ---

def get_local_ip():
    """Get local IP address of the machine."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        IP = s.getsockname()[0]
    except Exception:
        IP = '127.0.0.1'
    finally:
        s.close()
    return IP

def get_volume_interface():
    """Retrieve PyCaw volume interface on Windows, initializing COM for the current thread."""
    if not HAS_PYCAW:
        return None
    try:
        # Crucial for Windows: Flask requests run in a thread pool. 
        # COM library requires CoInitialize on every thread that accesses COM interfaces.
        import comtypes
        try:
            comtypes.CoInitialize()
        except Exception:
            pass  # Already initialized on this thread
            
        devices = AudioUtilities.GetSpeakers()
        interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
        return cast(interface, POINTER(IAudioEndpointVolume))
    except Exception as e:
        logger.error(f"Error getting volume interface: {e}")
        return None

def gen_frames():
    """Generate JPEG frames from laptop screen capture for MJPEG stream."""
    with mss.mss() as sct:
        # Get primary monitor details
        monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
        
        while True:
            try:
                # Capture the screen (extremely fast using mss)
                sct_img = sct.grab(monitor)
                
                # Convert raw pixels to PIL Image for compression/resizing
                img = Image.frombytes("RGB", sct_img.size, sct_img.bgra, "raw", "BGRX")
                
                # Downscale screen size to save bandwidth and improve performance on mobile (640px width)
                img.thumbnail((640, 480))
                
                # Compress to JPEG with lower quality for fast delivery
                buf = io.BytesIO()
                img.save(buf, format='JPEG', quality=30)
                frame = buf.getvalue()
                
                # Yield the multipart frame
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n')
            except Exception as e:
                logger.error(f"Error capturing frame: {e}")
                
            # Cap at roughly 12 FPS to prevent CPU/network saturation
            socketio.sleep(0.08)

# --- Static File Endpoints for PWA Support ---

@app.route('/manifest.json')
def serve_manifest():
    """Serve the PWA manifest file from the static/root directory."""
    return send_from_directory('static', 'manifest.json', mimetype='application/json')

@app.route('/sw.js')
def serve_sw():
    """Serve the Service Worker script from the static/js folder at root level."""
    return send_from_directory('static/js', 'sw.js', mimetype='application/javascript')

# --- REST API Endpoints ---

@app.route('/')
def index():
    """Serve the main remote dashboard."""
    return render_template('index.html')

@app.route('/api/auth', methods=['POST'])
def authenticate():
    """Verify PIN and return success or failure."""
    data = request.json or {}
    pin = data.get('pin')
    if pin == SERVER_PIN:
        logger.info(f"Successful authentication request from IP: {request.remote_addr}")
        return jsonify({'success': True})
    logger.warning(f"Failed authentication request from IP: {request.remote_addr}")
    return jsonify({'success': False, 'error': 'Invalid PIN'}), 401

@app.route('/api/screen_stream')
def screen_stream():
    """Stream laptop screen frames as a multipart JPEG stream."""
    pin = request.args.get('pin')
    if pin != SERVER_PIN:
        logger.warning(f"Unauthorized screen stream request from IP: {request.remote_addr}")
        return "Unauthorized", 401
    return Response(gen_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/api/status', methods=['GET'])
@require_pin
def get_status():
    """Return status of the system, including volume and network details."""
    global LAST_KNOWN_VOLUME
    volume_level = LAST_KNOWN_VOLUME
    is_muted = False
    
    vol_interface = get_volume_interface()
    if vol_interface:
        try:
            volume_level = int(round(vol_interface.GetMasterVolumeLevelScalar() * 100))
            LAST_KNOWN_VOLUME = volume_level
            is_muted = vol_interface.GetMute() == 1
        except Exception as e:
            logger.error(f"Error reading volume level: {e}")

    return jsonify({
        'status': 'online',
        'ip': get_local_ip(),
        'volume': volume_level,
        'muted': is_muted,
        'pycaw_active': HAS_PYCAW and vol_interface is not None
    })

@app.route('/api/volume', methods=['POST'])
@require_pin
def control_volume():
    """Control volume (set scalar level or mute/unmute) with robust keypress fallbacks."""
    global LAST_KNOWN_VOLUME
    data = request.json or {}
    action = data.get('action')
    value = data.get('value') # percentage: 0 to 100

    vol_interface = get_volume_interface()
    
    if vol_interface:
        try:
            if action == 'set' and value is not None:
                val_scalar = max(0.0, min(100.0, float(value))) / 100.0
                vol_interface.SetMasterVolumeLevelScalar(val_scalar, None)
                LAST_KNOWN_VOLUME = int(value)
                logger.info(f"Volume set to {value}%")
            elif action == 'mute':
                vol_interface.SetMute(1, None)
                logger.info("Volume muted")
            elif action == 'unmute':
                vol_interface.SetMute(0, None)
                logger.info("Volume unmuted")
            elif action == 'toggle_mute':
                current_mute = vol_interface.GetMute()
                new_mute = 0 if current_mute == 1 else 1
                vol_interface.SetMute(new_mute, None)
                logger.info(f"Mute toggled to: {new_mute == 1}")
            return jsonify({'success': True, 'volume': int(round(vol_interface.GetMasterVolumeLevelScalar() * 100)), 'muted': vol_interface.GetMute() == 1})
        except Exception as e:
            logger.error(f"Error setting volume with pycaw: {e}. Dropping to fallback.")
            
    # Fallback to keypress simulation if COM / PyCaw fails
    if action == 'set' and value is not None:
        try:
            target_volume = int(value)
            diff = target_volume - LAST_KNOWN_VOLUME
            if diff > 0:
                steps = int(round(diff / 2)) # volumeup usually increases by 2%
                for _ in range(steps):
                    pyautogui.press('volumeup')
            elif diff < 0:
                steps = int(round(abs(diff) / 2))
                for _ in range(steps):
                    pyautogui.press('volumedown')
            LAST_KNOWN_VOLUME = target_volume
            logger.info(f"Fallback keypress: Volume changed by {diff} to target {target_volume}%")
        except Exception as e:
            logger.error(f"Fallback set volume failed: {e}")
    elif action == 'mute' or action == 'unmute' or action == 'toggle_mute':
        pyautogui.press('volumemute')
    elif action == 'up':
        pyautogui.press('volumeup')
        LAST_KNOWN_VOLUME = min(100, LAST_KNOWN_VOLUME + 2)
    elif action == 'down':
        pyautogui.press('volumedown')
        LAST_KNOWN_VOLUME = max(0, LAST_KNOWN_VOLUME - 2)
        
    # Return values
    return jsonify({
        'success': True, 
        'fallback': True, 
        'volume': LAST_KNOWN_VOLUME, 
        'muted': action == 'mute'
    })


@app.route('/api/media', methods=['POST'])
@require_pin
def control_media():
    """Execute keyboard commands for media controls."""
    data = request.json or {}
    action = data.get('action') # 'play_pause', 'next', 'prev', 'stop'

    media_map = {
        'play_pause': 'playpause',
        'next': 'nexttrack',
        'prev': 'prevtrack',
        'stop': 'stoptrack'
    }

    if action in media_map:
        pyautogui.press(media_map[action])
        logger.info(f"Media action executed: {action}")
        return jsonify({'success': True})
    return jsonify({'success': False, 'error': 'Invalid media action'}), 400

@app.route('/api/browser', methods=['POST'])
@require_pin
def control_browser():
    """Execute browser-specific actions."""
    data = request.json or {}
    action = data.get('action') # 'open', 'new_tab', 'close_tab', 'next_tab', 'prev_tab', 'fullscreen', 'scroll_up', 'scroll_down'
    url = data.get('url', '')

    try:
        if action == 'open':
            if url:
                # Add protocol if missing
                if not url.startswith('http://') and not url.startswith('https://'):
                    # If it doesn't look like a URL, do a Google search
                    if '.' not in url or ' ' in url:
                        url = f"https://www.google.com/search?q={url.replace(' ', '+')}"
                    else:
                        url = 'https://' + url
                webbrowser.open(url)
            else:
                # Open default empty page/browser
                webbrowser.open('about:blank')
            logger.info(f"Browser opened with url: {url}")
            
        elif action == 'new_tab':
            pyautogui.hotkey('ctrl', 't')
        elif action == 'close_tab':
            pyautogui.hotkey('ctrl', 'w')
        elif action == 'next_tab':
            pyautogui.hotkey('ctrl', 'tab')
        elif action == 'prev_tab':
            pyautogui.hotkey('ctrl', 'shift', 'tab')
        elif action == 'fullscreen':
            pyautogui.press('f11')
        elif action == 'scroll_up':
            pyautogui.scroll(400) # Scroll up
        elif action == 'scroll_down':
            pyautogui.scroll(-400) # Scroll down
        else:
            return jsonify({'success': False, 'error': 'Invalid browser action'}), 400
            
        return jsonify({'success': True})
    except Exception as e:
        logger.error(f"Error executing browser action {action}: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

# --- WebSockets for Real-time Controls (Trackpad / Keyboard) ---

@socketio.on('connect')
def handle_connect(auth=None):
    """Authenticate WebSocket connection using PIN passed in the auth object."""
    if not auth or auth.get('pin') != SERVER_PIN:
        logger.warning(f"WebSocket connection rejected: invalid/missing PIN from {request.remote_addr}")
        return False  # Refuses connection
        
    logger.info(f"WebSocket connected successfully from {request.remote_addr}")
    emit('status_response', {'connected': True})

@socketio.on('disconnect')
def handle_disconnect():
    logger.info("Client disconnected")

@socketio.on('mouse_move')
def handle_mouse_move(data):
    """Move the mouse cursor relatively."""
    dx = data.get('dx', 0)
    dy = data.get('dy', 0)
    sensitivity = data.get('sensitivity', 1.0)
    
    try:
        pyautogui.moveRel(dx * sensitivity, dy * sensitivity)
    except Exception as e:
        logger.error(f"Mouse move error: {e}")

@socketio.on('mouse_click')
def handle_mouse_click(data):
    """Click mouse button."""
    button = data.get('button', 'left') # 'left', 'right', 'double'
    try:
        if button == 'left':
            pyautogui.click()
        elif button == 'right':
            pyautogui.rightClick()
        elif button == 'double':
            pyautogui.doubleClick()
        logger.info(f"Mouse click: {button}")
    except Exception as e:
        logger.error(f"Mouse click error: {e}")

@socketio.on('mouse_scroll')
def handle_mouse_scroll(data):
    """Scroll mouse wheel."""
    dy = data.get('dy', 0) # pixels/amount to scroll
    try:
        pyautogui.scroll(int(dy))
    except Exception as e:
        logger.error(f"Mouse scroll error: {e}")

@socketio.on('key_press')
def handle_key_press(data):
    """Press standard hotkeys or system keys."""
    key = data.get('key')
    modifiers = data.get('modifiers', []) # e.g. ['ctrl', 'shift']
    
    try:
        if modifiers:
            pyautogui.hotkey(*modifiers, key)
            logger.info(f"Hotkey executed: {modifiers} + {key}")
        else:
            pyautogui.press(key)
            logger.info(f"Key pressed: {key}")
    except Exception as e:
        logger.error(f"Key press error: {e}")

@socketio.on('text_input')
def handle_text_input(data):
    """Type out full text strings on the laptop."""
    text = data.get('text', '')
    try:
        if text:
            pyautogui.write(text)
            logger.info(f"Typed text: {text}")
    except Exception as e:
        logger.error(f"Text typing error: {e}")

if __name__ == '__main__':
    # Determine local IP to print instruction on console
    ip = get_local_ip()
    print("\n" + "="*50)
    print(f"DIGITAL TIE REMOTE SERVER RUNNING!")
    print(f"To control your laptop from your phone, connect to:")
    print(f"--> http://{ip}:{PORT} <--")
    print(f"Your Security PIN is:   {SERVER_PIN}   <-- Enter this on your phone")
    print(f"Make sure both devices are on the same Wi-Fi network.")
    print("="*50 + "\n")
    
    socketio.run(app, host='0.0.0.0', port=PORT, debug=True, allow_unsafe_werkzeug=True)
